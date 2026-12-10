/**
 * Banco em memória do modo mock (VITE_MOCK_API=true). Persistido no localStorage para
 * sobreviver ao reload. Só dados fictícios e genéricos.
 *
 * Logins de teste (só existem no mock):
 *   titular@duoboard.test / duoboard
 *   parceiro@duoboard.test / duoboard
 */
import type {
  Checkin,
  CurrentMember,
  HandoffNote,
  Meeting,
  Period,
  PersonalItem,
  Signal,
  Task,
  TaskActivity,
  TimeEntry,
  Timer,
} from "@/api/types";
import { addDaysTo, fromDateOnly, toDateOnly, today, weekStart } from "@/lib/time";

export const MOCK_PASSWORD = "duoboard";

export interface MockDb {
  members: CurrentMember[];
  /** Fotos de perfil (base64), por membro. */
  photos: Record<string, { type: string; data: string }>;
  tasks: Task[];
  entries: TimeEntry[];
  timers: Record<string, Timer>;
  periods: Period[];
  sessions: Record<string, string>; // token → memberId
  seq: number;
  signals: Signal[];
  checkins: Checkin[];
  personal: (PersonalItem & { memberId: string })[];
  meetings: Meeting[];
  activities: Record<string, TaskActivity[]>;
  handoffs: Record<string, HandoffNote[]>;
}

const KEY = "duoboard.mock.db";

function seed(): MockDb {
  const t = today();
  const now = new Date().toISOString();
  const titular: CurrentMember = {
    id: "00000000-0000-7000-8000-000000000001",
    displayName: "Ana Titular",
    role: "Titular",
    email: "titular@duoboard.test",
    photoUrl: null,
  };
  const parceiro: CurrentMember = {
    id: "00000000-0000-7000-8000-000000000002",
    displayName: "Bruno Parceiro",
    role: "Parceiro",
    email: "parceiro@duoboard.test",
    photoUrl: null,
  };
  const task = (n: number, title: string, ownerId: string, extra: Partial<Task> = {}): Task => ({
    id: `00000000-0000-7000-9000-00000000000${n}`,
    title,
    description: null,
    ownerId,
    status: "InProgress",
    statusBeforeBlocked: null,
    blockedReason: null,
    priority: "Normal",
    dueDate: null,
    estimateMinutes: null,
    sourceMeetingId: null,
    createdById: titular.id,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    version: 1,
    ...extra,
  });
  const tasks = [
    task(1, "Ajustar filtro do relatório", titular.id, {
      priority: "High",
      dueDate: addDaysTo(t, 1),
    }),
    task(2, "Revisar PR de exportação", parceiro.id, { status: "InReview" }),
    task(3, "Escrever testes do módulo de cadastro", parceiro.id, { dueDate: addDaysTo(t, -2) }),
    task(4, "Planejar sprint", titular.id, { status: "Todo" }),
  ];
  const entry = (
    n: number,
    memberId: string,
    date: string,
    durationMinutes: number,
    extra: Partial<TimeEntry> = {},
  ): TimeEntry => ({
    id: `00000000-0000-7000-a000-00000000000${n}`,
    memberId,
    date,
    durationMinutes,
    category: "Development",
    taskId: null,
    meetingId: null,
    note: null,
    createdAt: now,
    updatedAt: now,
    version: 1,
    ...extra,
  });
  return {
    members: [titular, parceiro],
    photos: {},
    tasks,
    entries: [
      entry(1, titular.id, t, 90, { taskId: tasks[0]?.id ?? null, note: "ajuste na query" }),
      entry(2, parceiro.id, t, 45, { category: "Review", taskId: tasks[1]?.id ?? null }),
      entry(3, titular.id, addDaysTo(t, -1), 120),
      entry(4, parceiro.id, addDaysTo(t, -1), 150, { category: "Support" }),
      entry(5, titular.id, addDaysTo(t, -2), 60, { category: "Meeting" }),
    ],
    timers: {},
    periods: [],
    sessions: {},
    seq: 100,
    ...extras(titular.id, parceiro.id),
    activities: {},
    handoffs: {},
  };
}

function seedWithTasks(): MockDb {
  const d = seed();
  const [a, b] = d.members;
  if (a && b) {
    addTaskExtras(d, a.id, b.id);
    addMeetingExtras(d, a.id, b.id);
  }
  return d;
}

