import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setTokens } from "@/api/client";
import { keys } from "@/api/keys";
import type {
  CreateMeetingRequest,
  Meeting,
  MeetingSummary,
  PagedResult,
  PeriodStatus,
  TimeEntry,
} from "@/api/types";
import { renderWithApp, titular } from "@/test/render";
import { API, server } from "@/test/server";
import { DeleteMeetingDialog } from "./DeleteMeetingDialog";
import { ComposerForm } from "./MeetingComposer";

const meeting: Meeting = {
  id: "m1",
  title: "Sprint review",
  heldAt: "2026-11-03T13:00:00Z", // 10:00 em SP
  durationMinutes: 45,
  summary: "Prazo mudou",
  createdById: titular.id,
  createdAt: "2026-11-03T14:00:00Z",
  decisions: [
    { id: "d1", text: "Entregar sexta" },
    { id: "d2", text: "Congelar escopo" },
  ],
  actionItems: [
    { id: "a1", text: "Ajustar filtro", suggestedOwnerId: null, dueDate: null, taskId: "t1" },
  ],
  reads: [{ memberId: titular.id, readAt: "2026-11-03T14:00:00Z" }],
};

const logEntry: TimeEntry = {
  id: "e1",
  memberId: titular.id,
  date: "2026-11-03",
  durationMinutes: 45,
  category: "Meeting",
  taskId: null,
  meetingId: "m1",
  note: null,
  createdAt: "2026-11-03T14:00:00Z",
  updatedAt: "2026-11-03T14:00:00Z",
  version: 1,
};

const paged = <T,>(items: T[]): PagedResult<T> => ({
  items,
  page: 1,
  pageSize: 100,
  totalCount: items.length,
});

function periodHandler(status: PeriodStatus) {
  return http.get(`${API}/time/periods/:year/:month`, ({ params }) =>
    HttpResponse.json({
      year: Number(params.year),
      month: Number(params.month),
      status,
      confirmedByTitularAt: null,
      confirmedByParceiroAt: null,
      closedAt: null,
      reopenRequestedBy: null,
      logs: [],
      snapshots: [],
    }),
  );
}

beforeEach(() => {
  setTokens({ tokenType: "Bearer", accessToken: "a", expiresIn: 3600, refreshToken: "r" });
});

