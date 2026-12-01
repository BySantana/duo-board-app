import type { CapacityLevel } from "@/api/types";

export const LEVELS: { value: CapacityLevel; label: string; dot: string; soft: string }[] = [
  { value: "Green", label: "Tranquilo", dot: "bg-success", soft: "bg-success/15 text-success" },
  { value: "Yellow", label: "Apertado", dot: "bg-warning", soft: "bg-warning/15 text-warning" },
  { value: "Red", label: "Sem tempo", dot: "bg-danger", soft: "bg-danger/15 text-danger" },
];

export const LEVEL: Record<CapacityLevel, (typeof LEVELS)[number]> = Object.fromEntries(
  LEVELS.map((l) => [l.value, l]),
) as Record<CapacityLevel, (typeof LEVELS)[number]>;
