import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Clock, Lock, Pencil, Trash2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useMemo } from "react";
import type { DateOnly, Member, TimeEntry } from "@/api/types";
import { Duration } from "@/components/common/Duration";
import { EmptyState } from "@/components/common/EmptyState";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useMe, useMembers } from "@/features/auth/hooks";
import { useTaskIndex } from "@/features/tasks/queries";
import { fromDateOnly, today, yesterday } from "@/lib/time";
import { cn } from "@/lib/utils";
import { CATEGORY } from "./categories";
import { useQuickLog } from "./QuickLogDialog";
import { usePeriodLock } from "./queries";
import { useDeferredDelete, usePendingDeletes } from "./useDeferredDelete";

function dayTitle(date: DateOnly): string {
  const label = format(fromDateOnly(date), "EEE, d MMM", { locale: ptBR });
  if (date === today()) return `Hoje · ${label}`;
  if (date === yesterday()) return `Ontem · ${label}`;
  return label;
}

interface EntryListProps {
  entries: TimeEntry[] | undefined;
  isLoading: boolean;
  emptyText?: string;
}

/** Lançamentos agrupados por dia, com total do dia. Os do outro membro ficam suaves e sem ações. */
export function EntryList({ entries, isLoading, emptyText }: EntryListProps) {
  const hidden = usePendingDeletes();
  const quickLog = useQuickLog();

  const groups = useMemo(() => {
    const byDay = new Map<DateOnly, TimeEntry[]>();
    for (const e of entries ?? []) {
      if (hidden.has(e.id)) continue;
      const list = byDay.get(e.date) ?? [];
      list.push(e);
      byDay.set(e.date, list);
    }
    return [...byDay.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [entries, hidden]);

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-14 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={Clock}
        title={emptyText ?? "Nenhum lançamento por aqui."}
        action={<Button onClick={() => quickLog.open()}>Lançar horas</Button>}
      />
    );
  }

  return (
    <div className="space-y-6">
      {groups.map(([date, list]) => (
        <DayGroup key={date} date={date} entries={list} />
      ))}
    </div>
  );
}

function DayGroup({ date, entries }: { date: DateOnly; entries: TimeEntry[] }) {
  const me = useMe();
  const lock = usePeriodLock(date);
  const total = entries.reduce((s, e) => s + e.durationMinutes, 0);
  const mine = entries
    .filter((e) => e.memberId === me.id)
    .reduce((s, e) => s + e.durationMinutes, 0);

  return (
    <section aria-label={dayTitle(date)}>
      <header className="mb-2 flex items-baseline gap-2 px-1">
        <h3 className="flex-1 font-medium capitalize">{dayTitle(date)}</h3>
        {lock.locked && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Lock className="size-3.5 text-warning" aria-label={lock.message ?? "Mês travado"} />
            </TooltipTrigger>
            <TooltipContent>{lock.message}</TooltipContent>
          </Tooltip>
        )}
        <span className="text-meta text-text-muted">
          eu <Duration minutes={mine} /> · total <Duration minutes={total} className="text-text" />
        </span>
      </header>
      <ul className="divide-y overflow-hidden rounded-xl border bg-surface">
        {entries.map((e) => (
          <EntryRow key={e.id} entry={e} locked={lock.locked} lockMessage={lock.message} />
        ))}
      </ul>
    </section>
  );
}

function EntryRow({
  entry,
  locked,
  lockMessage,
}: {
  entry: TimeEntry;
  locked: boolean;
  lockMessage: string | null;
}) {
  const me = useMe();
  const members = useMembers();
  const tasks = useTaskIndex();
  const quickLog = useQuickLog();
  const remove = useDeferredDelete();
  const reduced = useReducedMotion();

  const owner: Member | undefined = members.find((m) => m.id === entry.memberId);
  const isMine = entry.memberId === me.id;
  const canEdit = isMine && !locked;
  const cat = CATEGORY[entry.category];
  const taskTitle = entry.taskId ? tasks.get(entry.taskId)?.title : null;

  const content = (
    <div className={cn("flex items-center gap-3 bg-surface px-3 py-2.5", !isMine && "opacity-60")}>
      <cat.icon className="size-4 shrink-0 text-text-muted" aria-label={cat.label} />
      <Duration minutes={entry.durationMinutes} className="w-12 shrink-0 font-medium" />
      <div className="min-w-0 flex-1">
        <p className="truncate">
          {taskTitle ?? <span className="text-text-muted">{cat.label}</span>}
        </p>
        {entry.note && <p className="truncate text-meta text-text-muted">{entry.note}</p>}
      </div>
      <MemberAvatar member={owner} size="sm" />
      {canEdit && (
        <div className="flex shrink-0">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Editar lançamento"
            onClick={() => quickLog.open({ entry })}
          >
            <Pencil aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Apagar lançamento"
            className="hidden text-text-muted hover:text-danger md:inline-flex"
            onClick={() => remove(entry)}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      )}
      {isMine && locked && (
        <Lock
          className="size-4 shrink-0 text-text-muted"
          aria-label={lockMessage ?? "Mês travado"}
        />
      )}
    </div>
  );

  if (!canEdit || reduced) return <li>{content}</li>;

  // Mobile: arrastar para a esquerda apaga (com "Desfazer").
  return (
    <li className="relative bg-danger">
      <span className="absolute inset-y-0 right-4 flex items-center gap-1 text-meta text-white md:hidden">
        <Trash2 className="size-4" aria-hidden /> Apagar
      </span>
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: -120, right: 0 }}
        dragElastic={0.1}
        dragSnapToOrigin
        onDragEnd={(_, info) => {
          if (info.offset.x < -90) remove(entry);
        }}
        className="relative touch-pan-y"
      >
        {content}
      </motion.div>
    </li>
  );
}
