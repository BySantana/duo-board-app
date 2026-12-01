import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  exportCsv,
  getPeriod,
  getReport,
  type PeriodCommand,
  periodAction,
} from "@/api/endpoints/time";
import { errorMessage, hasCode } from "@/api/errors";
import { keys } from "@/api/keys";
import type { DateOnly, Period } from "@/api/types";

/** Período do mês, com polling de 60 s (a confirmação do outro membro aparece sozinha). */
export function useClosingPeriod(year: number, month: number) {
  return useQuery({
    queryKey: keys.period(year, month),
    queryFn: () => getPeriod(year, month),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}

export function useReport(from: DateOnly, to: DateOnly, enabled = true) {
  return useQuery({
    queryKey: keys.report(from, to),
    queryFn: () => getReport(from, to),
    enabled,
  });
}

const SUCCESS: Record<PeriodCommand, (p: Period) => string> = {
  "request-close": () => "Fechamento pedido. Lançamentos do mês travados.",
  confirm: (p) => (p.status === "Closed" ? "Mês fechado" : "Confirmado"),
  reject: () => "Fechamento rejeitado. O mês voltou a ficar aberto.",
  "request-reopen": () => "Reabertura pedida",
  "confirm-reopen": () => "Mês reaberto. Lançamentos liberados.",
  "reject-reopen": () => "Reabertura recusada. O mês continua fechado.",
};

/** Ações de período → `time/period`, `time/entries` (o lock muda o que é editável) e relatório. */
export function usePeriodAction(year: number, month: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ command, reason }: { command: PeriodCommand; reason?: string }) =>
      periodAction(year, month, command, reason),
    onSuccess: (period, { command }) => {
      qc.setQueryData(keys.period(year, month), period);
      toast.success(SUCCESS[command](period));
      return Promise.all([
        qc.invalidateQueries({ queryKey: keys.timeEntriesAll() }),
        qc.invalidateQueries({ queryKey: keys.reportAll() }),
      ]);
    },
    onError: (err) => {
      // Estado mudou por trás (o outro membro agiu): recarrega para mostrar os botões certos.
      if (
        hasCode(err, "timesheet.invalid_period_state") ||
        hasCode(err, "timesheet.already_confirmed")
      )
        void qc.invalidateQueries({ queryKey: keys.period(year, month) });
      if (!hasCode(err, "timesheet.reason_required")) toast.error(errorMessage(err));
    },
  });
}

/** CSV: `fetch` com token → Blob → download com o nome do `Content-Disposition`. */
export function useExportCsv() {
  return useMutation({
    mutationFn: async ({ year, month }: { year: number; month: number }) => {
      const { blob, filename } = await exportCsv(year, month);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename ?? `horas-${year}-${String(month).padStart(2, "0")}.csv`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return a.download;
    },
    onSuccess: (name) => toast.success(`Baixando ${name}`),
    onError: (err) => toast.error(errorMessage(err)),
  });
}
