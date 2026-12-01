import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { setTokens } from "@/api/client";
import type { CurrentMember, Task } from "@/api/types";
import { QuickLogProvider } from "@/features/time/QuickLogDialog";
import { parceiro, renderWithApp, titular } from "@/test/render";
import { API, server } from "@/test/server";
import { CommandPalette, usePalette } from "./CommandPalette";

const task = (title: string): Task =>
  ({
    id: `t-${title}`,
    title,
    description: null,
    ownerId: titular.id,
    status: "InProgress",
    statusBeforeBlocked: null,
    blockedReason: null,
    priority: "Normal",
    dueDate: null,
    estimateMinutes: null,
    sourceMeetingId: null,
    createdAt: "2026-11-01T10:00:00Z",
    updatedAt: "2026-11-01T10:00:00Z",
    version: 1,
  }) as Task;

function open(me: CurrentMember = titular) {
  server.use(
    http.get(`${API}/time/timer`, () =>
      HttpResponse.json({ status: 404, code: "timesheet.timer_not_running" }, { status: 404 }),
    ),
  );
  renderWithApp(
    <QuickLogProvider>
      <CommandPalette />
    </QuickLogProvider>,
    me,
    { router: true },
  );
  act(() => usePalette.getState().setOpen(true));
}

beforeEach(() => {
  setTokens({ tokenType: "Bearer", accessToken: "a", expiresIn: 3600, refreshToken: "r" });
  usePalette.setState({ open: false, help: false });
});

describe("Command palette", () => {
  it("lista ações e telas e filtra sem diferenciar acento", async () => {
    open();
    expect(await screen.findByRole("option", { name: /Lançar horas/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Nova reunião/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Fechamento do mês/ })).toBeInTheDocument();

    await userEvent.type(screen.getByRole("combobox"), "reuniao");
    expect(screen.getByRole("option", { name: /Nova reunião/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Lançar horas/ })).not.toBeInTheDocument();
  });

  it("Parceiro não vê Nova reunião", async () => {
    open({ ...parceiro, email: "parceiro@exemplo.test" });
    expect(await screen.findByRole("option", { name: /Lançar horas/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Nova reunião/ })).not.toBeInTheDocument();
  });

  it("busca tarefas pelo título com GET /tasks?q= (com debounce)", async () => {
    const queries: string[] = [];
    server.use(
      http.get(`${API}/tasks`, ({ request }) => {
        const q = new URL(request.url).searchParams.get("q") ?? "";
        queries.push(q);
        return HttpResponse.json({
          items: [task("Revisar PR")],
          page: 1,
          pageSize: 8,
          totalCount: 1,
        });
      }),
    );
    open();
    await userEvent.type(await screen.findByRole("combobox"), "revis");
    expect(await screen.findByRole("option", { name: /Revisar PR/ })).toBeInTheDocument();
    // Digitar rápido gera uma busca só (a do texto final).
    await waitFor(() => expect(queries).toEqual(["revis"]));
  });
});
