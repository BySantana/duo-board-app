import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Loader2, Lock } from "lucide-react";
import { useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { errorMessage, isLocked } from "@/api/errors";
import { keys } from "@/api/keys";
import type { Guid, TimeCategory, TimeEntry } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/features/auth/hooks";
import {
  formatDuration,
  fromDateOnly,
  isFutureDate,
  parseDuration,
  today,
  yesterday,
} from "@/lib/time";
import { cn } from "@/lib/utils";
import { CATEGORIES, CATEGORY, lastCategory, rememberCategory } from "./categories";
import {
  DAILY_LIMIT,
  isDailyLimit,
  useCreateEntry,
  useDayTotal,
  usePeriodLock,
  useUpdateEntry,
} from "./queries";
import { TaskPicker } from "./TaskPicker";

const CHIPS = [
  { label: "15m", minutes: 15 },
  { label: "30m", minutes: 30 },
  { label: "45m", minutes: 45 },
  { label: "1h", minutes: 60 },
  { label: "1h30", minutes: 90 },
  { label: "2h", minutes: 120 },
];

const schema = z.object({
  duration: z
    .string()
    .refine((v) => parseDuration(v) !== null, "Use 45, 1h, 1h30 ou 1:30")
    .refine((v) => (parseDuration(v) ?? 0) <= DAILY_LIMIT, "Máximo de 16h por lançamento"),
  category: z.enum(["Development", "Meeting", "Review", "Support", "Planning", "Other"]),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida")
    .refine((v) => !isFutureDate(v), "Não dá para lançar em data futura"),
  taskId: z.string().nullable(),
  note: z.string().max(300, "Até 300 caracteres"),
});
type FormValues = z.infer<typeof schema>;

interface QuickLogProps {
  /** Edita este lançamento em vez de criar um novo. */
  entry?: TimeEntry;
  /** Tarefa pré-selecionada (ex.: vindo do detalhe da tarefa). */
  defaultTaskId?: Guid | null;
  onDone?: () => void;
  autoFocus?: boolean;
  className?: string;
}

function dayLabel(date: string): string {
  if (date === today()) return "Hoje";
  if (date === yesterday()) return "Ontem";
  return format(fromDateOnly(date), "d MMM", { locale: ptBR });
}

/** O formulário mais importante: dois toques (chip `1h` → "Lançar"). */
export function QuickLog({
  entry,
  defaultTaskId = null,
  onDone,
  autoFocus,
  className,
}: QuickLogProps) {
  const me = useMe();
  const queryClient = useQueryClient();
  const uid = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const create = useCreateEntry();
  const update = useUpdateEntry();

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      duration: entry ? formatDuration(entry.durationMinutes) : "",
      category: entry?.category ?? lastCategory(),
      date: entry?.date ?? today(),
      taskId: entry?.taskId ?? defaultTaskId,
      note: entry?.note ?? "",
    },
  });

  const date = watch("date");
  const durationText = watch("duration");
  const category = watch("category");
  const minutes = parseDuration(durationText ?? "");
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today();

  const day = useDayTotal(me.id, validDate, entry?.id);
  const lock = usePeriodLock(validDate);
  // Editar um lançamento de mês travado também não pode.
  const originalLock = usePeriodLock(entry?.date ?? null);
  const locked = lock.locked || originalLock.locked;
  const lockMessage = lock.message ?? originalLock.message;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const durationMinutes = parseDuration(values.duration) ?? 0;
    if (day.total + durationMinutes > DAILY_LIMIT) {
      setError("duration", {
        message: `Passaria de 16h em ${dayLabel(values.date).toLowerCase()}. Restam ${formatDuration(day.remaining)}.`,
      });
      return;
    }

    const body = {
      date: values.date,
      durationMinutes,
      category: values.category as TimeCategory,
      taskId: values.taskId,
      note: values.note.trim() || null,
    };

    try {
      if (entry) {
        await update.mutateAsync({ id: entry.id, body: { ...body, version: entry.version } });
        toast.success("Lançamento atualizado");
      } else {
        await create.mutateAsync(body);
        toast.success(
          `${formatDuration(durationMinutes)} lançados em ${CATEGORY[body.category].label}`,
        );
        reset({ ...values, duration: "", note: "" });
      }
      rememberCategory(body.category);
      onDone?.();
    } catch (err) {
      if (isDailyLimit(err)) {
        setError("duration", { message: errorMessage(err) });
      } else if (isLocked(err)) {
        setFormError(errorMessage(err));
        queryClient.invalidateQueries({ queryKey: keys.periodAll() });
      } else {
        setFormError(errorMessage(err));
      }
    }
  });

  const remainingAfter = day.remaining - (minutes ?? 0);

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className={cn("space-y-4", className)}
      aria-label="Lançar horas"
    >
      {/* Duração */}
      <div className="space-y-2">
        <Label htmlFor={`${uid}-duration`}>Duração</Label>
        <div className="flex flex-wrap gap-2">
          {CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              aria-pressed={minutes === chip.minutes}
              onClick={() => setValue("duration", chip.label, { shouldValidate: true })}
              className={cn(
                "tabular h-10 min-w-14 rounded-full border px-3 font-medium transition-colors duration-[120ms]",
                minutes === chip.minutes
                  ? "border-accent bg-accent text-accent-fg"
                  : "bg-surface-2 hover:border-text-muted",
              )}
            >
              {chip.label}
            </button>
          ))}
          <Input
            id={`${uid}-duration`}
            inputMode="text"
            placeholder="1h20"
            autoComplete="off"
            autoFocus={autoFocus}
            aria-invalid={!!errors.duration}
            className="tabular h-10 w-24 text-base"
            {...register("duration")}
          />
        </div>
        {errors.duration && (
          <p role="alert" className="text-danger text-meta">
            {errors.duration.message}
          </p>
        )}
      </div>

      {/* Categoria */}
      <fieldset className="space-y-2">
        <legend className="mb-2 font-medium text-sm">Categoria</legend>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-surface-2 p-1 sm:grid-cols-6">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={category === c.value}
              onClick={() => setValue("category", c.value)}
              className={cn(
                "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md text-meta text-text-muted transition-colors duration-[120ms]",
                category === c.value && "bg-surface text-text shadow-sm",
              )}
            >
              <c.icon className="size-4" aria-hidden />
              {c.short}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Data e tarefa */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${uid}-date`}>Data</Label>
          <div className="flex gap-1">
            {[
              { label: "Hoje", value: today() },
              { label: "Ontem", value: yesterday() },
            ].map((d) => (
              <Button
                key={d.label}
                type="button"
                variant={date === d.value ? "secondary" : "ghost"}
                aria-pressed={date === d.value}
                className="h-11"
                onClick={() => setValue("date", d.value, { shouldValidate: true })}
              >
                {d.label}
              </Button>
            ))}
            <Input
              id={`${uid}-date`}
              type="date"
              max={today()}
              aria-invalid={!!errors.date}
              className="h-11 min-w-0 flex-1 text-base"
              {...register("date")}
            />
          </div>
          {errors.date && <p className="text-danger text-meta">{errors.date.message}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${uid}-task`}>Tarefa (opcional)</Label>
          <Controller
            control={control}
            name="taskId"
            render={({ field }) => (
              <TaskPicker id={`${uid}-task`} value={field.value} onChange={field.onChange} />
            )}
          />
        </div>
      </div>

      {/* Nota */}
      <div className="space-y-2">
        <Label htmlFor={`${uid}-note`}>Nota (opcional)</Label>
        <Input
          id={`${uid}-note`}
          maxLength={300}
          autoComplete="off"
          placeholder="Curta e genérica"
          aria-invalid={!!errors.note}
          className="h-11 text-base"
          {...register("note")}
        />
        {errors.note && <p className="text-danger text-meta">{errors.note.message}</p>}
      </div>

      {formError && (
        <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-danger">
          {formError}
        </p>
      )}

      {/* Feedback + ação */}
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-meta text-text-muted" aria-live="polite">
          {day.isLoading ? (
            " "
          ) : (
            <>
              {dayLabel(validDate)}: <span className="tabular">{formatDuration(day.total)}</span> ·{" "}
              {remainingAfter < 0 ? (
                <span className="text-danger">passaria do limite de 16h</span>
              ) : (
                <>
                  restam <span className="tabular">{formatDuration(day.remaining)}</span>
                </>
              )}
            </>
          )}
        </p>

        {locked ? (
          <p
            role="status"
            className="flex w-full items-center gap-2 rounded-lg bg-warning/10 px-3 py-2 text-warning sm:w-auto"
          >
            <Lock className="size-4 shrink-0" aria-hidden />
            {lockMessage}
          </p>
        ) : (
          <Button type="submit" className="h-11 min-w-28" disabled={isSubmitting || lock.isLoading}>
            {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
            {entry ? "Salvar" : "Lançar"}
          </Button>
        )}
      </div>
    </form>
  );
}
