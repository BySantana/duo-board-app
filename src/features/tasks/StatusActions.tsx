import { type ReactNode, useCallback, useState } from "react";
import type { Task, WorkTaskStatus } from "@/api/types";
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
import { useChangeStatus } from "./mutations";
import { canTransition } from "./transitions";

const REASON_MAX = 500;

/**
 * Fluxo de mudança de status: valida pela tabela de transições e, para `Blocked`, abre o diálogo
 * do motivo antes de chamar a API. Renderize `dialog` uma vez na tela que usa o hook.
 */
export function useStatusFlow(): {
  request: (task: Task, to: WorkTaskStatus) => boolean;
  dialog: ReactNode;
  isPending: boolean;
} {
  const change = useChangeStatus();
  const [blocking, setBlocking] = useState<Task | null>(null);

  const request = useCallback(
    (task: Task, to: WorkTaskStatus) => {
      if (task.status === to) return false;
      if (!canTransition(task.status, to, task.statusBeforeBlocked)) return false;
      if (to === "Blocked") setBlocking(task);
      else change.mutate({ task, to });
      return true;
    },
    [change],
  );

  const dialog = (
    <BlockDialog
      task={blocking}
      onCancel={() => setBlocking(null)}
      onConfirm={(reason) => {
        if (blocking) change.mutate({ task: blocking, to: "Blocked", blockedReason: reason });
        setBlocking(null);
      }}
    />
  );

  return { request, dialog, isPending: change.isPending };
}

function BlockDialog({
  task,
  onCancel,
  onConfirm,
}: {
  task: Task | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const trimmed = reason.trim();
  const error = !trimmed
    ? "Informe o motivo."
    : trimmed.length > REASON_MAX
      ? `Até ${REASON_MAX} caracteres.`
      : null;

  const close = () => {
    setReason("");
    setTouched(false);
    onCancel();
  };

  return (
    <Dialog open={!!task} onOpenChange={(open) => !open && close()}>
      <DialogContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (error) return;
            onConfirm(trimmed);
            setReason("");
            setTouched(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>Bloquear tarefa</DialogTitle>
            <DialogDescription className="line-clamp-2">{task?.title}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="block-reason">O que está travando?</Label>
            <Textarea
              id="block-reason"
              autoFocus
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex.: aguardando acesso ao ambiente"
              aria-invalid={touched && !!error}
              aria-describedby="block-reason-hint"
              className="text-base"
            />
            <p
              id="block-reason-hint"
              className={touched && error ? "text-meta text-danger" : "text-meta text-text-muted"}
            >
              {touched && error ? error : `${trimmed.length}/${REASON_MAX}`}
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive">
              Bloquear
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
