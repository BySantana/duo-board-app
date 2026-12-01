import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatDuration, parseDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { DURATION_CHIPS } from "./parts";

/**
 * Duração em chips (15m … 2h) + campo livre que aceita `1h20`, `1:20`, `80`.
 * `value` é o texto digitado; o formulário converte com `parseDuration`.
 */
export function DurationField({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (text: string) => void;
  invalid?: boolean;
}) {
  const minutes = parseDuration(value);
  const [custom, setCustom] = useState(false);
  const isChip = minutes !== null && (DURATION_CHIPS as readonly number[]).includes(minutes);

  useEffect(() => {
    if (!isChip && value) setCustom(true);
  }, [isChip, value]);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {DURATION_CHIPS.map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={!custom && minutes === m}
          onClick={() => {
            setCustom(false);
            onChange(formatDuration(m));
          }}
          className={cn(
            "tabular h-9 min-w-12 rounded-full border px-3 text-body transition-colors duration-120",
            !custom && minutes === m
              ? "border-accent bg-accent/15 text-accent"
              : "bg-surface hover:bg-surface-2",
          )}
        >
          {formatDuration(m)}
        </button>
      ))}
      <Input
        id={id}
        value={custom || !isChip ? value : ""}
        onChange={(e) => {
          setCustom(true);
          onChange(e.target.value);
        }}
        placeholder="outra"
        aria-label="Outra duração"
        aria-invalid={invalid || undefined}
        className="tabular h-9 w-24"
        inputMode="text"
      />
    </div>
  );
}
