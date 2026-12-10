import { HttpResponse, http } from "msw";
import { API_URL } from "@/api/client";
import type {
  ActionItemInput,
  CapacityLevel,
  CurrentMember,
  Meeting,
  MyWeek,
  Period,
  PeriodAction,
  Task,
  TaskActivityKind,
  TaskPriority,
  TimeCategory,
  TimeEntry,
  TimeEntryInput,
  TimeReport,
  TokenResponse,
  WorkTaskStatus,
} from "@/api/types";
import { canTransition } from "@/features/tasks/transitions";
import {
  isFutureDate,
  isMondayDate,
  monthOf,
  monthRange,
  toDateOnly,
  today,
  weekEnd,
  weekStart,
} from "@/lib/time";
import { getDb, MOCK_PASSWORD, nextId, saveDb } from "./db";

const A = API_URL;

/** Tipo da imagem pelo conteúdo (como a API faz), não pela extensão. */
function imageType(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(data: string): Uint8Array {
  return Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
}

const problem = (status: number, code?: string, detail?: string) =>
  HttpResponse.json({ status, code, detail }, { status });

function issue(memberId: string): TokenResponse {
  const db = getDb();
  const access = `mock-access-${nextId()}`;
  const refresh = `mock-refresh-${nextId()}`;
  db.sessions[access] = memberId;
  db.sessions[refresh] = memberId;
  saveDb();
  return { tokenType: "Bearer", accessToken: access, expiresIn: 3600, refreshToken: refresh };
}

function auth(request: Request): CurrentMember | null {
  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "");
  const id = token ? getDb().sessions[token] : undefined;
  return getDb().members.find((m) => m.id === id) ?? null;
}

function periodOf(year: number, month: number): Period {
  return (
    getDb().periods.find((p) => p.year === year && p.month === month) ?? {
      year,
      month,
      status: "Open",
      confirmedByTitularAt: null,
      confirmedByParceiroAt: null,
      closedAt: null,
      reopenRequestedBy: null,
      logs: [],
      snapshots: [],
    }
  );
}

function signalsFor(week: string) {
  return getDb().members.map((m) => {
    const s = getDb().signals.find((x) => x.memberId === m.id && x.weekStart === week);
    return {
      memberId: m.id,
      displayName: m.displayName,
      weekStart: week,
      level: s?.level ?? null,
      note: s?.note ?? null,
      updatedAt: s?.updatedAt ?? null,
    };
  });
}

function validateEntry(
  me: CurrentMember,
  input: TimeEntryInput,
  ignoreId?: string,
): Response | { date: string; durationMinutes: number } {
  if (!("date" in input)) return problem(400, "timesheet.invalid_duration_input");
  const { date, durationMinutes } = input;
  if (durationMinutes < 1 || durationMinutes > 960)
    return problem(400, "timesheet.invalid_duration");
  if (isFutureDate(date)) return problem(400, "timesheet.future_date");
  if ((input.note ?? "").length > 300) return problem(400, "timesheet.invalid_note");
  const { year, month } = monthOf(date);
  if (periodOf(year, month).status !== "Open") return problem(400, "timesheet.period_locked");
  const sum = getDb()
    .entries.filter((e) => e.memberId === me.id && e.date === date && e.id !== ignoreId)
    .reduce((s, e) => s + e.durationMinutes, 0);
  if (sum + durationMinutes > 960)
    return problem(400, "timesheet.daily_limit_exceeded", "A soma do dia passaria de 960 minutos.");
  return { date, durationMinutes };
}

const findTask = (id: unknown): Task | undefined => getDb().tasks.find((t) => t.id === id);

function log(
  taskId: string,
  actorId: string,
  kind: TaskActivityKind,
  from: string | null,
  to: string | null,
) {
  const list = getDb().activities[taskId] ?? [];
  list.push({ kind, actorId, occurredAt: new Date().toISOString(), from, to });
  getDb().activities[taskId] = list;
}

function validateTask(body: {
  title?: string;
  description?: string | null;
  estimateMinutes?: number | null;
}): Response | null {
  const title = body.title?.trim() ?? "";
  if (!title || title.length > 120) return problem(400, "work.invalid_title");
  if ((body.description ?? "").length > 2000) return problem(400, "work.invalid_description");
  if (typeof body.estimateMinutes === "number" && body.estimateMinutes <= 0)
    return problem(400, "work.invalid_estimate");
  return null;
}

// ---------- reuniões (helpers)
const findMeeting = (id: unknown): Meeting | undefined => getDb().meetings.find((m) => m.id === id);

const forbidden = () => new HttpResponse(null, { status: 403 });

const validText = (text: string | undefined) => {
  const v = text?.trim() ?? "";
  return v.length >= 1 && v.length <= 500;
};

function validateMeeting(body: {
  title?: string;
  durationMinutes?: number;
  summary?: string | null;
}): Response | null {
  const title = body.title?.trim() ?? "";
  if (!title || title.length > 120) return problem(400, "meetings.invalid_title");
  const d = body.durationMinutes ?? 0;
  if (d < 1 || d > 960) return problem(400, "meetings.invalid_duration");
  if ((body.summary ?? "").length > 4000) return problem(400, "meetings.invalid_summary");
  return null;
}

