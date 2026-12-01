import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setTokens } from "@/api/client";
import type { PeriodStatus, TimeEntry, TimeEntryInput } from "@/api/types";
import { today } from "@/lib/time";
import { renderWithApp, titular } from "@/test/render";
import { API, server } from "@/test/server";
import { QuickLog } from "./QuickLog";

function entry(minutes: number): TimeEntry {
  return {
    id: `e-${minutes}`,
    memberId: titular.id,
    date: today(),
    durationMinutes: minutes,
    category: "Development",
    taskId: null,
    meetingId: null,
    note: null,
    createdAt: "2026-11-29T12:00:00Z",
    updatedAt: "2026-11-29T12:00:00Z",
    version: 1,
  };
}

function mockApi({
  period = "Open",
  dayEntries = [],
  onCreate,
}: {
  period?: PeriodStatus;
  dayEntries?: TimeEntry[];
  onCreate?: (body: TimeEntryInput) => Response;
}) {
  server.use(
    http.get(`${API}/time-entries`, () =>
      HttpResponse.json({
        items: dayEntries,
        page: 1,
        pageSize: 100,
        totalCount: dayEntries.length,
      }),
    ),
    http.get(`${API}/tasks`, () =>
      HttpResponse.json({ items: [], page: 1, pageSize: 100, totalCount: 0 }),
    ),
    http.get(`${API}/time/periods/:year/:month`, ({ params }) =>
      HttpResponse.json({
        year: Number(params.year),
        month: Number(params.month),
        status: period,
        confirmedByTitularAt: null,
        confirmedByParceiroAt: null,
        closedAt: null,
        reopenRequestedBy: null,
        logs: [],
        snapshots: [],
      }),
    ),
    http.post(`${API}/time-entries`, async ({ request }) => {
      const body = (await request.json()) as TimeEntryInput;
      return onCreate ? onCreate(body) : HttpResponse.json(entry(60), { status: 201 });
    }),
  );
}

beforeEach(() => {
  setTokens({ tokenType: "Bearer", accessToken: "a", expiresIn: 3600, refreshToken: "r" });
});

describe("QuickLog", () => {
  it("lança em dois toques: chip 1h → Lançar", async () => {
    const user = userEvent.setup();
    const created = vi.fn();
    const onDone = vi.fn();
    mockApi({
      dayEntries: [entry(190)],
      onCreate: (body) => {
        created(body);
        return HttpResponse.json(entry(60), { status: 201 });
      },
    });

    renderWithApp(<QuickLog onDone={onDone} />);

    expect(await screen.findByText("3h10")).toBeInTheDocument(); // total de hoje
    await user.click(screen.getByRole("button", { name: "1h" }));
    await user.click(await screen.findByRole("button", { name: "Lançar" }));

    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(created).toHaveBeenCalledWith({
      date: today(),
      durationMinutes: 60,
      category: "Development",
      taskId: null,
      note: null,
    });
  });

  it("aceita duração digitada (1:30) e envia com Enter", async () => {
    const user = userEvent.setup();
    const created = vi.fn();
    mockApi({
      onCreate: (body) => {
        created(body);
        return HttpResponse.json(entry(90), { status: 201 });
      },
    });

    renderWithApp(<QuickLog />);
    await screen.findByRole("button", { name: "Lançar" });
    await user.type(screen.getByLabelText("Duração"), "1:30{Enter}");

    await waitFor(() => expect(created).toHaveBeenCalledOnce());
    expect(created.mock.calls[0]?.[0]).toMatchObject({ durationMinutes: 90 });
  });

  it("barra no front quando a soma do dia passaria de 16h, sem chamar a API", async () => {
    const user = userEvent.setup();
    const created = vi.fn();
    mockApi({
      dayEntries: [entry(930)],
      onCreate: (body) => {
        created(body);
        return HttpResponse.json(entry(45), { status: 201 });
      },
    });

    renderWithApp(<QuickLog />);
    expect(await screen.findByText("15h30")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "45m" }));
    await user.click(screen.getByRole("button", { name: "Lançar" }));

    expect(await screen.findByText(/Passaria de 16h em hoje\. Restam 30m\./)).toBeInTheDocument();
    expect(created).not.toHaveBeenCalled();
  });

  it("mostra daily_limit_exceeded da API no campo de duração", async () => {
    const user = userEvent.setup();
    mockApi({
      onCreate: () =>
        HttpResponse.json(
          {
            status: 400,
            code: "timesheet.daily_limit_exceeded",
            detail: "A soma do dia passaria de 960 minutos.",
          },
          { status: 400 },
        ),
    });

    renderWithApp(<QuickLog />);
    await user.click(await screen.findByRole("button", { name: "2h" }));
    await user.click(screen.getByRole("button", { name: "Lançar" }));

    expect(await screen.findByText("Passaria de 16h no dia.")).toBeInTheDocument();
    expect(screen.getByLabelText("Duração")).toHaveAttribute("aria-invalid", "true");
  });

  it("mês em fechamento: troca o botão pelo aviso", async () => {
    mockApi({ period: "PendingConfirmation" });

    renderWithApp(<QuickLog />);

    expect(
      await screen.findByText(/está em fechamento\. Lançamentos travados\./),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lançar" })).not.toBeInTheDocument();
  });

  it("period_locked vindo da API aparece no formulário", async () => {
    const user = userEvent.setup();
    mockApi({
      onCreate: () =>
        HttpResponse.json(
          { status: 400, code: "timesheet.period_locked", detail: "O mês está travado." },
          { status: 400 },
        ),
    });

    renderWithApp(<QuickLog />);
    await user.click(await screen.findByRole("button", { name: "30m" }));
    await user.click(screen.getByRole("button", { name: "Lançar" }));

    expect(await screen.findByText("Esse mês está em fechamento ou fechado.")).toBeInTheDocument();
  });
});
