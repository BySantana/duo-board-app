import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setTokens } from "@/api/client";
import { keys } from "@/api/keys";
import type { PagedResult, Task, TimeEntry } from "@/api/types";
import { renderWithApp, titular } from "@/test/render";
import { API, server } from "@/test/server";
import { DeleteTaskDialog } from "./DeleteTaskDialog";

const task: Task = {
  id: "t1",
  title: "Revisar PR",
  description: null,
  ownerId: titular.id,
  status: "InProgress",
  statusBeforeBlocked: null,
  blockedReason: null,
  priority: "Normal",
  dueDate: null,
  estimateMinutes: null,
  sourceMeetingId: "m1",
  createdById: titular.id,
  createdAt: "2026-11-20T12:00:00Z",
  updatedAt: "2026-11-28T12:00:00Z",
  completedAt: null,
  version: 4,
};

const entry = (id: string, minutes: number): TimeEntry => ({
  id,
  memberId: titular.id,
  date: "2026-11-27",
  durationMinutes: minutes,
  category: "Development",
  taskId: task.id,
  meetingId: null,
  note: null,
  createdAt: "2026-11-27T12:00:00Z",
  updatedAt: "2026-11-27T12:00:00Z",
  version: 1,
});

const page = (items: TimeEntry[]): PagedResult<TimeEntry> => ({
  items,
  page: 1,
  pageSize: 100,
  totalCount: items.length,
});

function entriesHandler(get: () => TimeEntry[]) {
  return http.get(`${API}/time-entries`, ({ request }) => {
    expect(new URL(request.url).searchParams.get("taskId")).toBe(task.id);
    return HttpResponse.json(page(get()));
  });
}

beforeEach(() => {
  setTokens({ tokenType: "Bearer", accessToken: "a", expiresIn: 3600, refreshToken: "r" });
});

describe("Excluir tarefa", () => {
  it("sem horas: exclui, tira do cache e avisa sobre a reunião de origem", async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    const deleted = vi.fn();
    server.use(
      entriesHandler(() => []),
      http.delete(`${API}/tasks/t1`, () => {
        deleted();
        return new HttpResponse(null, { status: 204 });
      }),
      http.get(`${API}/tasks`, () =>
        HttpResponse.json({ items: [], page: 1, pageSize: 100, totalCount: 0 }),
      ),
      http.get(`${API}/meetings/m1`, () =>
        HttpResponse.json({
          id: "m1",
          title: "Alinhamento",
          heldAt: "2026-11-20T12:00:00Z",
          durationMinutes: 30,
          summary: "",
          createdById: titular.id,
          createdAt: "2026-11-20T12:00:00Z",
          decisions: [],
          actionItems: [],
          reads: [],
        }),
      ),
    );

    const { queryClient } = renderWithApp(
      <DeleteTaskDialog task={task} open onOpenChange={() => {}} onDeleted={onDeleted} />,
      titular,
      { router: true },
    );
    queryClient.setQueryData(keys.tasks({ pageSize: 100 }), {
      items: [task],
      page: 1,
      pageSize: 100,
      totalCount: 1,
    });

    expect(await screen.findByText(/item de ação volta a ficar disponível/)).toBeInTheDocument();
    const button = await screen.findByRole("button", { name: "Excluir tarefa" });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);

    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(deleted).toHaveBeenCalledTimes(1);
    expect(
      queryClient.getQueryData<PagedResult<Task>>(keys.tasks({ pageSize: 100 }))?.items,
    ).toEqual([]);
  });

  it("com horas lançadas: mostra o total, desabilita e oferece o link", async () => {
    const deleted = vi.fn();
    server.use(
      entriesHandler(() => [entry("e1", 120), entry("e2", 80)]),
      http.get(`${API}/meetings/m1`, () =>
        HttpResponse.json({ status: 404, code: "meetings.not_found" }, { status: 404 }),
      ),
      http.delete(`${API}/tasks/t1`, () => {
        deleted();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderWithApp(
      <DeleteTaskDialog task={task} open onOpenChange={() => {}} onDeleted={() => {}} />,
      titular,
      { router: true },
    );

    expect(await screen.findByText("3h20")).toBeInTheDocument();
    expect(screen.getByText(/Remova ou troque a tarefa desses lançamentos/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir tarefa" })).toBeDisabled();
    const link = screen.getByRole("link", { name: "Ver lançamentos desta tarefa" });
    expect(link.getAttribute("href")).toContain("tarefa=t1");
    expect(deleted).not.toHaveBeenCalled();
    // reunião de origem já excluída: não promete devolver o item de ação
    expect(screen.queryByText(/item de ação volta/)).not.toBeInTheDocument();
  });

  it("409 task_has_time_entries (lançado no meio-tempo): explica no próprio dialog", async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    let entries: TimeEntry[] = [];
    server.use(
      entriesHandler(() => entries),
      http.delete(`${API}/tasks/t1`, () => {
        entries = [entry("e1", 45)];
        return HttpResponse.json(
          { status: 409, code: "work.task_has_time_entries" },
          { status: 409 },
        );
      }),
    );

    renderWithApp(
      <DeleteTaskDialog task={task} open onOpenChange={() => {}} onDeleted={onDeleted} />,
      titular,
      { router: true },
    );

    const button = await screen.findByRole("button", { name: "Excluir tarefa" });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);

    expect(await screen.findByText("45m")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir tarefa" })).toBeDisabled();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
