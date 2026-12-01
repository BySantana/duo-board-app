import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, X } from "lucide-react";
import { useId, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { errorMessage, hasCode } from "@/api/errors";
import type { CapacityLevel, Guid, MemberSignal, Task, TaskPriority } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMe, useMembers } from "@/features/auth/hooks";
import { LEVEL } from "@/features/capacity/levels";
import { parseDuration } from "@/lib/time";
import { useCreateTask } from "./mutations";
import { useCurrentCapacity } from "./queries";
import { PRIORITY_LABEL } from "./transitions";

const PRIORITIES: TaskPriority[] = ["Low", "Normal", "High", "Urgent"];
const RANK: Record<CapacityLevel, number> = { Green: 0, Yellow: 1, Red: 2 };

const schema = z.object({
  title: z.string().trim().min(1, "Dê um título").max(120, "Até 120 caracteres"),
  ownerId: z.string().min(1),
  priority: z.enum(["Low", "Normal", "High", "Urgent"]),
  dueDate: z.string(),
  estimate: z
    .string()
    .refine((v) => !v.trim() || parseDuration(v) !== null, "Use 45, 1h, 1h30 ou 1:30"),
});
type FormValues = z.infer<typeof schema>;

/**
 * Sugestão de dono: o outro só quando está com a capacidade melhor que a minha (ou eu não
 * sinalizei e ele está Tranquilo). Empate ou sem sinal → eu. É só o valor inicial do campo.
 */
export function suggestOwner(meId: Guid, signals: MemberSignal[] | undefined): Guid {
  const mine = signals?.find((s) => s.memberId === meId)?.level ?? null;
  const other = signals?.find((s) => s.memberId !== meId && s.level);
  if (!other?.level) return meId;
  if (mine === null) return other.level === "Green" ? other.memberId : meId;
  return RANK[other.level] < RANK[mine] ? other.memberId : meId;
}

/** Formulário inline de nova tarefa (topo da coluna A fazer / topo da lista). */
export function NewTaskForm({
  onDone,
  onCreated,
}: {
  onDone: () => void;
  onCreated?: (task: Task) => void;
}) {
  const me = useMe();
  const members = useMembers();
  const { data: signals } = useCurrentCapacity();
  const create = useCreateTask();
  const id = useId();

  const suggested = useMemo(() => suggestOwner(me.id, signals), [me.id, signals]);
  const signalOf = (memberId: Guid) => signals?.find((s) => s.memberId === memberId)?.level;

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: { title: "", ownerId: suggested, priority: "Normal", dueDate: "", estimate: "" },
    resetOptions: { keepDirtyValues: true },
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    try {
      const task = await create.mutateAsync({
        title: values.title.trim(),
        ownerId: values.ownerId,
        priority: values.priority,
        dueDate: values.dueDate || null,
        estimateMinutes: values.estimate.trim() ? parseDuration(values.estimate) : null,
      });
      toast.success("Tarefa criada");
      onCreated?.(task);
      form.reset({ ...values, title: "", dueDate: "", estimate: "" });
      form.setFocus("title");
    } catch (err) {
      if (hasCode(err, "work.invalid_title"))
        form.setError("title", { message: errorMessage(err) });
      else if (hasCode(err, "work.invalid_estimate"))
        form.setError("estimate", { message: errorMessage(err) });
      else toast.error(errorMessage(err));
    }
  });

  const ownerLevel = signalOf(form.watch("ownerId"));

  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape") onDone();
      }}
      className="space-y-3 rounded-lg border border-accent/50 bg-surface p-3"
      aria-label="Nova tarefa"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <Label htmlFor={`${id}-title`} className="sr-only">
            Título
          </Label>
          <Input
            id={`${id}-title`}
            autoFocus
            placeholder="O que precisa ser feito?"
            className="text-base"
            aria-invalid={!!errors.title}
            {...form.register("title")}
          />
          {errors.title && <p className="text-meta text-danger">{errors.title.message}</p>}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onDone}
          aria-label="Fechar nova tarefa"
        >
          <X />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label htmlFor={`${id}-owner`} className="text-meta text-text-muted">
            Dono
          </Label>
          <Controller
            control={form.control}
            name="ownerId"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id={`${id}-owner`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => {
                    const level = signalOf(m.id);
                    return (
                      <SelectItem key={m.id} value={m.id}>
                        {m.id === me.id ? "Eu" : m.displayName.split(" ")[0]}
                        {level && (
                          <span className="text-meta text-text-muted">
                            · {LEVEL[level].label.toLowerCase()}
                          </span>
                        )}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-priority`} className="text-meta text-text-muted">
            Prioridade
          </Label>
          <Controller
            control={form.control}
            name="priority"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id={`${id}-priority`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {PRIORITY_LABEL[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-due`} className="text-meta text-text-muted">
            Prazo
          </Label>
          <Input id={`${id}-due`} type="date" {...form.register("dueDate")} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-estimate`} className="text-meta text-text-muted">
            Estimativa
          </Label>
          <Input
            id={`${id}-estimate`}
            placeholder="1h30"
            inputMode="text"
            aria-invalid={!!errors.estimate}
            {...form.register("estimate")}
          />
          {errors.estimate && <p className="text-meta text-danger">{errors.estimate.message}</p>}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-meta text-text-muted">
          {form.watch("ownerId") === suggested && suggested !== me.id && ownerLevel
            ? `Sugestão: está ${LEVEL[ownerLevel].label.toLowerCase()} esta semana`
            : "Enter cria · Esc fecha"}
        </p>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending && <Loader2 className="animate-spin" aria-hidden />}
          Criar
        </Button>
      </div>
    </form>
  );
}
