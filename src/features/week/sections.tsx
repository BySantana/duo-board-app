import { Link } from "@tanstack/react-router";
import { ArrowRight, Ban, Check, NotebookPen, Plus } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactNode, useState } from "react";
import type { CapacityLevel, MyWeek } from "@/api/types";
import { DateChip } from "@/components/common/DateChip";
import { Duration } from "@/components/common/Duration";
import { MemberAvatar, roleColor } from "@/components/common/MemberAvatar";
import { Button } from "@/components/ui/button";
import { useMe, useMembers } from "@/features/auth/hooks";
import { LEVEL, LEVELS } from "@/features/capacity/levels";
import { useSetCapacity } from "@/features/capacity/mutations";
import { advanceLabel, nextStatus, STATUS_LABEL } from "@/features/tasks/transitions";
import { useQuickLog } from "@/features/time/QuickLogDialog";
import { useTimeEntries } from "@/features/time/queries";
import { formatDuration, formatInstant, today } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useAdvanceTask, useCompletePersonal } from "./mutations";

export function Section({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={title} className={cn("min-w-0 space-y-3", className)}>
      <header className="flex items-center gap-2">
        <h2 className="flex-1 font-semibold text-base">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

const itemMotion = (reduced: boolean | null) =>
  reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, x: 24, transition: { duration: 0.2 } },
      };

// ------------------------------------------------------------ 2. reuniões não lidas

