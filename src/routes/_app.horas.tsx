import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck, Plus } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { useTaskIndex } from "@/features/tasks/queries";
import { EntryList } from "@/features/time/EntryList";
import { QuickLog } from "@/features/time/QuickLog";
import { useQuickLog } from "@/features/time/QuickLogDialog";
import { useTimeEntries } from "@/features/time/queries";
import { TimerBar } from "@/features/time/TimerBar";
import { MemberTotals, WeekBars } from "@/features/time/Totals";
import { monthName, monthOf, monthRange, today, weekEnd, weekStart } from "@/lib/time";
import { cn } from "@/lib/utils";

const TABS = [
  { value: "hoje", label: "Hoje" },
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mês" },
] as const;
type Tab = (typeof TABS)[number]["value"];

const searchSchema = z.object({
  aba: z.enum(["hoje", "semana", "mes"]).default("hoje").catch("hoje"),
  /** Lançamentos de uma tarefa (vindo do detalhe/exclusão da tarefa), de qualquer data. */
  tarefa: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_app/horas")({
  validateSearch: searchSchema,
  component: HorasPage,
});

function rangeFor(tab: Tab): { from: string; to: string } {
  const t = today();
  if (tab === "hoje") return { from: t, to: t };
  if (tab === "semana") return { from: weekStart(t), to: weekEnd(t) };
  const { year, month } = monthOf(t);
  return monthRange(year, month);
}

function HorasPage() {
  const { aba, tarefa } = Route.useSearch();
  const quickLog = useQuickLog();
  const range = rangeFor(aba);
  const { data: entries, isLoading } = useTimeEntries(tarefa ? { taskId: tarefa } : range);
  const taskTitle = useTaskIndex().get(tarefa ?? "")?.title;
  const { year, month } = monthOf(today());

  return (
    <div className="space-y-6">
      <TimerBar variant="large" />

      <section
        aria-label="Lançar horas"
        className="hidden rounded-xl border bg-surface p-5 md:block"
      >
        <QuickLog />
      </section>
      <Button className="h-12 w-full md:hidden" onClick={() => quickLog.open()}>
        <Plus aria-hidden /> Lançar horas
      </Button>

      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label="Período" className="flex gap-1 rounded-lg bg-surface-2 p-1">
          {TABS.map((t) => (
            <Link
              key={t.value}
              to="/horas"
              search={{ aba: t.value }}
              aria-current={aba === t.value ? "page" : undefined}
              className={cn(
                "flex min-h-9 items-center rounded-md px-4 font-medium text-text-muted",
                aba === t.value && "bg-surface text-text shadow-sm",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <span className="flex-1" />
        <Button asChild variant="ghost">
          <Link to="/horas/fechamento" search={{ ano: year, mes: month }}>
            <CalendarCheck aria-hidden /> Fechamento de {monthName(month)}
          </Link>
        </Button>
      </div>

      {tarefa && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-info/10 px-3 py-2 text-info">
          <span className="min-w-0 flex-1">
            Lançamentos da tarefa <b className="font-medium">{taskTitle ?? "selecionada"}</b>, de
            qualquer data.
          </span>
          <Link
            to="/horas"
            search={{ aba }}
            className="font-medium underline-offset-4 hover:underline"
          >
            Limpar filtro
          </Link>
        </div>
      )}

      {entries && entries.length > 0 && <MemberTotals entries={entries} />}
      {!tarefa && aba === "semana" && entries && (
        <WeekBars weekStart={range.from} entries={entries} />
      )}

      <EntryList
        entries={entries}
        isLoading={isLoading}
        emptyText={
          tarefa
            ? "Nenhum lançamento nesta tarefa."
            : aba === "hoje"
              ? "Nada lançado hoje ainda. Dois toques: escolha a duração e lance."
              : "Nenhum lançamento neste período."
        }
      />
    </div>
  );
}
