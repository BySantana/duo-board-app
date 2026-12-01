import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef } from "react";
import { flushSync } from "react-dom";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { errorMessage, hasCode, isApiError } from "@/api/errors";
import type { Meeting } from "@/api/types";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useMe, useMembers } from "@/features/auth/hooks";
import { useDayTotal, usePeriodLock } from "@/features/time/queries";
import { useMediaQuery } from "@/lib/hooks";
import {
  formatDuration,
  fromLocalInput,
  parseDuration,
  relativeDay,
  toDateOnly,
  toLocalInput,
} from "@/lib/time";
import { cn } from "@/lib/utils";
import { DurationField } from "./fields";
import { useCreateMeeting } from "./mutations";
import { durationSchema, heldAtSchema, summarySchema, titleSchema } from "./schema";

const NO_OWNER = "none";
const text500 = z.string().max(500, "Até 500 caracteres");

const schema = z.object({
  title: titleSchema,
  duration: durationSchema,
  heldAt: heldAtSchema,
  summary: summarySchema,
  decisions: z.array(z.object({ text: text500 })),
  actionItems: z.array(z.object({ text: text500, ownerId: z.string(), dueDate: z.string() })),
  logTime: z.boolean(),
});
type Values = z.infer<typeof schema>;

const DEFAULT_DURATION = 45;

/** Padrão: a reunião acabou agora (início = agora − duração). */
const startFor = (minutes: number) => toLocalInput(Date.now() - minutes * 60_000);

const emptyValues = (): Values => ({
  title: "",
  duration: formatDuration(DEFAULT_DURATION),
  heldAt: startFor(DEFAULT_DURATION),
  summary: "",
  decisions: [{ text: "" }],
  actionItems: [{ text: "", ownerId: NO_OWNER, dueDate: "" }],
  logTime: true,
});

/**
 * Composer do Titular: pensado para ser preenchido logo após a reunião, em 2 minutos.
 * Enter numa decisão/item adiciona outra linha; Ctrl+Enter salva.
 */