export function UnreadMeetingsBanner({ meetings }: { meetings: MyWeek["unreadMeetings"] }) {
  const reduced = useReducedMotion();
  const first = meetings[0];
  return (
    <AnimatePresence initial={false}>
      {first && (
        <motion.div
          {...itemMotion(reduced)}
          className="flex items-center gap-3 rounded-xl border border-info/40 bg-info/10 p-4"
        >
          <NotebookPen className="size-5 shrink-0 text-info" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium">
              {meetings.length === 1
                ? "Reunião nova para ler"
                : `${meetings.length} reuniões novas para ler`}
            </p>
            <p className="truncate text-meta text-text-muted">
              {first.title} · {formatInstant(first.heldAt, "EEE d MMM, HH:mm")} ·{" "}
              {formatDuration(first.durationMinutes)}
            </p>
          </div>
          <Button asChild size="sm" className="bg-info text-bg hover:bg-info/90">
            {meetings.length === 1 ? (
              <Link to="/reunioes/$id" params={{ id: first.id }} search={{}}>
                Ler agora
              </Link>
            ) : (
              <Link to="/reunioes" search={{ filtro: "naolidas" }}>
                Ler agora
              </Link>
            )}
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------ 3. capacidade

export function CapacityPair({
  capacity,
  weekStart,
}: {
  capacity: MyWeek["capacity"];
  weekStart: string;
}) {
  const me = useMe();
  const members = useMembers();
  const [editing, setEditing] = useState(false);
  const setCapacity = useSetCapacity(me.id);
  const sorted = [...capacity].sort((a) => (a.memberId === me.id ? -1 : 1));

  const mine = capacity.find((c) => c.memberId === me.id);
  const choose = (level: CapacityLevel) => {
    setEditing(false);
    setCapacity.mutate({ weekStart, level, note: mine?.note ?? null });
  };

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {sorted.map((signal) => {
        const member = members.find((m) => m.id === signal.memberId);
        const isMe = signal.memberId === me.id;
        const level = signal.level ? LEVEL[signal.level] : null;
        const showPicker = isMe && (!level || editing);

        return (
          <div key={signal.memberId} className="rounded-xl border bg-surface p-4">
            <div className="flex items-center gap-3">
              <MemberAvatar member={member} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{isMe ? "Você" : signal.displayName}</p>
                {!showPicker &&
                  (level ? (
                    <p className="flex items-center gap-1.5 text-meta">
                      <span className={cn("size-2 rounded-full", level.dot)} aria-hidden />
                      {level.label}
                    </p>
                  ) : (
                    <p className="text-meta text-text-muted">Ainda não sinalizou</p>
                  ))}
              </div>
              {isMe && level && !editing && (
                <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
                  Mudar
                </Button>
              )}
            </div>
            {signal.note && !showPicker && (
              <p className="mt-2 text-meta text-text-muted">{signal.note}</p>
            )}
            {showPicker && (
              <fieldset className="mt-3">
                <legend className="mb-2 text-meta text-text-muted">Como está sua semana?</legend>
                <div className="grid grid-cols-3 gap-2">
                  {LEVELS.map((l) => (
                    <button
                      key={l.value}
                      type="button"
                      aria-pressed={signal.level === l.value}
                      onClick={() => choose(l.value)}
                      className={cn(
                        "flex min-h-11 items-center justify-center gap-1.5 rounded-lg border bg-surface-2 px-2 text-meta font-medium transition-colors duration-[120ms] hover:border-text-muted",
                        signal.level === l.value && l.soft,
                      )}
                    >
                      <span className={cn("size-2 rounded-full", l.dot)} aria-hidden />
                      {l.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------ 4. entregas

type WeekTask = MyWeek["tasks"][number];

export function MyDeliveries({ tasks }: { tasks: WeekTask[] }) {
  const reduced = useReducedMotion();
  const t = today();
  const groups = [
    { title: "Vencidas", items: tasks.filter((x) => x.overdue) },
    { title: "Hoje", items: tasks.filter((x) => !x.overdue && x.dueDate === t) },
    { title: "Esta semana", items: tasks.filter((x) => !x.overdue && x.dueDate > t) },
  ].filter((g) => g.items.length > 0);

  if (groups.length === 0) {
    return (
      <p className="rounded-xl border border-dashed px-4 py-6 text-center text-text-muted">
        Nenhuma entrega com prazo nesta semana.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.title} className="space-y-1.5">
          <h3
            className={cn(
              "px-1 text-meta font-medium text-text-muted",
              group.title === "Vencidas" && "text-danger",
            )}
          >
            {group.title} · {group.items.length}
          </h3>
          <ul className="divide-y overflow-hidden rounded-xl border bg-surface">
            <AnimatePresence initial={false}>
              {group.items.map((task) => (
                <motion.li key={task.id} layout={!reduced} {...itemMotion(reduced)}>
                  <DeliveryRow task={task} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      ))}
    </div>
  );
}

function DeliveryRow({ task }: { task: WeekTask }) {
  const me = useMe();
  const advance = useAdvanceTask();
  const next = nextStatus(task.status);
  const blocked = task.status === "Blocked";

  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <span
        className={cn("h-8 w-[3px] shrink-0 rounded-full", roleColor[me.role].solid)}
        aria-hidden
      />
      {next ? (
        <button
          type="button"
          onClick={() => advance.mutate({ task, to: next })}
          disabled={advance.isPending}
          aria-label={`${advanceLabel(next)}: ${task.title}`}
          title={advanceLabel(next)}
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors duration-[120ms] hover:border-accent hover:bg-accent/15",
            next === "Done" ? "border-success" : "border-text-muted",
          )}
        >
          {next === "Done" ? (
            <Check className="size-3.5 text-success opacity-0 hover:opacity-100" aria-hidden />
          ) : (
            <ArrowRight className="size-3.5 text-text-muted" aria-hidden />
          )}
        </button>
      ) : (
        <span
          className="flex size-6 shrink-0 items-center justify-center text-danger"
          title="Bloqueada: desbloqueie no detalhe da tarefa"
        >
          <Ban className="size-4" aria-label="Bloqueada" />
        </span>
      )}
      <Link to="/tarefas/$id" params={{ id: task.id }} className="min-w-0 flex-1 hover:underline">
        <p className="truncate">{task.title}</p>
        <p className={cn("text-meta text-text-muted", blocked && "text-danger")}>
          {STATUS_LABEL[task.status]}
        </p>
      </Link>
      <DateChip date={task.dueDate} overdue={task.overdue} />
    </div>
  );
}

// ------------------------------------------------------------ 5. horas da semana

export function WeekHours({ weekStart, weekEnd }: { weekStart: string; weekEnd: string }) {
  const me = useMe();
  const members = useMembers();
  const quickLog = useQuickLog();
  const { data: entries = [], isLoading } = useTimeEntries({ from: weekStart, to: weekEnd });
  const other = members.find((m) => m.id !== me.id);

  const sumOf = (id: string | undefined, date?: string) =>
    entries
      .filter((e) => e.memberId === id && (!date || e.date === date))
      .reduce((s, e) => s + e.durationMinutes, 0);
  const mine = sumOf(me.id);
  const theirs = sumOf(other?.id);
  const total = mine + theirs;
  const mineToday = sumOf(me.id, today());

  return (
    <div className="space-y-4 rounded-xl border bg-surface p-4">
      <div className="flex items-end gap-4">
        <div className="flex-1">
          <p className="text-meta text-text-muted">Você hoje</p>
          <Duration minutes={mineToday} className="font-semibold text-page leading-none" />
        </div>
        <Button onClick={() => quickLog.open()}>
          <Plus aria-hidden /> Lançar
        </Button>
      </div>
      <div>
        <div
          className="flex h-3 overflow-hidden rounded-full bg-surface-2"
          role="img"
          aria-label={`Semana: você ${formatDuration(mine)}, ${other?.displayName ?? "parceiro"} ${formatDuration(theirs)}`}
        >
          {!isLoading && total > 0 && (
            <>
              <div
                className={cn(
                  "h-full transition-[width] duration-[320ms]",
                  roleColor[me.role].solid,
                )}
                style={{ width: `${(mine / total) * 100}%` }}
              />
              {other && (
                <div
                  className={cn(
                    "h-full transition-[width] duration-[320ms]",
                    roleColor[other.role].solid,
                  )}
                  style={{ width: `${(theirs / total) * 100}%` }}
                />
              )}
            </>
          )}
        </div>
        <div className="mt-2 flex justify-between text-meta text-text-muted">
          <span>
            Você <Duration minutes={mine} className="text-text" />
          </span>
          <span>
            {other?.displayName.split(" ")[0]} <Duration minutes={theirs} className="text-text" />
          </span>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ 7. pessoal

export function PersonalPreview({ items }: { items: MyWeek["personalItems"] }) {
  const reduced = useReducedMotion();
  const complete = useCompletePersonal();
  const visible = items.slice(0, 5);

  if (visible.length === 0) {
    return (
      <p className="rounded-xl border border-dashed px-4 py-6 text-center text-text-muted">
        Nada pendente na sua lista pessoal.
      </p>
    );
  }

  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-surface">
      <AnimatePresence initial={false}>
        {visible.map((item) => (
          <motion.li
            key={item.id}
            layout={!reduced}
            {...itemMotion(reduced)}
            className="flex items-center gap-3 px-3 py-2.5"
          >
            <button
              type="button"
              aria-label={`Concluir: ${item.title}`}
              onClick={() => complete.mutate(item)}
              className="size-5 shrink-0 rounded-md border-2 border-text-muted transition-colors duration-[120ms] hover:border-accent hover:bg-accent/15"
            />
            <span className="min-w-0 flex-1 truncate">{item.title}</span>
            {item.dueDate && <DateChip date={item.dueDate} />}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
