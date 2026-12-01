import { describe, expect, it } from "vitest";
import type { MemberRole, Period } from "@/api/types";
import { closingButtons } from "./rules";

const base: Period = {
  year: 2026,
  month: 11,
  status: "Open",
  confirmedByTitularAt: null,
  confirmedByParceiroAt: null,
  closedAt: null,
  reopenRequestedBy: null,
  logs: [],
  snapshots: [],
};
const at = "2026-12-01T12:00:00Z";

function view(period: Partial<Period>, role: MemberRole) {
  const r = closingButtons({ ...base, ...period }, role);
  return {
    primary: r.primary?.command ?? null,
    secondary: r.secondary.map((s) => s.command),
    waiting: r.waiting,
  };
}

describe("regra de botões do fechamento", () => {
  it.each<MemberRole>(["Titular", "Parceiro"])("Open (%s): só pedir fechamento", (role) => {
    expect(view({ status: "Open" }, role)).toEqual({
      primary: "request-close",
      secondary: [],
      waiting: false,
    });
  });

  it("PendingConfirmation pedido pelo Titular", () => {
    const p = { status: "PendingConfirmation" as const, confirmedByTitularAt: at };
    expect(view(p, "Titular")).toEqual({ primary: null, secondary: ["reject"], waiting: true });
    expect(view(p, "Parceiro")).toEqual({
      primary: "confirm",
      secondary: ["reject"],
      waiting: false,
    });
  });

  it("PendingConfirmation pedido pelo Parceiro", () => {
    const p = { status: "PendingConfirmation" as const, confirmedByParceiroAt: at };
    expect(view(p, "Parceiro")).toEqual({ primary: null, secondary: ["reject"], waiting: true });
    expect(view(p, "Titular")).toEqual({
      primary: "confirm",
      secondary: ["reject"],
      waiting: false,
    });
  });

  it.each<MemberRole>(["Titular", "Parceiro"])("Closed (%s): só pedir reabertura", (role) => {
    const p = { status: "Closed" as const, confirmedByTitularAt: at, confirmedByParceiroAt: at };
    expect(view(p, role)).toEqual({ primary: null, secondary: ["request-reopen"], waiting: false });
  });

  it.each<[MemberRole, MemberRole]>([
    ["Titular", "Parceiro"],
    ["Parceiro", "Titular"],
  ])("PendingReopen pedido pelo %s", (requester, other) => {
    const p = { status: "PendingReopen" as const, reopenRequestedBy: requester };
    expect(view(p, requester)).toEqual({
      primary: null,
      secondary: ["reject-reopen"],
      waiting: true,
    });
    expect(view(p, other)).toEqual({
      primary: "confirm-reopen",
      secondary: ["reject-reopen"],
      waiting: false,
    });
  });

  it("motivo obrigatório só em rejeitar, pedir reabertura e recusar", () => {
    const pending = closingButtons({ ...base, status: "PendingConfirmation" }, "Parceiro");
    expect(pending.primary?.needsReason).toBe(false);
    expect(pending.secondary[0]?.needsReason).toBe(true);
    expect(closingButtons({ ...base, status: "Closed" }, "Titular").secondary[0]?.needsReason).toBe(
      true,
    );
  });
});