export function MeetingComposer({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (meeting: Meeting) => void;
}) {
  const desktop = useMediaQuery("(min-width: 768px)");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={desktop ? "right" : "bottom"}
        className={cn(
          "gap-0 overflow-y-auto bg-surface p-0",
          desktop ? "w-full sm:max-w-xl" : "max-h-[92dvh] rounded-t-2xl",
        )}
      >
        <SheetHeader className="border-b p-4 pr-12 md:p-6 md:pr-14">
          <SheetTitle>Nova reunião</SheetTitle>
          <SheetDescription>Registre o que foi decidido enquanto está fresco.</SheetDescription>
        </SheetHeader>
        {open && <ComposerForm onCreated={onCreated} onCancel={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  );
}

export function ComposerForm({
  onCreated,
  onCancel,
}: {
  onCreated: (meeting: Meeting) => void;
  onCancel: () => void;
}) {
  const me = useMe();
  const members = useMembers();
  const create = useCreateMeeting();
  const id = useId();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: emptyValues() });
  const { errors } = form.formState;
  const decisions = useFieldArray({ control: form.control, name: "decisions" });
  const items = useFieldArray({ control: form.control, name: "actionItems" });
  const heldAtTouched = useRef(false);

  const [durationText, heldAtText, logTime] = useWatch({
    control: form.control,
    name: ["duration", "heldAt", "logTime"],
  });
  const minutes = parseDuration(durationText);
  const heldAtIso = fromLocalInput(heldAtText);
  const date = heldAtIso ? toDateOnly(new Date(heldAtIso)) : null;
  const lock = usePeriodLock(date);
  const day = useDayTotal(me.id, date ?? "");

  // Data/hora acompanha a duração até a pessoa mexer nela.
  useEffect(() => {
    if (!heldAtTouched.current && minutes) form.setValue("heldAt", startFor(minutes));
  }, [minutes, form]);

  const overLimit = logTime && !!minutes && !!date && !day.isLoading && minutes > day.remaining;

  const submit = form.handleSubmit(async (v) => {
    const willLog = v.logTime && !lock.locked;
    try {
      const meeting = await create.mutateAsync({
        title: v.title.trim(),
        heldAt: fromLocalInput(v.heldAt) as string,
        durationMinutes: parseDuration(v.duration) as number,
        summary: v.summary.trim() || null,
        decisions: v.decisions.map((d) => d.text.trim()).filter(Boolean),
        actionItems: v.actionItems
          .filter((a) => a.text.trim())
          .map((a) => ({
            text: a.text.trim(),
            suggestedOwnerId: a.ownerId === NO_OWNER ? null : a.ownerId,
            dueDate: a.dueDate || null,
          })),
        logTime: willLog,
      });
      toast.success(
        willLog
          ? `Reunião salva · ${formatDuration(meeting.durationMinutes)} lançados em Reunião`
          : "Reunião salva",
      );
      onCreated(meeting);
    } catch (err) {
      if (hasCode(err, "meetings.invalid_title"))
        form.setError("title", { message: errorMessage(err) });
      else if (hasCode(err, "meetings.invalid_duration"))
        form.setError("duration", { message: errorMessage(err) });
      else if (hasCode(err, "meetings.invalid_summary"))
        form.setError("summary", { message: errorMessage(err) });
      else if (isTimesheetError(err)) form.setError("logTime", { message: errorMessage(err) });
      else toast.error(errorMessage(err));
    }
  });

  // Foco direto no DOM: o `setFocus` do rhf só acha a linha nova depois de um tick.
  const formRef = useRef<HTMLFormElement>(null);
  const focusRow = (name: string) =>
    formRef.current?.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.focus();

  /** Enter numa linha: adiciona outra abaixo (se esta não estiver vazia). Backspace vazio: remove. */
  const rowKeys =
    (kind: "decisions" | "actionItems", index: number, count: number) =>
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (!e.currentTarget.value.trim()) return;
        // flushSync: a linha nova precisa existir no DOM antes do foco (senão a digitação
        // seguinte ainda cai na linha atual).
        if (index === count - 1)
          flushSync(() => {
            if (kind === "decisions") decisions.append({ text: "" }, { shouldFocus: false });
            else items.append({ text: "", ownerId: NO_OWNER, dueDate: "" }, { shouldFocus: false });
          });
        focusRow(`${kind}.${index + 1}.text`);
      } else if (e.key === "Backspace" && !e.currentTarget.value && count > 1) {
        e.preventDefault();
        flushSync(() => (kind === "decisions" ? decisions : items).remove(index));
        focusRow(`${kind}.${Math.max(0, index - 1)}.text`);
      }
    };

  const onFormKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void submit();
    } else if (
      e.key === "Enter" &&
      e.target instanceof HTMLInputElement &&
      e.target.type !== "submit"
    ) {
      // Enter em campo simples não envia sem querer.
      e.preventDefault();
    }
  };

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      onKeyDown={onFormKeyDown}
      className="space-y-5 p-4 md:p-6"
      noValidate
    >
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-title`}>Título</Label>
        <Input
          id={`${id}-title`}
          {...form.register("title")}
          placeholder="Sprint review"
          aria-invalid={!!errors.title || undefined}
          autoFocus
          maxLength={120}
        />
        {errors.title && <p className="text-meta text-danger">{errors.title.message}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${id}-duration`}>Duração</Label>
        <Controller
          control={form.control}
          name="duration"
          render={({ field }) => (
            <DurationField
              id={`${id}-duration`}
              value={field.value}
              onChange={field.onChange}
              invalid={!!errors.duration}
            />
          )}
        />
        {errors.duration && <p className="text-meta text-danger">{errors.duration.message}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${id}-when`}>Começou</Label>
        <Input
          id={`${id}-when`}
          type="datetime-local"
          {...form.register("heldAt", {
            onChange: () => {
              heldAtTouched.current = true;
            },
          })}
          aria-invalid={!!errors.heldAt || undefined}
          className="w-auto"
        />
        {errors.heldAt ? (
          <p className="text-meta text-danger">{errors.heldAt.message}</p>
        ) : (
          !heldAtTouched.current && (
            <p className="text-meta text-text-muted">Calculado como agora − duração.</p>
          )
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${id}-summary`}>Resumo</Label>
        <Textarea
          id={`${id}-summary`}
          rows={3}
          {...form.register("summary")}
          placeholder="O que mudou, em poucas linhas"
          aria-invalid={!!errors.summary || undefined}
        />
        {errors.summary && <p className="text-meta text-danger">{errors.summary.message}</p>}
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-body font-medium">Decisões</legend>
        {decisions.fields.map((f, i) => (
          <div key={f.id} className="flex items-center gap-2">
            <span className="tabular w-5 shrink-0 text-right text-text-muted">{i + 1}.</span>
            <Input
              {...form.register(`decisions.${i}.text`)}
              onKeyDown={rowKeys("decisions", i, decisions.fields.length)}
              placeholder={i === 0 ? "Entregar sexta" : "Outra decisão"}
              aria-label={`Decisão ${i + 1}`}
              aria-invalid={!!errors.decisions?.[i]?.text || undefined}
              maxLength={500}
            />
            {decisions.fields.length > 1 && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-9 shrink-0 text-text-muted"
                aria-label={`Remover decisão ${i + 1}`}
                onClick={() => decisions.remove(i)}
              >
                <X aria-hidden />
              </Button>
            )}
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="text-text-muted"
          onClick={() => decisions.append({ text: "" })}
        >
          <Plus aria-hidden /> Decisão
        </Button>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-body font-medium">Itens de ação</legend>
        {items.fields.map((f, i) => (
          <div key={f.id} className="space-y-2 rounded-lg bg-surface-2/60 p-2">
            <div className="flex items-center gap-2">
              <Input
                {...form.register(`actionItems.${i}.text`)}
                onKeyDown={rowKeys("actionItems", i, items.fields.length)}
                placeholder={i === 0 ? "Ajustar filtro" : "Outro item"}
                aria-label={`Item de ação ${i + 1}`}
                aria-invalid={!!errors.actionItems?.[i]?.text || undefined}
                maxLength={500}
              />
              {items.fields.length > 1 && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-9 shrink-0 text-text-muted"
                  aria-label={`Remover item ${i + 1}`}
                  onClick={() => items.remove(i)}
                >
                  <X aria-hidden />
                </Button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Controller
                control={form.control}
                name={`actionItems.${i}.ownerId`}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      className="h-9 w-36 bg-surface"
                      aria-label={`Dono sugerido do item ${i + 1}`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_OWNER}>Sem dono</SelectItem>
                      {members.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.id === me.id ? "Eu" : m.displayName.split(" ")[0]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <Input
                type="date"
                {...form.register(`actionItems.${i}.dueDate`)}
                aria-label={`Prazo do item ${i + 1}`}
                className="h-9 w-auto bg-surface"
              />
            </div>
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="text-text-muted"
          onClick={() => items.append({ text: "", ownerId: NO_OWNER, dueDate: "" })}
        >
          <Plus aria-hidden /> Item de ação
        </Button>
      </fieldset>

      <div className="space-y-1.5 rounded-lg border p-3">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={`${id}-log`} className="cursor-pointer">
            Lançar minhas horas
            {minutes && date && !lock.locked ? (
              <span className="font-normal text-text-muted">
                {" "}
                · {formatDuration(minutes)} em Reunião, {relativeDay(date)}
              </span>
            ) : null}
          </Label>
          <Controller
            control={form.control}
            name="logTime"
            render={({ field }) => (
              <Switch
                id={`${id}-log`}
                checked={field.value && !lock.locked}
                onCheckedChange={(v) => {
                  field.onChange(v);
                  form.clearErrors("logTime");
                }}
                disabled={lock.locked}
                aria-describedby={`${id}-log-help`}
              />
            )}
          />
        </div>
        <div id={`${id}-log-help`} aria-live="polite">
          {errors.logTime ? (
            <p className="text-meta text-danger">{errors.logTime.message}</p>
          ) : lock.locked ? (
            <p className="text-meta text-warning">
              {lock.message} A reunião será salva sem lançar horas.
            </p>
          ) : overLimit ? (
            <p className="text-meta text-warning">
              Passaria de 16h nesse dia: restam {formatDuration(day.remaining)}.
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={create.isPending} className="h-11 sm:h-9">
          {create.isPending && <Loader2 className="animate-spin" aria-hidden />}
          Salvar reunião
          <kbd className="ml-1 hidden rounded bg-bg/20 px-1 text-meta md:inline">Ctrl ↵</kbd>
        </Button>
      </div>
    </form>
  );
}

/** Erros do lançamento automático (`logTime`): aparecem perto do toggle. */
const isTimesheetError = (err: unknown) => isApiError(err) && !!err.code?.startsWith("timesheet.");
