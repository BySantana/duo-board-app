import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { errorMessage, isConflict } from "@/api/errors";
import type { Member, Task } from "@/api/types";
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
import { useReassignTask } from "./mutations";

const field = z.string().trim().min(1, "Obrigatório").max(1000, "Até 1000 caracteres");
const schema = z.object({ currentState: field, tried: field, nextStep: field });
type FormValues = z.infer<typeof schema>;

const FIELDS: { name: keyof FormValues; label: string; placeholder: string }[] = [
  { name: "currentState", label: "Estado atual", placeholder: "Ex.: metade feita, falta a tela" },
  { name: "tried", label: "O que já foi tentado", placeholder: "Ex.: ajustei a query do filtro" },
  { name: "nextStep", label: "Próximo passo", placeholder: "Ex.: escrever os testes" },
];

/** Reatribuir sempre passa por aqui: os 3 campos da nota de handoff são obrigatórios. */
export function HandoffDialog({
  task,
  to,
  open,
  onOpenChange,
}: {
  task: Task;
  to: Member;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const reassign = useReassignTask();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { currentState: "", tried: "", nextStep: "" },
  });
  const { errors } = form.formState;
  const firstName = to.displayName.split(" ")[0];

  const submit = form.handleSubmit(async (values) => {
    try {
      await reassign.mutateAsync({ task, newOwnerId: to.id, ...values });
      toast.success(`Tarefa passada para ${firstName}`);
      form.reset();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        isConflict(err)
          ? `Alterado por ${to.displayName}. Recarreguei, tente de novo.`
          : errorMessage(err),
      );
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Passar para {firstName}</DialogTitle>
            <DialogDescription>
              Deixe a nota de passagem: {firstName} vai ler isso antes de continuar.
            </DialogDescription>
          </DialogHeader>
          {FIELDS.map((f, i) => (
            <div key={f.name} className="space-y-1.5">
              <Label htmlFor={`${id}-${f.name}`}>{f.label}</Label>
              <Textarea
                id={`${id}-${f.name}`}
                rows={2}
                autoFocus={i === 0}
                placeholder={f.placeholder}
                className="text-base"
                aria-invalid={!!errors[f.name]}
                {...form.register(f.name)}
              />
              {errors[f.name] && <p className="text-meta text-danger">{errors[f.name]?.message}</p>}
            </div>
          ))}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={reassign.isPending}>
              {reassign.isPending && <Loader2 className="animate-spin" aria-hidden />}
              Passar tarefa
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
