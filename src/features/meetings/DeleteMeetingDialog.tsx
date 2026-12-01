import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { errorMessage, hasCode } from "@/api/errors";
import type { Meeting } from "@/api/types";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { usePeriodLock } from "@/features/time/queries";
import { formatDuration, fromDateOnly, monthName, monthOf } from "@/lib/time";
import { useDeleteMeeting } from "./mutations";
import { meetingDate, useMeetingLogEntry } from "./queries";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Excluir reunião (Titular). Sem "Desfazer": o dialog diz o que some junto e que as tarefas
 * criadas continuam. Mês das horas do `logTime` travado: explica e leva ao fechamento.
 */
export function DeleteMeetingDialog({
  meeting,
  open,
  onOpenChange,
  onDeleted,
}: {
  meeting: Meeting;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const log = useMeetingLogEntry(meeting, open);
  const lock = usePeriodLock(log.entry?.date ?? null);
  const remove = useDeleteMeeting();
  const [refused, setRefused] = useState(false);

  // Mês do lançamento (ou da reunião, se a API recusar sem o lançamento estar no cache).
  const lockedDate = log.entry?.date ?? meetingDate(meeting);
  const { year, month } = monthOf(lockedDate);
  const locked = lock.locked || refused;
  const tasks = meeting.actionItems.filter((a) => a.taskId).length;
  const checking = log.isLoading || (!!log.entry && lock.isLoading);

  const confirm = async () => {
    try {
      await remove.mutateAsync(meeting);
      toast.success("Reunião excluída");
      onOpenChange(false);
      onDeleted();
    } catch (err) {
      if (hasCode(err, "meetings.time_entry_locked")) setRefused(true);
      else toast.error(errorMessage(err));
    }
  };

  const gone = [
    meeting.decisions.length > 0 && plural(meeting.decisions.length, "decisão", "decisões"),
    meeting.actionItems.length > 0 &&
      plural(meeting.actionItems.length, "item de ação", "itens de ação"),
    meeting.reads.length > 0 && "as leituras",
    log.entry &&
      `${formatDuration(log.entry.durationMinutes)} lançados para você em ${format(
        fromDateOnly(log.entry.date),
        "d MMM",
        { locale: ptBR },
      )}`,
  ].filter((x): x is string => !!x);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir reunião?</AlertDialogTitle>
          <AlertDialogDescription className="line-clamp-2">{meeting.title}</AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-3 text-body">
          {checking ? (
            <p className="flex items-center gap-2 text-text-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Conferindo horas lançadas…
            </p>
          ) : locked ? (
            <div className="space-y-2 rounded-lg bg-warning/10 p-3" role="alert">
              <p>
                As horas desta reunião estão em {monthName(month)}, que está travado. Reabra o mês
                antes de excluir.
              </p>
              <Link
                to="/horas/fechamento"
                search={{ ano: year, mes: month }}
                className="font-medium text-accent underline-offset-4 hover:underline"
                onClick={() => onOpenChange(false)}
              >
                Ir para o fechamento de {monthName(month)}
              </Link>
            </div>
          ) : (
            <>
              {gone.length > 0 && (
                <div>
                  <p className="text-text-muted">Some junto:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {gone.map((g) => (
                      <li key={g}>{g}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-text-muted">
                {tasks > 0
                  ? `${plural(tasks, "tarefa criada", "tarefas criadas")} a partir dela ${
                      tasks === 1 ? "continua" : "continuam"
                    } existindo.`
                  : "Tarefas criadas a partir dela continuam existindo."}{" "}
                Não dá para desfazer.
              </p>
            </>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={confirm}
            disabled={checking || locked || remove.isPending}
          >
            {remove.isPending && <Loader2 className="animate-spin" aria-hidden />}
            Excluir reunião
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
