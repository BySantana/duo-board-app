import { describe, expect, it } from "vitest";
import type { WorkTaskStatus } from "@/api/types";
import { canTransition, nextStatus, validTargets } from "./transitions";

describe("validTargets (API.md §5)", () => {
  it.each<[WorkTaskStatus, WorkTaskStatus[]]>([
    ["Todo", ["InProgress", "Blocked"]],
    ["InProgress", ["InReview", "Blocked"]],
    ["InReview", ["Done", "InProgress", "Blocked"]],
    ["Done", ["InProgress"]],
  ])("%s → %j", (from, expected) => {
    expect(validTargets(from)).toEqual(expected);
  });

  it("Done não pode ser bloqueada", () => {
    expect(canTransition("Done", "Blocked")).toBe(false);
  });

  it("Blocked só volta para statusBeforeBlocked", () => {
    expect(validTargets("Blocked", "InReview")).toEqual(["InReview"]);
    expect(canTransition("Blocked", "InReview", "InReview")).toBe(true);
    expect(canTransition("Blocked", "InProgress", "InReview")).toBe(false);
    expect(canTransition("Blocked", "Done", "InReview")).toBe(false);
    expect(canTransition("Blocked", "Todo", "Todo")).toBe(true);
  });

  it("Blocked sem statusBeforeBlocked não tem destino", () => {
    expect(validTargets("Blocked", null)).toEqual([]);
  });

  it("não permite pular etapas", () => {
    expect(canTransition("Todo", "Done")).toBe(false);
    expect(canTransition("Todo", "InReview")).toBe(false);
    expect(canTransition("InProgress", "Done")).toBe(false);
  });
});

describe("nextStatus", () => {
  it("avança pelo caminho feliz", () => {
    expect(nextStatus("Todo")).toBe("InProgress");
    expect(nextStatus("InProgress")).toBe("InReview");
    expect(nextStatus("InReview")).toBe("Done");
  });

  it("Done e Blocked não avançam", () => {
    expect(nextStatus("Done")).toBeNull();
    expect(nextStatus("Blocked")).toBeNull();
  });

  it("todo próximo status é uma transição válida", () => {
    for (const s of ["Todo", "InProgress", "InReview"] as const) {
      const next = nextStatus(s);
      expect(next && canTransition(s, next)).toBe(true);
    }
  });
});
