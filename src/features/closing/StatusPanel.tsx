import {
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  type Lock,
  LockOpen,
  RotateCcw,
} from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import type { PeriodCommand } from "@/api/endpoints/time";
import { hasCode } from "@/api/errors";
import type { Period, PeriodStatus } from "@/api/types";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMe, useMembers, useOtherMember } from "@/features/auth/hooks";
import { formatInstant, monthName, monthOf, today } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useExportCsv, usePeriodAction } from "./queries";
import { type ClosingButton, closingButtons, LOG_VERB, REASON_COPY, STATUS_LABEL } from "./rules";

const TONE: Record<PeriodStatus, { className: string; icon: typeof Lock }> = {
  Open: { className: "bg-success/15 text-success", icon: LockOpen },
  PendingConfirmation: { className: "bg-warning/15 text-warning", icon: Clock },
  Closed: { className: "bg-accent/15 text-accent", icon: CheckCircle2 },
  PendingReopen: { className: "bg-warning/15 text-warning", icon: RotateCcw },
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Explicação humana do status ("Aguardando Bruno confirmar. Lançamentos de novembro estão travados."). */
export function explainStatus(
  period: Period,
  role: "Titular" | "Parceiro",
  otherName: string,
): string {
  const name = monthName(period.month);
  const locked = `Lançamentos de ${name} estão travados.`;
  switch (period.status) {
    case "Open": {
      const current = monthOf(today());
      const running = period.year === current.year && period.month === current.month;
      return running
        ? `${cap(name)} ainda está em andamento. Lançamentos liberados.`
        : `Lançamentos de ${name} estão liberados. Peça o fechamento quando os números estiverem certos.`;
    }
    case "PendingConfirmation": {
      const mine = role === "Titular" ? period.confirmedByTitularAt : period.confirmedByParceiroAt;
      return mine
        ? `Aguardando ${otherName} confirmar. ${locked}`
        : `${otherName} pediu o fechamento. Confira os números e confirme. ${locked}`;
    }
    case "Closed":
      return `Fechado${period.closedAt ? ` em ${formatInstant(period.closedAt, "d 'de' MMM")}` : ""}. ${locked}`;
    case "PendingReopen":
      return period.reopenRequestedBy === role
        ? `Aguardando ${otherName} confirmar a reabertura. ${locked}`
        : `${otherName} pediu para reabrir o mês. ${locked}`;
  }
}

export function StatusPanel({ period }: { period: Period }) {
  const me = useMe();
  const other = useOtherMember();
  const otherName = other?.displayName.split(" ")[0] ?? "a outra pessoa";
  const action = usePeriodAction(period.year, period.month);
  const csv = useExportCsv();
  const [asking, setAsking] = useState<ClosingButton | null>(null);
  const { primary, secondary } = closingButtons(period, me.role);
  const tone = TONE[period.status];
  const Icon = tone.icon;
  const lastReopen = [...period.logs].reverse().find((l) => l.action === "ReopenRequested");
  const lastReject = [...period.logs].reverse().find((l) => l.action === "Rejected");

  const run = (button: ClosingButton) =>
    button.needsReason ? setAsking(button) : action.mutate({ command: button.command });

  return (
    <section
      aria-labelledby="status-h"
      className="space-y-4 rounded-xl border bg-surface p-4 md:p-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="status-h" className="sr-only">
          Status do mês
        </h2>
        <span
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-medium",
            tone.className,
          )}
        >
          <Icon className="size-4" aria-hidden />
          {STATUS_LABEL[period.status]}
        </span>
      </div>
      <p className="text-base md:text-body" aria-live="polite">
        {explainStatus(period, me.role, otherName)}
      </p>
      {period.status === "PendingReopen" && lastReopen?.reason && (
        <blockquote className="border-l-2 border-warning pl-3 text-text-muted">
          “{lastReopen.reason}”
        </blockquote>
      )}
      {period.status === "Open" && lastReject?.reason && period.logs.at(-1) === lastReject && (
        <blockquote className="border-l-2 border-danger pl-3 text-text-muted">
          Rejeitado: “{lastReject.reason}”
        </blockquote>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {primary && (
          <Button onClick={() => run(primary)} disabled={action.isPending} className="h-11 sm:h-9">
            {action.isPending && action.variables?.command === primary.command && (
              <Loader2 className="animate-spin" aria-hidden />
            )}
            {primary.label}
          </Button>
        )}
        {secondary.map((s) => (
          <Button
            key={s.command}
            variant="outline"
            onClick={() => run(s)}
            disabled={action.isPending}
            className={cn(
              "h-11 sm:h-9",
              s.command !== "request-reopen" && "text-danger hover:text-danger",
            )}
          >
            {s.label}
          </Button>
        ))}
        <Button
          variant="ghost"
          className="h-11 sm:ml-auto sm:h-9"
          onClick={() => csv.mutate({ year: period.year, month: period.month })}
          disabled={csv.isPending}
        >
          {csv.isPending ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <Download aria-hidden />
          )}
          Exportar CSV
        </Button>
      </div>

      <ReasonDialog
        button={asking}
        onClose={() => setAsking(null)}
        onSubmit={(reason) =>
          asking ? action.mutateAsync({ command: asking.command, reason }) : Promise.resolve()
        }
      />
    </section>
  );
}

