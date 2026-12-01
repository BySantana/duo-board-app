import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setTokens } from "@/api/client";
import { keys } from "@/api/keys";
import type { MyWeek } from "@/api/types";
import { addDaysTo, today } from "@/lib/time";
import { renderWithApp, titular } from "@/test/render";
import { API, server } from "@/test/server";
import { useMyWeek } from "./queries";
import { MyDeliveries } from "./sections";

function week(version = 7, status: MyWeek["tasks"][number]["status"] = "InProgress"): MyWeek {
  return {
    weekStart: "2026-11-23",
    weekEnd: "2026-11-29",
    tasks: [
      {
        id: "t1",
        title: "Revisar PR",
        ownerId: titular.id,
        status,
        priority: "High",
        dueDate: addDaysTo(today(), 1),
        overdue: false,
        version,
      },
    ],
    personalItems: [],
    capacity: [],
    unreadMeetings: [],
  };
}

/** Lê do cache, como a home faz. */
function Harness() {
  const { data } = useMyWeek();
  return data ? <MyDeliveries tasks={data.tasks} /> : null;
}

beforeEach(() => {
  setTokens({ tokenType: "Bearer", accessToken: "a", expiresIn: 3600, refreshToken: "r" });
});

describe("Minhas entregas: avançar status", () => {
  it("usa a version do /me/week e atualiza na hora", async () => {
    const user = userEvent.setup();
    const sent = vi.fn();
    let release: () => void = () => {};
    let saved = false;
    server.use(
      http.get(`${API}/me/week`, () => HttpResponse.json(saved ? week(8, "InReview") : week())),
      http.post(`${API}/tasks/t1/status`, async ({ request }) => {
        sent(await request.json());
        await new Promise<void>((r) => {
          release = r;
        });
        saved = true;
        return HttpResponse.json({ id: "t1", status: "InReview", version: 8 });
      }),
    );

    const { queryClient } = renderWithApp(<Harness />, titular, { router: true });
    await user.click(await screen.findByRole("button", { name: /Mover para Em revisão/ }));

    // otimista: já mostra o novo status antes da resposta
    expect(await screen.findByText("Em revisão")).toBeInTheDocument();
    expect(sent).toHaveBeenCalledWith({ status: "InReview", version: 7 });

    release();
    await waitFor(() =>
      expect(queryClient.getQueryData<MyWeek>(keys.myWeek())?.tasks[0]?.version).toBe(8),
    );
  });

  it("409 concurrency_conflict desfaz a mudança", async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get(`${API}/me/week`, () => {
        reads++;
        return HttpResponse.json(week());
      }),
      http.post(`${API}/tasks/t1/status`, () =>
        HttpResponse.json({ status: 409, code: "concurrency_conflict" }, { status: 409 }),
      ),
    );

    renderWithApp(<Harness />, titular, { router: true });
    await user.click(await screen.findByRole("button", { name: /Mover para Em revisão/ }));

    expect(await screen.findByText("Em andamento")).toBeInTheDocument();
    expect(screen.queryByText("Em revisão")).not.toBeInTheDocument();
    await waitFor(() => expect(reads).toBeGreaterThan(1)); // recarregou
  });
});
