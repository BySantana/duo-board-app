import { describe, expect, it } from "vitest";
import type { CapacityLevel, MemberSignal } from "@/api/types";
import { suggestOwner } from "./NewTaskForm";

const signal = (memberId: string, level: CapacityLevel | null): MemberSignal => ({
  memberId,
  displayName: memberId,
  weekStart: "2026-11-30",
  level,
  note: null,
  updatedAt: null,
});

describe("suggestOwner (dono sugerido pela capacidade)", () => {
  it("sem sinais → eu", () => {
    expect(suggestOwner("eu", undefined)).toBe("eu");
    expect(suggestOwner("eu", [signal("eu", null), signal("ele", null)])).toBe("eu");
  });
  it("o outro está melhor → o outro", () => {
    expect(suggestOwner("eu", [signal("eu", "Red"), signal("ele", "Green")])).toBe("ele");
  });
  it("empate ou eu melhor → eu", () => {
    expect(suggestOwner("eu", [signal("eu", "Yellow"), signal("ele", "Yellow")])).toBe("eu");
    expect(suggestOwner("eu", [signal("eu", "Green"), signal("ele", "Red")])).toBe("eu");
  });
  it("só o outro sinalizou: Tranquilo → o outro; Apertado → eu", () => {
    expect(suggestOwner("eu", [signal("eu", null), signal("ele", "Green")])).toBe("ele");
    expect(suggestOwner("eu", [signal("eu", null), signal("ele", "Yellow")])).toBe("eu");
  });
});
