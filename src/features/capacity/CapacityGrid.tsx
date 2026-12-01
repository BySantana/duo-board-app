import { Loader2, Pencil } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import type { CapacityLevel, DateOnly, MemberSignal } from "@/api/types";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe, useMembers } from "@/features/auth/hooks";
import { addDaysTo, formatWeekRange } from "@/lib/time";
import { cn } from "@/lib/utils";
import { LEVEL, LEVELS } from "./levels";
import { useSetCapacity } from "./mutations";
import { useCapacityWeeks } from "./queries";

const NOTE_MAX = 200;

const weekTitle = (index: number) =>
  index === 0 ? "Esta semana" : index === 1 ? "Próxima semana" : `Daqui a ${index} semanas`;

/** Grade de capacidade: semana atual + 3 próximas, um bloco por membro. */
export function CapacityGrid({
  openCurrent = false,
  onOpened,
}: {
  /** Abre o editor do seu sinal na semana atual ao montar. */
  openCurrent?: boolean;
  onOpened?: () => void;
}) {
  const weeks = useCapacityWeeks(4);

  return (
    <ol className="grid grid-cols-1 gap-3 md:grid-cols-2 [&>*]:min-w-0">
      {weeks.map(({ week, query }, index) => (
        <li key={week} className="space-y-2.5 rounded-xl border bg-surface p-3 md:p-4">
          <h3 className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="font-medium">{weekTitle(index)}</span>
            <span className="text-meta text-text-muted">
              {formatWeekRange(week, addDaysTo(week, 6))}
            </span>
          </h3>
          {query?.data ? (
            <WeekSignals
              week={week}
              signals={query.data}
              autoOpen={index === 0 && openCurrent}
              onOpened={onOpened}
            />
          ) : query?.isError ? (
            <p className="text-meta text-text-muted">
              Não consegui carregar.{" "}
              <button type="button" className="underline" onClick={() => query.refetch()}>
                Tentar de novo
              </button>
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-16 rounded-lg" />
              <Skeleton className="h-16 rounded-lg" />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

function WeekSignals({
  week,
  signals,
  autoOpen,
  onOpened,
}: {
  week: DateOnly;
  signals: MemberSignal[];
  autoOpen: boolean;
  onOpened?: () => void;
}) {
  const me = useMe();
  const sorted = [...signals].sort((a) => (a.memberId === me.id ? -1 : 1));
  return (
    <div className="grid grid-cols-2 gap-2">
      {sorted.map((signal) =>
        signal.memberId === me.id ? (
          <EditableSignal
            key={signal.memberId}
            week={week}
            signal={signal}
            autoOpen={autoOpen}
            onOpened={onOpened}
          />
        ) : (
          <div key={signal.memberId} className="min-w-0 rounded-lg bg-surface-2 p-2.5">
            <SignalBody signal={signal} />
          </div>
        ),
      )}
    </div>
  );
}

function SignalBody({ signal, isMe = false }: { signal: MemberSignal; isMe?: boolean }) {
  const member = useMembers().find((m) => m.id === signal.memberId);
  const level = signal.level ? LEVEL[signal.level] : null;
  return (
    <div className="min-w-0 space-y-1.5 text-left">
      <p className="flex items-center gap-1.5 text-meta text-text-muted">
        <MemberAvatar member={member} size="sm" />
        <span className="truncate">
          {isMe ? "Você" : (member?.displayName ?? signal.displayName).split(" ")[0]}
        </span>
      </p>
      {level ? (
        <p
          className={cn(
            "inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-meta font-medium",
            level.soft,
          )}
        >
          <span className={cn("size-2 rounded-full", level.dot)} aria-hidden />
          {level.label}
        </p>
      ) : (
        <p className="h-6 text-meta text-text-muted italic leading-6">
          {isMe ? "Toque para sinalizar" : "Ainda não sinalizou"}
        </p>
      )}
      {signal.note && <p className="line-clamp-2 text-meta text-text-muted">{signal.note}</p>}
    </div>
  );
}

function EditableSignal({
  week,
  signal,
  autoOpen,
  onOpened,
}: {
  week: DateOnly;
  signal: MemberSignal;
  autoOpen: boolean;
  onOpened?: () => void;
}) {
  const [open, setOpen] = useState(autoOpen);
  useEffect(() => {
    if (!autoOpen) return;
    setOpen(true);
    onOpened?.();
  }, [autoOpen, onOpened]);
  const range = formatWeekRange(week, addDaysTo(week, 6));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`Sinalizar sua capacidade em ${range}`}
        className={cn(
          "group relative min-w-0 rounded-lg border border-dashed border-border p-2.5 transition-colors duration-[120ms] hover:border-text-muted focus-visible:outline-2 focus-visible:outline-accent",
          signal.level && "border-solid bg-surface-2",
        )}
      >
        <SignalBody signal={signal} isMe />
        <Pencil
          className="absolute top-2.5 right-2.5 size-3.5 text-text-muted opacity-60 group-hover:opacity-100"
          aria-hidden
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(20rem,calc(100vw-2rem))]">
        {open && <SignalEditor week={week} signal={signal} onDone={() => setOpen(false)} />}
      </PopoverContent>
    </Popover>
  );
}

function SignalEditor({
  week,
  signal,
  onDone,
}: {
  week: DateOnly;
  signal: MemberSignal;
  onDone: () => void;
}) {
  const me = useMe();
  const id = useId();
  const save = useSetCapacity(me.id);
  const [level, setLevel] = useState<CapacityLevel | null>(signal.level);
  const [note, setNote] = useState(signal.note ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!level) return;
    save.mutate({ weekStart: week, level, note: note.trim() || null });
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <fieldset>
        <legend className="mb-2 text-meta text-text-muted">Como está essa semana?</legend>
        <div className="grid grid-cols-3 gap-2">
          {LEVELS.map((l) => (
            <button
              key={l.value}
              type="button"
              aria-pressed={level === l.value}
              onClick={() => setLevel(l.value)}
              className={cn(
                "flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border bg-surface-2 px-1 text-meta font-medium transition-colors duration-[120ms] hover:border-text-muted",
                level === l.value && l.soft,
                level === l.value && "border-current",
              )}
            >
              <span className={cn("size-2 rounded-full", l.dot)} aria-hidden />
              {l.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-note`}>Nota (opcional)</Label>
        <Input
          id={`${id}-note`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={NOTE_MAX}
          placeholder="Semana corrida, pouco tempo livre"
          className="text-base md:text-body"
        />
        <p className="tabular text-right text-meta text-text-muted">
          {note.length}/{NOTE_MAX}
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!level || save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
          Salvar
        </Button>
      </div>
    </form>
  );
}
