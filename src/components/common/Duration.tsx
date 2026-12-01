import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";

/** Sempre `1h30`, `45m`, `8h`, em mono tabular. */
export function Duration({ minutes, className }: { minutes: number; className?: string }) {
  return <span className={cn("tabular", className)}>{formatDuration(minutes)}</span>;
}