/** Dados da etapa 5 em diante (também usados para completar bancos antigos). */
function extras(titularId: string, parceiroId: string) {
  const t = today();
  const now = new Date().toISOString();
  return {
    signals: [
      {
        memberId: parceiroId,
        weekStart: weekStart(t),
        level: "Yellow",
        note: "Semana corrida, pouco tempo livre",
        updatedAt: now,
      },
      {
        memberId: parceiroId,
        weekStart: addDaysTo(weekStart(t), 7),
        level: "Red",
        note: "Viagem a trabalho",
        updatedAt: now,
      },
      {
        memberId: titularId,
        weekStart: addDaysTo(weekStart(t), 7),
        level: "Green",
        note: null,
        updatedAt: now,
      },
    ] as Signal[],
    checkins: [
      {
        memberId: parceiroId,
        date: t,
        done: "Revisei o PR de exportação",
        next: "Escrever testes do cadastro",
        blockers: "Aguardando acesso ao ambiente de homologação",
        createdAt: now,
        updatedAt: now,
      },
      {
        memberId: titularId,
        date: addDaysTo(t, -1),
        done: "Reunião de planejamento e ajuste no filtro",
        next: "Revisar o PR do Bruno",
        blockers: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        memberId: parceiroId,
        date: addDaysTo(t, -1),
        done: "Comecei a tela de cadastro",
        next: "Revisar o PR de exportação",
        blockers: null,
        createdAt: now,
        updatedAt: now,
      },
    ] as Checkin[],
    personal: [
      {
        id: "p-1",
        memberId: titularId,
        title: "Entregar relatório mensal",
        done: false,
        dueDate: addDaysTo(t, 2),
        createdAt: now,
      },
      {
        id: "p-2",
        memberId: titularId,
        title: "Responder e-mail do time",
        done: false,
        dueDate: null,
        createdAt: now,
      },
      {
        id: "p-3",
        memberId: parceiroId,
        title: "Preparar apresentação",
        done: false,
        dueDate: t,
        createdAt: now,
      },
    ],
    meetings: [] as Meeting[],
  };
}

/** Dados da etapa 6: bloqueada, concluída, parada, vinda de reunião (existente e excluída). */
function addTaskExtras(target: MockDb, titularId: string, parceiroId: string) {
  const t = today();
  const now = Date.now();
  const iso = (daysAgo: number) => new Date(now - daysAgo * 86_400_000).toISOString();
  const base = (id: string, title: string, ownerId: string, extra: Partial<Task>): Task => ({
    id,
    title,
    description: null,
    ownerId,
    status: "Todo",
    statusBeforeBlocked: null,
    blockedReason: null,
    priority: "Normal",
    dueDate: null,
    estimateMinutes: null,
    sourceMeetingId: null,
    createdById: titularId,
    createdAt: iso(10),
    updatedAt: iso(1),
    completedAt: null,
    version: 3,
    ...extra,
  });
  target.tasks.push(
    base("00000000-0000-7000-9000-000000000005", "Configurar pipeline de deploy", parceiroId, {
      status: "Blocked",
      statusBeforeBlocked: "InReview",
      blockedReason: "Aguardando acesso ao ambiente de homologação",
      priority: "Urgent",
      dueDate: addDaysTo(t, 3),
    }),
    base("00000000-0000-7000-9000-000000000006", "Documentar endpoints de relatório", titularId, {
      status: "Done",
      completedAt: iso(2),
      updatedAt: iso(2),
    }),
    base(
      "00000000-0000-7000-9000-000000000007",
      "Revisar regras de validação do formulário",
      titularId,
      {
        status: "InProgress",
        updatedAt: iso(5),
        priority: "Low",
        estimateMinutes: 120,
      },
    ),
    base(
      "00000000-0000-7000-9000-000000000008",
      "Levantar dúvidas para a próxima reunião",
      parceiroId,
      {
        sourceMeetingId: "00000000-0000-7000-c000-000000000001",
        dueDate: addDaysTo(t, 5),
      },
    ),
    base("00000000-0000-7000-9000-000000000009", "Ajustar textos da tela de login", titularId, {
      sourceMeetingId: "00000000-0000-7000-c000-0000000000ff",
      priority: "High",
    }),
  );
  target.activities = {};
  target.handoffs = {};
  for (const task of target.tasks) {
    target.activities[task.id] = [
      {
        kind: "Created",
        actorId: task.createdById,
        occurredAt: task.createdAt,
        from: null,
        to: "Todo",
      },
    ];
  }
  const t5 = "00000000-0000-7000-9000-000000000005";
  target.activities[t5]?.push(
    {
      kind: "StatusChanged",
      actorId: parceiroId,
      occurredAt: iso(4),
      from: "Todo",
      to: "InProgress",
    },
    {
      kind: "OwnerChanged",
      actorId: titularId,
      occurredAt: iso(3),
      from: titularId,
      to: parceiroId,
    },
    {
      kind: "StatusChanged",
      actorId: parceiroId,
      occurredAt: iso(2),
      from: "InProgress",
      to: "InReview",
    },
    {
      kind: "StatusChanged",
      actorId: parceiroId,
      occurredAt: iso(1),
      from: "InReview",
      to: "Blocked",
    },
  );
  target.handoffs[t5] = [
    {
      fromOwnerId: titularId,
      toOwnerId: parceiroId,
      currentState: "Pipeline criado, falta o passo de publicação",
      tried: "Usei o template padrão do repositório",
      nextStep: "Configurar as variáveis do ambiente",
      authorId: titularId,
      createdAt: iso(3),
    },
  ];
}