describe("Excluir reunião", () => {
  it("lista o que some junto (com as horas do logTime), exclui e tira das listas", async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    const deleted = vi.fn();
    server.use(
      http.get(`${API}/time-entries`, ({ request }) => {
        const q = new URL(request.url).searchParams;
        expect(q.get("memberId")).toBe(titular.id);
        expect(q.get("from")).toBe("2026-11-03");
        return HttpResponse.json(paged([logEntry]));
      }),
      periodHandler("Open"),
      http.delete(`${API}/meetings/m1`, () => {
        deleted();
        return new HttpResponse(null, { status: 204 });
      }),
      http.get(`${API}/meetings`, () => HttpResponse.json(paged<MeetingSummary>([]))),
      http.get(`${API}/me/week`, () => new HttpResponse(null, { status: 500 })),
    );

    const { queryClient } = renderWithApp(
      <DeleteMeetingDialog meeting={meeting} open onOpenChange={() => {}} onDeleted={onDeleted} />,
      titular,
      { router: true },
    );
    queryClient.setQueryData(keys.meetings({ unread: false }), {
      pages: [paged<MeetingSummary>([{ ...meeting, readByMe: true }])],
      pageParams: [1],
    });

    expect(await screen.findByText("45m lançados para você em 3 nov")).toBeInTheDocument();
    expect(screen.getByText("2 decisões")).toBeInTheDocument();
    expect(screen.getByText("1 item de ação")).toBeInTheDocument();
    expect(
      screen.getByText(/1 tarefa criada a partir dela continua existindo/),
    ).toBeInTheDocument();

    const button = screen.getByRole("button", { name: "Excluir reunião" });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);

    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(deleted).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(keys.meeting("m1"))).toBeUndefined();
  });

  it("mês das horas já travado: avisa, leva ao fechamento e não chama a API", async () => {
    const deleted = vi.fn();
    server.use(
      http.get(`${API}/time-entries`, () => HttpResponse.json(paged([logEntry]))),
      periodHandler("PendingConfirmation"),
      http.delete(`${API}/meetings/m1`, () => {
        deleted();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderWithApp(
      <DeleteMeetingDialog meeting={meeting} open onOpenChange={() => {}} onDeleted={() => {}} />,
      titular,
      { router: true },
    );

    expect(await screen.findByText(/estão em novembro, que está travado/)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Ir para o fechamento de novembro" });
    expect(link.getAttribute("href")).toContain("/horas/fechamento");
    expect(link.getAttribute("href")).toContain("mes=11");
    expect(screen.getByRole("button", { name: "Excluir reunião" })).toBeDisabled();
    expect(deleted).not.toHaveBeenCalled();
  });

  it("409 time_entry_locked (travado no meio-tempo): explica no próprio dialog", async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    server.use(
      http.get(`${API}/time-entries`, () => HttpResponse.json(paged([logEntry]))),
      periodHandler("Open"),
      http.delete(`${API}/meetings/m1`, () =>
        HttpResponse.json({ status: 409, code: "meetings.time_entry_locked" }, { status: 409 }),
      ),
    );

    renderWithApp(
      <DeleteMeetingDialog meeting={meeting} open onOpenChange={() => {}} onDeleted={onDeleted} />,
      titular,
      { router: true },
    );

    const button = await screen.findByRole("button", { name: "Excluir reunião" });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);

    expect(await screen.findByText(/que está travado/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ir para o fechamento/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir reunião" })).toBeDisabled();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});

describe("Composer de reunião", () => {
  function mockComposerApi(onCreate: (body: CreateMeetingRequest) => Response) {
    server.use(
      http.get(`${API}/time-entries`, () => HttpResponse.json(paged<TimeEntry>([]))),
      periodHandler("Open"),
      http.post(`${API}/meetings`, async ({ request }) =>
        onCreate((await request.json()) as CreateMeetingRequest),
      ),
      http.get(`${API}/meetings`, () => HttpResponse.json(paged<MeetingSummary>([]))),
      http.get(`${API}/me/week`, () => new HttpResponse(null, { status: 500 })),
      http.get(`${API}/time/*`, () => new HttpResponse(null, { status: 500 })),
    );
  }

  it("envia com logTime, decisões e itens (linhas vazias saem)", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    let sent: CreateMeetingRequest | undefined;
    mockComposerApi((body) => {
      sent = body;
      return HttpResponse.json({ ...meeting, id: "novo" }, { status: 201 });
    });

    renderWithApp(<ComposerForm onCreated={onCreated} onCancel={() => {}} />, titular);

    await user.type(screen.getByLabelText("Título"), "Daily");
    await user.click(screen.getByRole("button", { name: "30m" }));
    await user.type(screen.getByLabelText("Decisão 1"), "Manter escopo{Enter}Revisar amanhã");
    await user.type(screen.getByLabelText("Item de ação 1"), "Atualizar quadro");
    expect(screen.getByRole("switch")).toBeChecked();
    await user.click(screen.getByRole("button", { name: /Salvar reunião/ }));

    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(sent).toMatchObject({
      title: "Daily",
      durationMinutes: 30,
      decisions: ["Manter escopo", "Revisar amanhã"],
      actionItems: [{ text: "Atualizar quadro", suggestedOwnerId: null, dueDate: null }],
      logTime: true,
    });
    // padrão: começou há 30 min
    const started = Date.parse(sent?.heldAt ?? "");
    expect(Math.abs(Date.now() - 30 * 60_000 - started)).toBeLessThan(2 * 60_000);
  });

  it("erro timesheet.* aparece perto do toggle de horas, sem salvar", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    mockComposerApi(() =>
      HttpResponse.json({ status: 400, code: "timesheet.daily_limit_exceeded" }, { status: 400 }),
    );

    renderWithApp(<ComposerForm onCreated={onCreated} onCancel={() => {}} />, titular);

    await user.type(screen.getByLabelText("Título"), "Daily");
    await user.click(screen.getByRole("button", { name: /Salvar reunião/ }));

    const help = await screen.findByText("Passaria de 16h no dia.");
    expect(help.closest("[id]")?.id).toBe(
      screen.getByRole("switch").getAttribute("aria-describedby"),
    );
    expect(onCreated).not.toHaveBeenCalled();
  });
});
