import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, CloudOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Confetti } from "@/features/closing/Confetti";
import { useClosingPeriod, useReport } from "@/features/closing/queries";
import { CategoryChart, SplitPanel, TaskTable } from "@/features/closing/Report";
import { PeriodTimeline, StatusPanel } from "@/features/closing/StatusPanel";
import { formatInstant, monthName, monthOf, monthRange, today } from "@/lib/time";

const searchSchema = z.object({
  ano: z.coerce.number().int().min(2000).max(2100).optional().catch(undefined),
  mes: z.coerce.number().int().min(1).max(12).optional().catch(undefined),
});

/** Fora do layout de Horas (`horas_`): é uma página própria, não um painel de Horas. */
export const Route = createFileRoute("/_app/horas_/fechamento")({
  validateSearch: searchSchema,
  component: FechamentoPage,
});

const shift = (year: number, month: number, delta: number) => {
  const index = year * 12 + (month - 1) + delta;
  return { ano: Math.floor(index / 12), mes: (index % 12) + 1 };
};

function FechamentoPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const current = monthOf(today());
  const year = search.ano ?? current.year;
  const month = search.mes ?? current.month;
  const isFuture = year * 12 + month > current.year * 12 + current.month;
  const { from, to } = monthRange(year, month);

  const period = useClosingPeriod(year, month);
  const closed = period.data?.status === "Closed";
  const snapshots = period.data?.snapshots ?? [];
  // Escolha de snapshot vale só para o mês em que foi feita.
  const monthKey = `${year}-${month}`;
  const [picked, setPicked] = useState<{ key: string; at: string } | null>(null);
  const snapshotAt = picked?.key === monthKey ? picked.at : null;
  // Fechado: mostra o snapshot congelado (o mais recente, ou o escolhido no seletor).
  const snapshot = closed
    ? (snapshots.find((s) => s.createdAt === snapshotAt) ?? snapshots.at(-1))
    : undefined;
  const live = useReport(from, to, !snapshot && !isFuture);
  const report = snapshot?.report ?? live.data;

  // Confete quando o status passa para Closed enquanto a página está aberta.
  const [burst, setBurst] = useState(0);
  // (só dentro do mesmo mês: navegar para um mês já fechado não comemora)
  const prev = useRef<{ key: string; status?: string }>({ key: "" });
  useEffect(() => {
    const key = `${year}-${month}`;
    const status = period.data?.status;
    const before = prev.current;
    if (before.key === key && before.status && before.status !== "Closed" && status === "Closed")
      setBurst((n) => n + 1);
    prev.current = { key, status };
  }, [year, month, period.data?.status]);

  const go = (delta: number) => navigate({ search: shift(year, month, delta), replace: true });
  const next = shift(year, month, 1);
  const canNext = next.ano * 12 + next.mes <= current.year * 12 + current.month;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" aria-label="Mês anterior" onClick={() => go(-1)}>
            <ChevronLeft aria-hidden />
          </Button>
          <h2
            className="min-w-40 text-center font-semibold text-section capitalize"
            aria-live="polite"
          >
            {monthName(month)} {year}
          </h2>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Próximo mês"
            onClick={() => go(1)}
            disabled={!canNext}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <Link
          to="/horas"
          search={{ aba: "mes" }}
          className="text-meta text-text-muted hover:text-text hover:underline"
        >
          Ver lançamentos
        </Link>
      </div>

      {isFuture ? (
        <EmptyState icon={CloudOff} title="Esse mês ainda não começou." />
      ) : period.isLoading ? (
        <div className="space-y-4" role="status" aria-busy="true">
          <span className="sr-only">Carregando fechamento</span>
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      ) : period.isError || !period.data ? (
        <EmptyState
          icon={CloudOff}
          title="Não consegui carregar o fechamento."
          action={<Button onClick={() => period.refetch()}>Tentar de novo</Button>}
        />
      ) : (
        <>
          <StatusPanel period={period.data} />

          {closed && snapshots.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-body">
              <span className="text-text-muted">Números congelados em</span>
              <Select
                value={snapshot?.createdAt ?? ""}
                onValueChange={(at) => setPicked({ key: monthKey, at })}
              >
                <SelectTrigger className="h-9 w-auto" aria-label="Snapshot do fechamento">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[...snapshots].reverse().map((s, i) => (
                    <SelectItem key={s.createdAt} value={s.createdAt}>
                      {formatInstant(s.createdAt, "d MMM yyyy, HH:mm")}
                      {i === 0 ? " (mais recente)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {closed && snapshots.length === 1 && snapshot && (
            <p className="text-meta text-text-muted">
              Números congelados no fechamento, em{" "}
              {formatInstant(snapshot.createdAt, "d MMM, HH:mm")}.
            </p>
          )}

          {report ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
              <div className="lg:col-span-2">
                <SplitPanel report={report} />
              </div>
              <CategoryChart report={report} />
              <TaskTable report={report} />
            </div>
          ) : live.isLoading ? (
            <Skeleton className="h-48 rounded-xl" />
          ) : (
            <EmptyState
              icon={CloudOff}
              title="Não consegui carregar o relatório."
              action={<Button onClick={() => live.refetch()}>Tentar de novo</Button>}
            />
          )}

          <PeriodTimeline period={period.data} />
        </>
      )}
      <Confetti burst={burst} />
    </div>
  );
}