function newActionItem(input: ActionItemInput) {
  return {
    id: nextId(),
    text: input.text.trim(),
    suggestedOwnerId: input.suggestedOwnerId ?? null,
    dueDate: input.dueDate ?? null,
    taskId: null,
  };
}

/** Relatório como a API calcula: totais, % e desvio de 50/50, por categoria e por tarefa. */
function buildReport({ from, to }: { from: string; to: string }): TimeReport {
  const db = getDb();
  const entries = db.entries.filter((e) => e.date >= from && e.date <= to);
  const total = entries.reduce((sum, e) => sum + e.durationMinutes, 0);
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const categories: TimeCategory[] = [
    "Development",
    "Meeting",
    "Review",
    "Support",
    "Planning",
    "Other",
  ];
  const members = db.members.map((m) => {
    const mine = entries.filter((e) => e.memberId === m.id);
    const minutes = mine.reduce((sum, e) => sum + e.durationMinutes, 0);
    const pct = total ? round2((minutes / total) * 100) : 0;
    return {
      memberId: m.id,
      displayName: m.displayName,
      totalMinutes: minutes,
      percentage: pct,
      deviationFromHalfPercentagePoints: total ? round2(pct - 50) : 0,
      deviationFromHalfMinutes: total ? Math.round(minutes - total / 2) : 0,
      byCategory: Object.fromEntries(
        categories.map((c) => [
          c,
          mine.filter((e) => e.category === c).reduce((sum, e) => sum + e.durationMinutes, 0),
        ]),
      ) as Record<TimeCategory, number>,
    };
  });
  const byTask = new Map<string | null, Record<string, number>>();
  for (const e of entries) {
    const row = byTask.get(e.taskId) ?? {};
    row[e.memberId] = (row[e.memberId] ?? 0) + e.durationMinutes;
    byTask.set(e.taskId, row);
  }
  const tasks = [...byTask.entries()]
    .map(([taskId, byMember]) => ({
      taskId,
      totalMinutes: Object.values(byMember).reduce((a, b) => a + b, 0),
      byMember,
    }))
    .sort((a, b) => b.totalMinutes - a.totalMinutes);
  return { from, to, totalMinutes: total, members, tasks };
}

const paged = <T>(items: T[], url: URL) => {
  const page = Number(url.searchParams.get("page") ?? 1);
  const pageSize = Math.min(100, Number(url.searchParams.get("pageSize") ?? 20));
  return HttpResponse.json({
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    totalCount: items.length,
  });
};

