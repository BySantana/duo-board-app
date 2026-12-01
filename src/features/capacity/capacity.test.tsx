import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { setTokens } from "@/api/client";
import type { MemberSignal } from "@/api/types";
import { addDaysTo, weekStart } from "@/lib/time";
import { parceiro, renderWithApp, titular } from "@/test/render";
import { API, server } from "@/test/server";
import { CapacityGrid } from "./CapacityGrid";

const signals = (week: string, mine: Partial<MemberSignal> = {}): MemberSignal[] => [
  {
    memberId: titular.id,
    displayName: titular.displayName,
    weekStart: week,
    level: null,
    note: null,
    updatedAt: null,
    ...mine,
  },
  {
    memberId: parceiro.id,
    displayName: parceiro.displayName,
    weekStart: week,
    level: "Yellow",
    note: "Semana de entrega",
    updatedAt: "2026-11-30T10:00:00Z",
  },
];

beforeEach(() => {
  setTokens({ tokenType: "Bearer", accessToken: "a", expiresIn: 3600, refreshToken: "r" });
});

describe("Grade de capacidade", () => {
  it("mostra 4 semanas, o sinal do parceiro e salva o seu com a nota na segunda certa", async () => {
    const current = weekStart();
    const next = addDaysTo(current, 7);
    let put: { week: string; body: unknown } | undefined;
    server.use(
      http.get(`${API}/capacity/current`, () => HttpResponse.json(signals(current))),
      http.get(`${API}/capacity/:week`, ({ params }) =>
        HttpResponse.json(
          signals(
            String(params.week),
            params.week === next ? { level: "Green", note: "Semana mais leve" } : {},
          ),
        ),
      ),
      http.put(`${API}/capacity/:week`, async ({ request, params }) => {
        const body = (await request.json()) as { level: "Red"; note: string | null };
        put = { week: String(params.week), body };
        return HttpResponse.json({
          memberId: titular.id,
          weekStart: params.week,
          ...body,
          updatedAt: "2026-11-30T12:00:00Z",
        });
      }),
    );
    renderWithApp(<CapacityGrid />);

    expect(await screen.findByText("Esta semana")).toBeInTheDocument();
    expect(screen.getByText("Daqui a 3 semanas")).toBeInTheDocument();
    expect((await screen.findAllByText("Apertado")).length).toBe(4);

    const mine = await screen.findAllByRole("button", { name: /Sinalizar sua capacidade/ });
    await userEvent.click(mine[1] as HTMLElement); // próxima semana: já tem nota
    await userEvent.click(screen.getByRole("button", { name: "Sem tempo" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(put).toEqual({ week: next, body: { level: "Red", note: "Semana mais leve" } }),
    );
  });
});