/** Dados da etapa 7: reuniões completas, com horas do `logTime` e um mês anterior fechado. */
function addMeetingExtras(target: MockDb, titularId: string, parceiroId: string) {
  const now = Date.now();
  const at = (ms: number) => new Date(ms).toISOString();
  const t = today();
  const firstOfMonth = fromDateOnly(`${t.slice(0, 8)}01`).getTime();
  const lastMonth = firstOfMonth - 5 * 86_400_000 + 14 * 3600_000; // dia 26-27 do mês anterior, 14h
  const m1 = "00000000-0000-7000-c000-000000000001";
  const m2 = "00000000-0000-7000-c000-000000000002";
  const m3 = "00000000-0000-7000-c000-000000000003";
  const held1 = now - 3 * 3600_000;
  const held2 = now - 7 * 86_400_000;
  target.meetings = [
    {
      id: m1,
      title: "Alinhamento da sprint",
      heldAt: at(held1),
      durationMinutes: 45,
      summary:
        "O prazo do relatório mudou para sexta. A prioridade da semana é fechar o filtro e a exportação.",
      createdById: titularId,
      createdAt: at(held1 + 45 * 60_000),
      decisions: [
        { id: "d-1", text: "Entregar o relatório na sexta" },
        { id: "d-2", text: "Congelar novas funcionalidades até a entrega" },
      ],
      actionItems: [
        {
          id: "a-1",
          text: "Levantar dúvidas para a próxima reunião",
          suggestedOwnerId: parceiroId,
          dueDate: addDaysTo(t, 5),
          taskId: "00000000-0000-7000-9000-000000000008",
        },
        {
          id: "a-2",
          text: "Revisar critérios de aceite do relatório",
          suggestedOwnerId: titularId,
          dueDate: addDaysTo(t, 2),
          taskId: null,
        },
        {
          id: "a-3",
          text: "Combinar janela de deploy",
          suggestedOwnerId: null,
          dueDate: null,
          taskId: null,
        },
      ],
      reads: [{ memberId: titularId, readAt: at(held1 + 50 * 60_000) }],
    },
    {
      id: m2,
      title: "Planejamento semanal",
      heldAt: at(held2),
      durationMinutes: 30,
      summary: "Divisão das tarefas da semana.",
      createdById: titularId,
      createdAt: at(held2 + 30 * 60_000),
      decisions: [{ id: "d-3", text: "Revisões de PR ficam com quem não escreveu o código" }],
      actionItems: [],
      reads: [
        { memberId: titularId, readAt: at(held2 + 31 * 60_000) },
        { memberId: parceiroId, readAt: at(held2 + 5 * 3600_000) },
      ],
    },
    {
      id: m3,
      title: "Review do mês",
      heldAt: at(lastMonth),
      durationMinutes: 60,
      summary: "Fechamento das entregas do mês.",
      createdById: titularId,
      createdAt: at(lastMonth + 3600_000),
      decisions: [],
      actionItems: [],
      reads: [
        { memberId: titularId, readAt: at(lastMonth + 3600_000) },
        { memberId: parceiroId, readAt: at(lastMonth + 7200_000) },
      ],
    },
  ];
  const stamp = at(now);
  for (const m of target.meetings) {
    target.entries.push({
      id: `00000000-0000-7000-a000-0000000001${m.id.slice(-2)}`,
      memberId: titularId,
      date: toDateOnly(new Date(m.heldAt)),
      durationMinutes: m.durationMinutes,
      category: "Meeting",
      taskId: null,
      meetingId: m.id,
      note: null,
      createdAt: stamp,
      updatedAt: stamp,
      version: 1,
    });
  }
  const prev = toDateOnly(new Date(lastMonth));
  const year = Number(prev.slice(0, 4));
  const month = Number(prev.slice(5, 7));
  if (!target.periods.some((p) => p.year === year && p.month === month)) {
    target.periods.push({
      year,
      month,
      status: "Closed",
      confirmedByTitularAt: stamp,
      confirmedByParceiroAt: stamp,
      closedAt: stamp,
      reopenRequestedBy: null,
      logs: [],
      snapshots: [],
    });
  }
}

let db: MockDb | null = null;

export function getDb(): MockDb {
  if (db) return db;
  try {
    const raw = localStorage.getItem(KEY);
    db = raw ? (JSON.parse(raw) as MockDb) : seedWithTasks();
    // Banco salvo por uma versão anterior do mock: completa o que falta.
    const [a, b] = db.members;
    if (a && b && !db.signals) Object.assign(db, extras(a.id, b.id));
    if (a && b && !db.activities) addTaskExtras(db, a.id, b.id);
    if (a && b && db.meetings.some((m) => !("decisions" in m))) addMeetingExtras(db, a.id, b.id);
    if (!db.photos) db.photos = {};
    for (const m of db.members) m.photoUrl ??= null;
  } catch {
    db = seedWithTasks();
  }
  return db;
}

export function saveDb() {
  try {
    localStorage.setItem(KEY, JSON.stringify(getDb()));
  } catch {
    // sem storage
  }
}

export function nextId(): string {
  const d = getDb();
  d.seq += 1;
  return `00000000-0000-7000-b000-${String(d.seq).padStart(12, "0")}`;
}