export const handlers = [
  // ---------- auth
  http.post(`${A}/auth/login`, async ({ request }) => {
    const { email, password } = (await request.json()) as { email: string; password: string };
    const member = getDb().members.find((m) => m.email === email.toLowerCase());
    if (!member || password !== MOCK_PASSWORD)
      return problem(401, "members.invalid_credentials", "E-mail ou senha inválidos.");
    return HttpResponse.json(issue(member.id));
  }),
  http.post(`${A}/auth/refresh`, async ({ request }) => {
    const { refreshToken } = (await request.json()) as { refreshToken: string };
    const id = getDb().sessions[refreshToken];
    if (!id) return new HttpResponse(null, { status: 401 });
    return HttpResponse.json(issue(id));
  }),

  // daqui pra baixo exige login
  http.all(`${A}/*`, ({ request }) => {
    if (!auth(request)) return new HttpResponse(null, { status: 401 });
    return undefined;
  }),

  // ---------- members
  http.get(`${A}/members`, () =>
    HttpResponse.json(getDb().members.map(({ email: _e, ...m }) => m)),
  ),
  http.get(`${A}/members/me`, ({ request }) => HttpResponse.json(auth(request))),
  http.patch(`${A}/members/me`, async ({ request }) => {
    const me = auth(request) as CurrentMember;
    const { displayName } = (await request.json()) as { displayName?: string };
    const name = (displayName ?? "").trim();
    if (!name || name.length > 80)
      return problem(400, "members.invalid_display_name", "O nome deve ter de 1 a 80 caracteres.");
    me.displayName = name;
    saveDb();
    return HttpResponse.json(me);
  }),
  http.put(`${A}/members/me/photo`, async ({ request }) => {
    const me = auth(request) as CurrentMember;
    const file = (await request.formData()).get("file");
    if (!(file instanceof Blob))
      return problem(400, "members.photo_invalid_format", "Envie a foto no campo file.");
    if (file.size > 2 * 1024 * 1024) return new HttpResponse(null, { status: 413 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = imageType(bytes);
    if (!type)
      return problem(400, "members.photo_invalid_format", "A foto precisa ser JPEG, PNG ou WebP.");
    if (bytes.length > 1024 * 1024)
      return problem(400, "members.photo_too_large", "A foto pode ter até 1 MB.");
    getDb().photos[me.id] = { type, data: toBase64(bytes) };
    me.photoUrl = `/api/v1/members/${me.id}/photo?v=${nextId()}`;
    saveDb();
    return HttpResponse.json(me);
  }),
  http.delete(`${A}/members/me/photo`, ({ request }) => {
    const me = auth(request) as CurrentMember;
    if (!getDb().photos[me.id])
      return problem(404, "members.photo_not_found", "O membro não tem foto.");
    delete getDb().photos[me.id];
    me.photoUrl = null;
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${A}/members/:id/photo`, ({ params }) => {
    const photo = getDb().photos[String(params.id)];
    if (!photo) return problem(404, "members.photo_not_found", "O membro não tem foto.");
    return new HttpResponse(fromBase64(photo.data), {
      headers: {
        "Content-Type": photo.type,
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  }),

  // ---------- me/week
  http.get(`${A}/me/week`, ({ request }) => {
    const me = auth(request) as CurrentMember;
    const t = today();
    const end = weekEnd(t);
    const week: MyWeek = {
      weekStart: weekStart(t),
      weekEnd: end,
      tasks: getDb()
        .tasks.filter(
          (x) => x.ownerId === me.id && x.status !== "Done" && x.dueDate && x.dueDate <= end,
        )
        .map((x) => ({
          id: x.id,
          title: x.title,
          ownerId: x.ownerId,
          status: x.status,
          priority: x.priority,
          dueDate: x.dueDate as string,
          overdue: (x.dueDate as string) < t,
          version: x.version,
        })),
      personalItems: getDb()
        .personal.filter((p) => p.memberId === me.id && !p.done)
        .map(({ id, title, dueDate }) => ({ id, title, dueDate })),
      capacity: signalsFor(weekStart(t)).map(({ updatedAt: _u, ...s }) => s),
      unreadMeetings:
        me.role === "Parceiro"
          ? getDb()
              .meetings.filter(
                (m) =>
                  !m.reads.some((r) => r.memberId === me.id) &&
                  toDateOnly(new Date(m.heldAt)) >= weekStart(t),
              )
              .map(({ id, title, heldAt, durationMinutes }) => ({
                id,
                title,
                heldAt,
                durationMinutes,
              }))
          : [],
    };
    return HttpResponse.json(week);
  }),

  // ---------- tasks
  http.get(`${A}/tasks`, ({ request }) => {
    const url = new URL(request.url);
    const owner = url.searchParams.get("ownerId");
    const status = url.searchParams.get("status") as WorkTaskStatus | null;
    const q = url.searchParams.get("q")?.toLowerCase();
    const stale = url.searchParams.get("stale") === "true";
    const dueBefore = url.searchParams.get("dueBefore");
    const staleLimit = Date.now() - 3 * 86_400_000;
    const items = getDb()
      .tasks.filter(
        (t) =>
          (!owner || t.ownerId === owner) &&
          (!status || t.status === status) &&
          (!q || t.title.toLowerCase().includes(q)) &&
          (!stale || (t.status !== "Done" && Date.parse(t.updatedAt) < staleLimit)) &&
          (!dueBefore || (t.dueDate !== null && t.dueDate <= dueBefore)),
      )
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
    return paged(items, url);
  }),
  http.get(`${A}/tasks/:id`, ({ params }) => {
    const task = findTask(params.id);
    if (!task) return problem(404, "work.task_not_found");
    return HttpResponse.json({
      task,
      activities: getDb().activities[task.id] ?? [],
      handoffs: getDb().handoffs[task.id] ?? [],
    });
  }),
  http.post(`${A}/tasks`, async ({ request }) => {
    const me = auth(request) as CurrentMember;
    const body = (await request.json()) as {
      title: string;
      description?: string | null;
      ownerId: string;
      priority?: TaskPriority;
      dueDate?: string | null;
      estimateMinutes?: number | null;
    };
    const invalid = validateTask(body);
    if (invalid) return invalid;
    if (!getDb().members.some((m) => m.id === body.ownerId))
      return problem(400, "work.owner_not_found");
    const now = new Date().toISOString();
    const task: Task = {
      id: nextId(),
      title: body.title.trim(),
      description: body.description ?? null,
      ownerId: body.ownerId,
      status: "Todo",
      statusBeforeBlocked: null,
      blockedReason: null,
      priority: body.priority ?? "Normal",
      dueDate: body.dueDate ?? null,
      estimateMinutes: body.estimateMinutes ?? null,
      sourceMeetingId: null,
      createdById: me.id,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      version: 1,
    };
    getDb().tasks.push(task);
    log(task.id, me.id, "Created", null, "Todo");
    saveDb();
    return HttpResponse.json(task, { status: 201 });
  }),
  http.put(`${A}/tasks/:id`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const task = findTask(params.id);
    if (!task) return problem(404, "work.task_not_found");
    const body = (await request.json()) as {
      title: string;
      description: string | null;
      priority: TaskPriority;
      dueDate: string | null;
      estimateMinutes: number | null;
      version: number;
    };
    if (body.version !== task.version) return problem(409, "concurrency_conflict");
    const invalid = validateTask(body);
    if (invalid) return invalid;
    if ((body.dueDate ?? null) !== task.dueDate)
      log(task.id, me.id, "DueDateChanged", task.dueDate, body.dueDate ?? null);
    Object.assign(task, {
      title: body.title.trim(),
      description: body.description ?? null,
      priority: body.priority ?? "Normal",
      dueDate: body.dueDate ?? null,
      estimateMinutes: body.estimateMinutes ?? null,
      updatedAt: new Date().toISOString(),
      version: task.version + 1,
    });
    saveDb();
    return HttpResponse.json(task);
  }),
  http.post(`${A}/tasks/:id/reassign`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const task = findTask(params.id);
    if (!task) return problem(404, "work.task_not_found");
    const body = (await request.json()) as {
      newOwnerId: string;
      currentState: string;
      tried: string;
      nextStep: string;
      version: number;
    };
    if (body.version !== task.version) return problem(409, "concurrency_conflict");
    const fields = [body.currentState, body.tried, body.nextStep];
    if (fields.some((f) => !f?.trim() || f.length > 1000))
      return problem(400, "work.handoff_note_required");
    if (body.newOwnerId === task.ownerId) return problem(400, "work.same_owner");
    if (!getDb().members.some((m) => m.id === body.newOwnerId))
      return problem(400, "work.owner_not_found");
    const now = new Date().toISOString();
    log(task.id, me.id, "OwnerChanged", task.ownerId, body.newOwnerId);
    const notes = getDb().handoffs[task.id] ?? [];
    notes.push({
      fromOwnerId: task.ownerId,
      toOwnerId: body.newOwnerId,
      currentState: body.currentState,
      tried: body.tried,
      nextStep: body.nextStep,
      authorId: me.id,
      createdAt: now,
    });
    getDb().handoffs[task.id] = notes;
    Object.assign(task, { ownerId: body.newOwnerId, updatedAt: now, version: task.version + 1 });
    saveDb();
    return HttpResponse.json(task);
  }),
  http.delete(`${A}/tasks/:id`, ({ params }) => {
    const db = getDb();
    const task = findTask(params.id);
    if (!task) return problem(404, "work.task_not_found");
    if (db.entries.some((e) => e.taskId === task.id))
      return problem(409, "work.task_has_time_entries");
    db.tasks = db.tasks.filter((t) => t.id !== task.id);
    // o item de ação volta a ficar disponível para conversão
    for (const m of db.meetings)
      for (const item of m.actionItems) if (item.taskId === task.id) item.taskId = null;
    delete db.activities[task.id];
    delete db.handoffs[task.id];
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),

  // ---------- time entries
  http.get(`${A}/time-entries`, ({ request }) => {
    const url = new URL(request.url);
    const p = (k: string) => url.searchParams.get(k);
    const items = getDb()
      .entries.filter(
        (e) =>
          (!p("memberId") || e.memberId === p("memberId")) &&
          (!p("from") || e.date >= (p("from") as string)) &&
          (!p("to") || e.date <= (p("to") as string)) &&
          (!p("taskId") || e.taskId === p("taskId")),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    return paged(items, url);
  }),
  http.post(`${A}/time-entries`, async ({ request }) => {
    const me = auth(request) as CurrentMember;
    const input = (await request.json()) as TimeEntryInput;
    const v = validateEntry(me, input);
    if (v instanceof Response) return v;
    const now = new Date().toISOString();
    const entry: TimeEntry = {
      id: nextId(),
      memberId: me.id,
      ...v,
      category: input.category,
      taskId: input.taskId ?? null,
      meetingId: null,
      note: input.note ?? null,
      createdAt: now,
      updatedAt: now,
      version: 1,
    };
    getDb().entries.push(entry);
    saveDb();
    return HttpResponse.json(entry, { status: 201 });
  }),
  http.put(`${A}/time-entries/:id`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const entry = getDb().entries.find((e) => e.id === params.id);
    if (!entry) return problem(404, "timesheet.entry_not_found");
    if (entry.memberId !== me.id) return problem(403, "timesheet.not_owner");
    const input = (await request.json()) as TimeEntryInput & { version: number };
    if (input.version !== entry.version) return problem(409, "concurrency_conflict");
    const { year, month } = monthOf(entry.date);
    if (periodOf(year, month).status !== "Open") return problem(400, "timesheet.period_locked");
    const v = validateEntry(me, input, entry.id);
    if (v instanceof Response) return v;
    Object.assign(entry, v, {
      category: input.category,
      taskId: input.taskId ?? null,
      note: input.note ?? null,
      updatedAt: new Date().toISOString(),
      version: entry.version + 1,
    });
    saveDb();
    return HttpResponse.json(entry);
  }),
  http.delete(`${A}/time-entries/:id`, ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const db = getDb();
    const entry = db.entries.find((e) => e.id === params.id);
    if (!entry) return problem(404, "timesheet.entry_not_found");
    if (entry.memberId !== me.id) return problem(403, "timesheet.not_owner");
    const { year, month } = monthOf(entry.date);
    if (periodOf(year, month).status !== "Open") return problem(400, "timesheet.period_locked");
    db.entries = db.entries.filter((e) => e.id !== entry.id);
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),

  // ---------- timer
  http.get(`${A}/time/timer`, ({ request }) => {
    const timer = getDb().timers[(auth(request) as CurrentMember).id];
    return timer ? HttpResponse.json(timer) : problem(404, "timesheet.timer_not_running");
  }),
  http.post(`${A}/time/timer/start`, async ({ request }) => {
    const me = auth(request) as CurrentMember;
    const db = getDb();
    if (db.timers[me.id]) return problem(409, "timesheet.timer_already_running");
    const body = (await request.json()) as {
      category: TimeEntry["category"];
      taskId?: string | null;
    };
    db.timers[me.id] = {
      startedAt: new Date().toISOString(),
      category: body.category,
      taskId: body.taskId ?? null,
      note: null,
    };
    saveDb();
    return HttpResponse.json(db.timers[me.id]);
  }),
  http.post(`${A}/time/timer/stop`, ({ request }) => {
    const me = auth(request) as CurrentMember;
    const db = getDb();
    const timer = db.timers[me.id];
    if (!timer) return problem(404, "timesheet.timer_not_running");
    const minutes = Math.floor((Date.now() - Date.parse(timer.startedAt)) / 60000);
    if (minutes < 1) return problem(400, "timesheet.invalid_duration");
    const date = today(Date.parse(timer.startedAt));
    const v = validateEntry(me, { date, durationMinutes: minutes, category: timer.category });
    if (v instanceof Response) return v;
    const now = new Date().toISOString();
    const entry: TimeEntry = {
      id: nextId(),
      memberId: me.id,
      ...v,
      category: timer.category,
      taskId: timer.taskId,
      meetingId: null,
      note: timer.note,
      createdAt: now,
      updatedAt: now,
      version: 1,
    };
    db.entries.push(entry);
    delete db.timers[me.id];
    saveDb();
    return HttpResponse.json(entry, { status: 201 });
  }),
  http.delete(`${A}/time/timer`, ({ request }) => {
    const db = getDb();
    const id = (auth(request) as CurrentMember).id;
    if (!db.timers[id]) return problem(404, "timesheet.timer_not_running");
    delete db.timers[id];
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),

  // ---------- períodos
  http.get(`${A}/time/periods/:year/:month`, ({ params }) =>
    HttpResponse.json(periodOf(Number(params.year), Number(params.month))),
  ),
  http.post(`${A}/time/periods/:year/:month/:command`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const year = Number(params.year);
    const month = Number(params.month);
    if (month < 1 || month > 12) return problem(400, "timesheet.invalid_period");
    const command = String(params.command);
    const body = (await request.json().catch(() => ({}))) as { reason?: string };
    const reason = body.reason?.trim() ?? "";
    const needsReason = ["reject", "request-reopen", "reject-reopen"].includes(command);
    if (needsReason && (!reason || reason.length > 500))
      return problem(400, "timesheet.reason_required");

    const db = getDb();
    let period = db.periods.find((x) => x.year === year && x.month === month);
    if (!period) {
      period = periodOf(year, month);
      db.periods.push(period);
    }
    const now = new Date().toISOString();
    const mineKey = me.role === "Titular" ? "confirmedByTitularAt" : "confirmedByParceiroAt";
    const otherKey = me.role === "Titular" ? "confirmedByParceiroAt" : "confirmedByTitularAt";
    const logIt = (action: PeriodAction, why: string | null = null) =>
      period.logs.push({ action, memberId: me.id, role: me.role, reason: why, occurredAt: now });
    const invalid = () => problem(409, "timesheet.invalid_period_state");

    switch (command) {
      case "request-close":
        if (period.status !== "Open") return invalid();
        period.status = "PendingConfirmation";
        period[mineKey] = now;
        period[otherKey] = null;
        logIt("CloseRequested");
        break;
      case "confirm":
        if (period.status !== "PendingConfirmation") return invalid();
        if (period[mineKey]) return problem(409, "timesheet.already_confirmed");
        period[mineKey] = now;
        logIt("Confirmed");
        period.status = "Closed";
        period.closedAt = now;
        period.logs.push({
          action: "Closed",
          memberId: me.id,
          role: me.role,
          reason: null,
          occurredAt: now,
        });
        period.snapshots.push({ createdAt: now, report: buildReport(monthRange(year, month)) });
        break;
      case "reject":
        if (period.status !== "PendingConfirmation") return invalid();
        period.status = "Open";
        period.confirmedByTitularAt = null;
        period.confirmedByParceiroAt = null;
        logIt("Rejected", reason);
        break;
      case "request-reopen":
        if (period.status !== "Closed") return invalid();
        period.status = "PendingReopen";
        period.reopenRequestedBy = me.role;
        logIt("ReopenRequested", reason);
        break;
      case "confirm-reopen":
        if (period.status !== "PendingReopen") return invalid();
        if (period.reopenRequestedBy === me.role)
          return problem(409, "timesheet.already_confirmed");
        period.status = "Open";
        period.reopenRequestedBy = null;
        period.closedAt = null;
        period.confirmedByTitularAt = null;
        period.confirmedByParceiroAt = null;
        logIt("Reopened");
        break;
      case "reject-reopen":
        if (period.status !== "PendingReopen") return invalid();
        period.status = "Closed";
        period.reopenRequestedBy = null;
        logIt("ReopenRejected", reason);
        break;
      default:
        return new HttpResponse(null, { status: 404 });
    }
    saveDb();
    return HttpResponse.json(period);
  }),

  // ---------- relatório e exportação
  http.get(`${A}/time/report`, ({ request }) => {
    const url = new URL(request.url);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    if (!from || !to) return problem(400);
    return HttpResponse.json(buildReport({ from, to }));
  }),
  http.get(`${A}/time/export`, ({ request }) => {
    const url = new URL(request.url);
    const year = Number(url.searchParams.get("year"));
    const month = Number(url.searchParams.get("month"));
    const { from, to } = monthRange(year, month);
    const names = new Map(getDb().members.map((m) => [m.id, m.displayName]));
    const titles = new Map(getDb().tasks.map((t) => [t.id, t.title]));
    const rows = getDb()
      .entries.filter((e) => e.date >= from && e.date <= to)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) =>
        [
          e.date,
          names.get(e.memberId) ?? "",
          e.category,
          (e.durationMinutes / 60).toFixed(2).replace(".", ","),
          e.taskId ? (titles.get(e.taskId) ?? "") : "",
          e.note ?? "",
        ].join(";"),
      );
    const csv = `﻿Data;Membro;Categoria;Horas;Tarefa;Nota\r\n${rows.join("\r\n")}\r\n`;
    const name = `horas-${year}-${String(month).padStart(2, "0")}.csv`;
    return new HttpResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
      },
    });
  }),

  // ---------- status de tarefa
  http.post(`${A}/tasks/:id/status`, async ({ request, params }) => {
    const task = getDb().tasks.find((t) => t.id === params.id);
    if (!task) return problem(404, "work.task_not_found");
    const body = (await request.json()) as {
      status: WorkTaskStatus;
      blockedReason?: string | null;
      version: number;
    };
    if (body.version !== task.version) return problem(409, "concurrency_conflict");
    if (!canTransition(task.status, body.status, task.statusBeforeBlocked))
      return problem(400, "work.invalid_transition");
    if (body.status === "Blocked" && !body.blockedReason?.trim())
      return problem(400, "work.blocked_reason_required");
    const now = new Date().toISOString();
    log(task.id, (auth(request) as CurrentMember).id, "StatusChanged", task.status, body.status);
    Object.assign(task, {
      statusBeforeBlocked: body.status === "Blocked" ? task.status : null,
      blockedReason: body.status === "Blocked" ? (body.blockedReason ?? null) : null,
      status: body.status,
      completedAt: body.status === "Done" ? now : null,
      updatedAt: now,
      version: task.version + 1,
    });
    saveDb();
    return HttpResponse.json(task);
  }),

  // ---------- reuniões
  http.get(`${A}/meetings`, ({ request }) => {
    const me = auth(request) as CurrentMember;
    const url = new URL(request.url);
    const onlyUnread = url.searchParams.get("unread") === "true";
    const items = getDb()
      .meetings.map((m) => ({
        id: m.id,
        title: m.title,
        heldAt: m.heldAt,
        durationMinutes: m.durationMinutes,
        readByMe: m.reads.some((r) => r.memberId === me.id),
      }))
      .filter((m) => !onlyUnread || !m.readByMe)
      .sort((a, b) => b.heldAt.localeCompare(a.heldAt));
    return paged(items, url);
  }),

  http.get(`${A}/meetings/:id`, ({ params }) => {
    const m = findMeeting(params.id);
    if (!m) return problem(404, "meetings.not_found");
    return HttpResponse.json(m);
  }),

  http.post(`${A}/meetings`, async ({ request }) => {
    const me = auth(request) as CurrentMember;
    if (me.role !== "Titular") return forbidden();
    const body = (await request.json()) as {
      title: string;
      heldAt: string;
      durationMinutes: number;
      summary?: string | null;
      decisions?: string[];
      actionItems?: ActionItemInput[];
      logTime?: boolean;
    };
    const invalid = validateMeeting(body);
    if (invalid) return invalid;
    if ((body.decisions ?? []).some((d) => !validText(d)))
      return problem(400, "meetings.invalid_text");
    if ((body.actionItems ?? []).some((a) => !validText(a.text)))
      return problem(400, "meetings.invalid_text");
    const id = nextId();
    const now = new Date().toISOString();
    if (body.logTime) {
      const v = validateEntry(me, {
        date: toDateOnly(new Date(body.heldAt)),
        durationMinutes: body.durationMinutes,
        category: "Meeting",
      });
      if (v instanceof Response) return v;
      getDb().entries.push({
        id: nextId(),
        memberId: me.id,
        ...v,
        category: "Meeting",
        taskId: null,
        meetingId: id,
        note: null,
        createdAt: now,
        updatedAt: now,
        version: 1,
      });
    }
    const meeting: Meeting = {
      id,
      title: body.title.trim(),
      heldAt: new Date(body.heldAt).toISOString(),
      durationMinutes: body.durationMinutes,
      summary: body.summary ?? "",
      createdById: me.id,
      createdAt: now,
      decisions: (body.decisions ?? []).map((text) => ({ id: nextId(), text: text.trim() })),
      actionItems: (body.actionItems ?? []).map(newActionItem),
      reads: [],
    };
    getDb().meetings.push(meeting);
    saveDb();
    return HttpResponse.json(meeting, { status: 201 });
  }),

  http.put(`${A}/meetings/:id`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    if (me.role !== "Titular") return forbidden();
    const m = findMeeting(params.id);
    if (!m) return problem(404, "meetings.not_found");
    const body = (await request.json()) as {
      title: string;
      heldAt: string;
      durationMinutes: number;
      summary: string | null;
    };
    const invalid = validateMeeting(body);
    if (invalid) return invalid;
    Object.assign(m, {
      title: body.title.trim(),
      heldAt: new Date(body.heldAt).toISOString(),
      durationMinutes: body.durationMinutes,
      summary: body.summary ?? "",
    });
    saveDb();
    return HttpResponse.json(m);
  }),

  http.delete(`${A}/meetings/:id`, ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    if (me.role !== "Titular") return forbidden();
    const db = getDb();
    const m = findMeeting(params.id);
    if (!m) return problem(404, "meetings.not_found");
    const entry = db.entries.find((e) => e.meetingId === m.id);
    if (entry) {
      const { year, month } = monthOf(entry.date);
      if (periodOf(year, month).status !== "Open")
        return problem(409, "meetings.time_entry_locked");
    }
    db.entries = db.entries.filter((e) => e.meetingId !== m.id);
    db.meetings = db.meetings.filter((x) => x.id !== m.id);
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(`${A}/meetings/:id/decisions`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    if (me.role !== "Titular") return forbidden();
    const m = findMeeting(params.id);
    if (!m) return problem(404, "meetings.not_found");
    const { text } = (await request.json()) as { text: string };
    if (!validText(text)) return problem(400, "meetings.invalid_text");
    m.decisions.push({ id: nextId(), text: text.trim() });
    saveDb();
    return HttpResponse.json(m);
  }),

  http.delete(`${A}/meetings/:id/decisions/:decisionId`, ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    if (me.role !== "Titular") return forbidden();
    const m = findMeeting(params.id);
    if (!m) return problem(404, "meetings.not_found");
    if (!m.decisions.some((d) => d.id === params.decisionId))
      return problem(404, "meetings.decision_not_found");
    m.decisions = m.decisions.filter((d) => d.id !== params.decisionId);
    saveDb();
    return HttpResponse.json(m);
  }),

  http.post(`${A}/meetings/:id/action-items`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    if (me.role !== "Titular") return forbidden();
    const m = findMeeting(params.id);
    if (!m) return problem(404, "meetings.not_found");
    const body = (await request.json()) as ActionItemInput;
    if (!validText(body.text)) return problem(400, "meetings.invalid_text");
    m.actionItems.push(newActionItem(body));
    saveDb();
    return HttpResponse.json(m);
  }),

  http.delete(`${A}/meetings/:id/action-items/:itemId`, ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    if (me.role !== "Titular") return forbidden();
    const m = findMeeting(params.id);
    if (!m) return problem(404, "meetings.not_found");
    const item = m.actionItems.find((a) => a.id === params.itemId);
    if (!item) return problem(404, "meetings.action_item_not_found");
    if (item.taskId) return problem(409, "meetings.action_item_already_converted");
    m.actionItems = m.actionItems.filter((a) => a.id !== item.id);
    saveDb();
    return HttpResponse.json(m);
  }),

  http.post(`${A}/meetings/:id/action-items/:itemId/convert`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    if (me.role !== "Titular") return forbidden();
    const m = findMeeting(params.id);
    if (!m) return problem(404, "meetings.not_found");
    const item = m.actionItems.find((a) => a.id === params.itemId);
    if (!item) return problem(404, "meetings.action_item_not_found");
    if (item.taskId) return problem(409, "meetings.action_item_already_converted");
    const body = (await request.json().catch(() => ({}))) as {
      ownerId?: string | null;
      priority?: TaskPriority;
    };
    const ownerId = body.ownerId ?? item.suggestedOwnerId;
    if (!ownerId) return problem(400, "meetings.owner_required");
    if (!getDb().members.some((x) => x.id === ownerId))
      return problem(400, "meetings.owner_not_found");
    const now = new Date().toISOString();
    const long = item.text.length > 120;
    const task: Task = {
      id: nextId(),
      title: long ? item.text.slice(0, 120) : item.text,
      description: long ? item.text : null,
      ownerId,
      status: "Todo",
      statusBeforeBlocked: null,
      blockedReason: null,
      priority: body.priority ?? "Normal",
      dueDate: item.dueDate,
      estimateMinutes: null,
      sourceMeetingId: m.id,
      createdById: me.id,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      version: 1,
    };
    getDb().tasks.push(task);
    log(task.id, me.id, "Created", null, "Todo");
    item.taskId = task.id;
    saveDb();
    return HttpResponse.json({ taskId: task.id, actionItem: item });
  }),

  http.post(`${A}/meetings/:id/read`, ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const m = findMeeting(params.id);
    if (!m) return problem(404, "meetings.not_found");
    if (!m.reads.some((r) => r.memberId === me.id))
      m.reads.push({ memberId: me.id, readAt: new Date().toISOString() });
    saveDb();
    return HttpResponse.json(m);
  }),

  // ---------- capacidade
  http.get(`${A}/capacity/current`, () => HttpResponse.json(signalsFor(weekStart(today())))),
  http.get(`${A}/capacity/:week`, ({ params }) => {
    const week = String(params.week);
    if (!isMondayDate(week)) return problem(400, "capacity.invalid_week_start");
    return HttpResponse.json(signalsFor(week));
  }),
  http.put(`${A}/capacity/:week`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const week = String(params.week);
    if (!isMondayDate(week)) return problem(400, "capacity.invalid_week_start");
    const body = (await request.json()) as { level: CapacityLevel; note?: string | null };
    if ((body.note ?? "").length > 200) return problem(400, "capacity.invalid_note");
    const db = getDb();
    db.signals = db.signals.filter((s) => !(s.memberId === me.id && s.weekStart === week));
    const signal = {
      memberId: me.id,
      weekStart: week,
      level: body.level,
      note: body.note ?? null,
      updatedAt: new Date().toISOString(),
    };
    db.signals.push(signal);
    saveDb();
    return HttpResponse.json(signal);
  }),

  // ---------- check-ins
  http.get(`${A}/checkins`, ({ request }) => {
    const date = new URL(request.url).searchParams.get("date") ?? today();
    return HttpResponse.json(getDb().checkins.filter((c) => c.date === date));
  }),
  http.put(`${A}/checkins/:date`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const date = String(params.date);
    if (isFutureDate(date)) return problem(400, "checkins.future_date");
    const body = (await request.json()) as { done: string; next: string; blockers?: string | null };
    if (!body.done?.trim() || !body.next?.trim()) return problem(400, "checkins.invalid_text");
    const db = getDb();
    const now = new Date().toISOString();
    const existing = db.checkins.find((c) => c.memberId === me.id && c.date === date);
    const checkin = {
      memberId: me.id,
      date,
      done: body.done,
      next: body.next,
      blockers: body.blockers ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    db.checkins = [...db.checkins.filter((c) => c !== existing), checkin];
    saveDb();
    return HttpResponse.json(checkin);
  }),

  // ---------- pessoal (privado: só os do próprio membro)
  http.get(`${A}/personal-items`, ({ request }) => {
    const me = auth(request) as CurrentMember;
    const url = new URL(request.url);
    const done = url.searchParams.get("done");
    const items = getDb()
      .personal.filter((p) => p.memberId === me.id && (done === null || String(p.done) === done))
      .map(({ memberId: _m, ...p }) => p)
      // Pendentes primeiro, depois por prazo (sem prazo no fim).
      .sort(
        (a, b) =>
          Number(a.done) - Number(b.done) ||
          (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
          a.createdAt.localeCompare(b.createdAt),
      );
    return paged(items, url);
  }),
  http.get(`${A}/personal-items/:id`, ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const item = getDb().personal.find((p) => p.id === params.id && p.memberId === me.id);
    if (!item) return problem(404, "personal.item_not_found");
    const { memberId: _m, ...rest } = item;
    return HttpResponse.json(rest);
  }),
  http.post(`${A}/personal-items`, async ({ request }) => {
    const me = auth(request) as CurrentMember;
    const body = (await request.json()) as { title: string; dueDate: string | null };
    if (!body.title?.trim() || body.title.length > 120)
      return problem(400, "personal.invalid_title");
    const db = getDb();
    const item = {
      id: `p-${++db.seq}`,
      memberId: me.id,
      title: body.title.trim(),
      done: false,
      dueDate: body.dueDate ?? null,
      createdAt: new Date().toISOString(),
    };
    db.personal.push(item);
    saveDb();
    const { memberId: _m, ...rest } = item;
    return HttpResponse.json(rest, { status: 201 });
  }),
  http.delete(`${A}/personal-items/:id`, ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const db = getDb();
    const item = db.personal.find((p) => p.id === params.id && p.memberId === me.id);
    if (!item) return problem(404, "personal.item_not_found");
    db.personal = db.personal.filter((p) => p !== item);
    saveDb();
    return new HttpResponse(null, { status: 204 });
  }),
  http.put(`${A}/personal-items/:id`, async ({ request, params }) => {
    const me = auth(request) as CurrentMember;
    const item = getDb().personal.find((p) => p.id === params.id && p.memberId === me.id);
    if (!item) return problem(404, "personal.item_not_found");
    const body = (await request.json()) as { title: string; done: boolean; dueDate: string | null };
    if (!body.title?.trim() || body.title.length > 120)
      return problem(400, "personal.invalid_title");
    Object.assign(item, body);
    saveDb();
    const { memberId: _m, ...rest } = item;
    return HttpResponse.json(rest);
  }),
];