// ------------------------------------------------------------ motivo

function ReasonDialog({
  button,
  onClose,
  onSubmit,
}: {
  button: ClosingButton | null;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<unknown>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const id = useId();
  const copy = button ? REASON_COPY[button.command as PeriodCommand] : undefined;

  const close = () => {
    setReason("");
    setError(null);
    onClose();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = reason.trim();
    if (!value) return setError("Informe o motivo");
    if (value.length > 500) return setError("Até 500 caracteres");
    setPending(true);
    try {
      await onSubmit(value);
      close();
    } catch (err) {
      if (hasCode(err, "timesheet.reason_required"))
        setError("Informe o motivo (até 500 caracteres)");
      else close(); // o toast já explicou
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={!!button} onOpenChange={(open) => !open && close()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{copy?.title ?? button?.label}</DialogTitle>
            <DialogDescription>O motivo fica no histórico do mês.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-reason`}>Motivo</Label>
            <Textarea
              id={`${id}-reason`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={copy?.placeholder}
              rows={3}
              maxLength={500}
              aria-invalid={!!error || undefined}
              autoFocus
            />
            <div className="flex justify-between text-meta">
              <span className="text-danger">{error}</span>
              <span className="tabular text-text-muted">{reason.length}/500</span>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {button?.label}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------ timeline

export function PeriodTimeline({ period }: { period: Period }) {
  const me = useMe();
  const members = useMembers();
  if (period.logs.length === 0) return null;
  const logs = [...period.logs].reverse();

  return (
    <section aria-labelledby="log-h" className="space-y-3 rounded-xl border bg-surface p-4 md:p-5">
      <h2 id="log-h" className="font-semibold text-section">
        Histórico
      </h2>
      <ol className="space-y-3">
        {logs.map((log) => {
          const member = members.find((m) => m.id === log.memberId);
          const who = log.memberId === me.id ? "Você" : (member?.displayName.split(" ")[0] ?? "");
          return (
            <li key={`${log.action}-${log.occurredAt}`} className="flex gap-3">
              <MemberAvatar member={member} size="sm" className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p>
                  {log.action === "Closed" ? (
                    <span className="font-medium">Mês fechado</span>
                  ) : log.action === "Reopened" ? (
                    <span>
                      <span className="font-medium">{who}</span> confirmou a reabertura
                    </span>
                  ) : (
                    <span>
                      <span className="font-medium">{who}</span> {LOG_VERB[log.action]}
                    </span>
                  )}
                  <span className="text-meta text-text-muted">
                    {" "}
                    · {formatInstant(log.occurredAt, "d MMM, HH:mm")}
                  </span>
                </p>
                {log.reason && <p className="mt-0.5 text-text-muted">“{log.reason}”</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
