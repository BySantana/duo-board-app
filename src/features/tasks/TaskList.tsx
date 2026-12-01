import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Task, TaskPriority, WorkTaskStatus } from "@/api/types";
import { DateChip } from "@/components/common/DateChip";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import { useMembers } from "@/features/auth/hooks";
import { shouldIgnoreShortcut } from "@/lib/shortcuts";
import { formatInstant } from "@/lib/time";
import { cn } from "@/lib/utils";
import { PriorityIcon, StaleBadge, StatusPill } from "./parts";
import { PRIORITY_LABEL } from "./transitions";

type SortKey = "title" | "owner" | "status" | "priority" | "dueDate" | "updatedAt";
type Sort = { key: SortKey; dir: 1 | -1 } | null;

const STATUS_ORDER: Record<WorkTaskStatus, number> = {
  Blocked: 0,
  Todo: 1,
  InProgress: 2,
  InReview: 3,
  Done: 4,
};
const PRIORITY_ORDER: Record<TaskPriority, number> = { Urgent: 0, High: 1, Normal: 2, Low: 3 };

interface TaskListProps {
  tasks: Task[];
  onStatus: (task: Task, to: WorkTaskStatus) => boolean;
  newIds?: Set<string>;
}

/** Tabela densa, ordenável, com seleção por teclado (`j`/`k`, Enter abre). */
export function TaskList({ tasks, onStatus, newIds }: TaskListProps) {
  const members = useMembers();
  const navigate = useNavigate();
  const [sort, setSort] = useState<Sort>(null);
  const [selected, setSelected] = useState(-1);
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);

  const rows = useMemo(() => {
    if (!sort) return tasks;
    const nameOf = (id: string) => members.find((m) => m.id === id)?.displayName ?? "";
    const value = (t: Task): string | number => {
      switch (sort.key) {
        case "title":
          return t.title.toLowerCase();
        case "owner":
          return nameOf(t.ownerId);
        case "status":
          return STATUS_ORDER[t.status];
        case "priority":
          return PRIORITY_ORDER[t.priority];
        case "dueDate":
          return t.dueDate ?? "9999-12-31";
        case "updatedAt":
          return t.updatedAt;
      }
    };
    return [...tasks].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
    });
  }, [tasks, sort, members]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (shouldIgnoreShortcut(e)) return;
      if (e.key === "j" || e.key === "k") {
        e.preventDefault();
        setSelected((i) => {
          const next =
            e.key === "j" ? Math.min(rows.length - 1, i + 1) : Math.max(0, i < 0 ? 0 : i - 1);
          rowRefs.current[next]?.scrollIntoView({ block: "nearest" });
          return next;
        });
      } else if (e.key === "Enter" && selected >= 0) {
        const task = rows[selected];
        if (!task) return;
        e.preventDefault();
        navigate({ to: "/tarefas/$id", params: { id: task.id }, search: (prev) => prev });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rows, selected, navigate]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s?.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));

  const th = (k: SortKey, label: string, className?: string) => (
    <th
      scope="col"
      aria-sort={sort?.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
      className={cn("px-2 py-2 text-left font-medium", className)}
    >
      <button
        type="button"
        onClick={() => toggleSort(k)}
        className="inline-flex items-center gap-1 text-meta text-text-muted hover:text-text"
      >
        {label}
        {sort?.key === k &&
          (sort.dir === 1 ? (
            <ArrowUp className="size-3" aria-hidden />
          ) : (
            <ArrowDown className="size-3" aria-hidden />
          ))}
      </button>
    </th>
  );

  return (
    <div className="overflow-hidden rounded-xl border bg-surface">
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">Tarefas. Use j e k para navegar e Enter para abrir.</caption>
        <thead className="border-b">
          <tr>
            {th("title", "Título", "pl-4")}
            {th("owner", "Dono", "hidden w-28 sm:table-cell")}
            {th("status", "Status", "w-36")}
            {th("priority", "Prioridade", "hidden w-28 md:table-cell")}
            {th("dueDate", "Prazo", "hidden w-24 sm:table-cell")}
            {th("updatedAt", "Atualizada", "hidden w-28 lg:table-cell")}
          </tr>
        </thead>
        <tbody>
          {rows.map((t, i) => {
            const owner = members.find((m) => m.id === t.ownerId);
            return (
              <tr
                key={t.id}
                ref={(el) => {
                  rowRefs.current[i] = el;
                }}
                aria-selected={i === selected}
                onMouseEnter={() => setSelected(i)}
                className={cn(
                  "border-b last:border-b-0",
                  i === selected && "bg-surface-2",
                  newIds?.has(t.id) && "animate-in fade-in slide-in-from-top-2",
                )}
              >
                <td className="py-2 pr-2 pl-4">
                  <div className="flex min-w-0 items-center gap-2">
                    <PriorityIcon priority={t.priority} />
                    <Link
                      to="/tarefas/$id"
                      params={{ id: t.id }}
                      search={(prev) => prev}
                      className="truncate font-medium hover:underline"
                    >
                      {t.title}
                    </Link>
                    {newIds?.has(t.id) && (
                      <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden />
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5 sm:hidden">
                    <MemberAvatar member={owner} size="sm" />
                    {t.dueDate && <DateChip date={t.dueDate} done={t.status === "Done"} />}
                    <StaleBadge task={t} />
                  </div>
                </td>
                <td className="hidden px-2 py-2 sm:table-cell">
                  <span className="flex items-center gap-2">
                    <MemberAvatar member={owner} size="sm" />
                    <span className="truncate text-meta">{owner?.displayName.split(" ")[0]}</span>
                  </span>
                </td>
                <td className="px-2 py-2">
                  <StatusPill task={t} size="sm" onPick={(to) => onStatus(t, to)} />
                </td>
                <td className="hidden px-2 py-2 text-meta text-text-muted md:table-cell">
                  {PRIORITY_LABEL[t.priority]}
                </td>
                <td className="hidden px-2 py-2 sm:table-cell">
                  {t.dueDate ? (
                    <DateChip date={t.dueDate} done={t.status === "Done"} />
                  ) : (
                    <span className="text-meta text-text-muted">—</span>
                  )}
                </td>
                <td className="hidden px-2 py-2 lg:table-cell">
                  <span className="tabular text-meta text-text-muted">
                    {formatInstant(t.updatedAt, "dd/MM HH:mm")}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
