import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { errorMessage, hasCode } from "@/api/errors";
import type { Task } from "@/api/types";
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
import { formatDuration } from "@/lib/time";
import { useDeleteTask } from "./mutations";
import { useSourceMeeting, useTaskTime } from "./queries";

/**
 * Excluir tarefa: sem "Desfazer" (a API apaga de verdade), então o dialog é a única proteção.
 * Com horas lançadas, o botão fica desabilitado e aparece o link para os lançamentos.
 */
export function DeleteTaskDialog({
  task,
  open,
  onOpenChange,
  onDeleted,
}: {
  task: Task;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const time = useTaskTime(task.id);
  // Se a reunião de origem já foi excluída, não há item de ação para voltar.
  const source = useSourceMeeting(task.sourceMeetingId);
  const remove = useDeleteTask();
  const [refused, setRefused] = useState(false);
  const hasTime = time.total > 0 || refused;

  const confirm = async () => {
    try {
      await remove.mutateAsync(task);
      toast.success("Tarefa excluída");
      onOpenChange(false);
      onDeleted();
    } catch (err) {
      if (hasCode(err, "work.task_has_time_entries")) {
        setRefused(true);
        time.refetch();
      } else {
        toast.error(errorMessage(err));
      }
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir tarefa?</AlertDialogTitle>
          <AlertDialogDescription className="line-clamp-2">{task.title}</AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-3 text-body">
          {time.isLoading ? (
            <p className="flex items-center gap-2 text-text-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Conferindo horas lançadas…
            </p>
          ) : hasTime ? (
            <div className="space-y-2 rounded-lg bg-warning/10 p-3" role="alert">
              <p>
                Esta tarefa tem <strong className="tabular">{formatDuration(time.total)}</strong>{" "}
                lançadas. Remova ou troque a tarefa desses lançamentos antes.
              </p>
              <Link
                to="/horas"
                search={{ aba: "hoje", tarefa: task.id }}
                className="font-medium text-accent underline-offset-4 hover:underline"
                onClick={() => onOpenChange(false)}
              >
                Ver lançamentos desta tarefa
              </Link>
            </div>
          ) : (
            <p className="text-text-muted">
              Some junto o histórico e as notas de passagem. Não dá para desfazer.
            </p>
          )}
          {task.sourceMeetingId && source.data && !source.data.deleted && (
            <p className="text-text-muted">
              Ela veio de uma reunião: o item de ação volta a ficar disponível para virar tarefa.
            </p>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={confirm}
            disabled={time.isLoading || hasTime || remove.isPending}
          >
            {remove.isPending && <Loader2 className="animate-spin" aria-hidden />}
            Excluir tarefa
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
