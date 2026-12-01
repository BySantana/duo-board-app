import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowRightLeft,
  Clock,
  Link2,
  MoreHorizontal,
  Play,
  Plus,
  SearchX,
  Trash2,
} from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { errorMessage, isNotFound } from "@/api/errors";
import type { Member, Task, TaskDetails, TaskPriority } from "@/api/types";
import { EmptyState } from "@/components/common/EmptyState";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMember, useMembers } from "@/features/auth/hooks";
import { useQuickLog } from "@/features/time/QuickLogDialog";
import { useStartTimer, useTimer } from "@/features/time/queries";
import { useMediaQuery } from "@/lib/hooks";
import { formatDuration, formatInstant, fromDateOnly, parseDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { DeleteTaskDialog } from "./DeleteTaskDialog";
import { HandoffDialog } from "./HandoffDialog";
import { useUpdateTask } from "./mutations";
import { StaleBadge, StatusPill, unblockLabel } from "./parts";
import { useSourceMeeting, useTask, useTaskTime } from "./queries";
import { useStatusFlow } from "./StatusActions";
import { PRIORITY_LABEL, STATUS_LABEL } from "./transitions";

const PRIORITIES: TaskPriority[] = ["Low", "Normal", "High", "Urgent"];

/** Detalhe da tarefa: Sheet lateral no desktop, bottom sheet no mobile. */
export function TaskSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const desktop = useMediaQuery("(min-width: 768px)");
  const { data, isLoading, error } = useTask(id);

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={desktop ? "right" : "bottom"}
        className={cn(
          "gap-0 overflow-y-auto bg-surface p-0",
          desktop ? "w-full sm:max-w-xl" : "max-h-[92dvh] rounded-t-2xl",
        )}
      >
        {isLoading ? (
          <SheetSkeleton />
        ) : data ? (
          <TaskDetail details={data} onDeleted={onClose} />
        ) : (
          <>
            <SheetHeader className="sr-only">
              <SheetTitle>Tarefa</SheetTitle>
              <SheetDescription>Não foi possível abrir</SheetDescription>
            </SheetHeader>
            <EmptyState
              icon={SearchX}
              className="m-6"
              title={
                isNotFound(error)
                  ? "Tarefa não encontrada. Ela pode ter sido excluída."
                  : errorMessage(error)
              }
              action={<Button onClick={onClose}>Voltar ao board</Button>}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function SheetSkeleton() {
  return (
    <div className="space-y-4 p-6" role="status" aria-busy="true" aria-label="Carregando tarefa">
      <SheetHeader className="sr-only">
        <SheetTitle>Carregando tarefa</SheetTitle>
        <SheetDescription>Carregando</SheetDescription>
      </SheetHeader>
      <Skeleton className="h-8 w-3/4" />
      <Skeleton className="h-8 w-32 rounded-full" />
      <Skeleton className="h-24 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}

function TaskDetail({ details, onDeleted }: { details: TaskDetails; onDeleted: () => void }) {
  const { task } = details;
  const members = useMembers();
  const owner = useMember(task.ownerId);
  const other = members.find((m) => m.id !== task.ownerId);
  const update = useUpdateTask();
  const status = useStatusFlow();
  const [handoff, setHandoff] = useState(false);
  // Destino congelado ao abrir: depois do sucesso o dono muda, mas o dialog ainda anima saindo.
  const [handoffTo, setHandoffTo] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState(false);
  const id = useId();

  const save = (patch: Parameters<typeof update.mutate>[0]["patch"]) =>
    update.mutate({ task, patch });

  return (
    <div className="flex flex-col">
      <SheetHeader className="gap-3 border-b p-4 pr-12 md:p-6 md:pr-14">
        <SheetDescription className="sr-only">Detalhe da tarefa</SheetDescription>
        <InlineTitle task={task} onSave={(title) => save({ title })} />
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill task={task} onPick={(to) => status.request(task, to)} />
          <StaleBadge task={task} />
          <span className="flex-1" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Mais ações">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => setDeleting(true)}
                className="text-danger focus:text-danger"
              >
                <Trash2 aria-hidden /> Excluir tarefa
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {task.status === "Blocked" && (
          <div className="space-y-2 rounded-lg bg-danger/10 p-3">
            <p className="text-danger">
              <span className="font-medium">Bloqueada:</span> {task.blockedReason}
            </p>
            {task.statusBeforeBlocked && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  task.statusBeforeBlocked && status.request(task, task.statusBeforeBlocked)
                }
              >
                {unblockLabel(task)}
              </Button>
            )}
          </div>
        )}
      </SheetHeader>

      <div className="space-y-6 p-4 md:p-6">
        {/* dono */}
        <Field label="Dono">
          <div className="flex flex-wrap items-center gap-2">
            <MemberAvatar member={owner} size="sm" />
            <span className="font-medium">{owner?.displayName}</span>
            <span className="flex-1" />
            {other && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setHandoffTo(other);
                  setHandoff(true);
                }}
              >
                <ArrowRightLeft aria-hidden /> Passar para {other.displayName.split(" ")[0]}
              </Button>
            )}
          </div>
        </Field>

        {/* prazo, prioridade, estimativa */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-due`} className="text-meta text-text-muted">
              Prazo
            </Label>
            <Input
              id={`${id}-due`}
              type="date"
              defaultValue={task.dueDate ?? ""}
              key={`due-${task.version}`}
              onBlur={(e) => {
                const value = e.target.value || null;
                if (value !== task.dueDate) save({ dueDate: value });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-priority`} className="text-meta text-text-muted">
              Prioridade
            </Label>
            <Select
              value={task.priority}
              onValueChange={(v) => save({ priority: v as TaskPriority })}
            >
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
          </div>
          <EstimateField task={task} onSave={(estimateMinutes) => save({ estimateMinutes })} />
        </div>

        <TimeSection task={task} />

        {/* descrição */}
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-desc`} className="text-meta text-text-muted">
            Descrição
          </Label>
          <Textarea
            id={`${id}-desc`}
            key={`desc-${task.version}`}
            defaultValue={task.description ?? ""}
            rows={3}
            maxLength={2000}
            placeholder="Contexto curto, sem código nem dados sensíveis."
            className="text-base"
            onBlur={(e) => {
              const value = e.target.value.trim() || null;
              if (value !== task.description) save({ description: value });
            }}
          />
        </div>

        {task.sourceMeetingId && <SourceMeeting meetingId={task.sourceMeetingId} />}

        <Timeline details={details} />
      </div>

      {status.dialog}
      {handoffTo && (
        <HandoffDialog task={task} to={handoffTo} open={handoff} onOpenChange={setHandoff} />
      )}
      <DeleteTaskDialog
        task={task}
        open={deleting}
        onOpenChange={setDeleting}
        onDeleted={onDeleted}
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-meta text-text-muted">{label}</p>
      {children}
    </div>
  );
}

/** Título editável inline: Enter ou sair do campo salva; Esc desfaz. */
function InlineTitle({ task, onSave }: { task: Task; onSave: (title: string) => void }) {
  const [value, setValue] = useState(task.title);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setValue(task.title), [task.title]);

  const commit = () => {
    const title = value.trim();
    if (!title || title.length > 120) {
      setError(title ? "Até 120 caracteres." : "O título não pode ficar vazio.");
      return;
    }
    setError(null);
    if (title !== task.title) onSave(title);
  };

  return (
    <div className="space-y-1">
      <SheetTitle asChild>
        <h2>
          <label htmlFor={`title-${task.id}`} className="sr-only">
            Título da tarefa
          </label>
          <textarea
            id={`title-${task.id}`}
            value={value}
            rows={1}
            onChange={(e) => setValue(e.target.value.replace(/\n/g, ""))}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              } else if (e.key === "Escape" && value !== task.title) {
                e.preventDefault();
                e.stopPropagation();
                setValue(task.title);
                setError(null);
              }
            }}
            aria-invalid={!!error}
            className="field-sizing-content -mx-2 block w-[calc(100%+1rem)] resize-none rounded-md bg-transparent px-2 py-1 font-semibold text-section leading-tight outline-none hover:bg-surface-2 focus:bg-surface-2"
          />
        </h2>
      </SheetTitle>
      {error && <p className="text-meta text-danger">{error}</p>}
    </div>
  );
}

function EstimateField({ task, onSave }: { task: Task; onSave: (minutes: number | null) => void }) {
  const id = useId();
  const initial = task.estimateMinutes ? formatDuration(task.estimateMinutes) : "";
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setValue(initial), [initial]);

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-meta text-text-muted">
        Estimativa
      </Label>
      <Input
        id={id}
        value={value}
        placeholder="1h30"
        aria-invalid={!!error}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => {
          if (!value.trim()) {
            setError(null);
            if (task.estimateMinutes !== null) onSave(null);
            return;
          }
          const minutes = parseDuration(value);
          if (minutes === null) {
            setError("Use 45, 1h, 1h30 ou 1:30");
            return;
          }
          setError(null);
          setValue(formatDuration(minutes));
          if (minutes !== task.estimateMinutes) onSave(minutes);
        }}
      />
      {error && <p className="text-meta text-danger">{error}</p>}
    </div>
  );
}

/** Estimativa vs. lançado (soma dos lançamentos dos dois) + timer e lançamento rápido. */
function TimeSection({ task }: { task: Task }) {
  const time = useTaskTime(task.id);
  const { data: timer } = useTimer();
  const start = useStartTimer();
  const quickLog = useQuickLog();
  const estimate = task.estimateMinutes;
  const ratio = estimate ? Math.min(1, time.total / estimate) : 0;
  const over = !!estimate && time.total > estimate;
  const timerHere = timer?.taskId === task.id;

  const startTimer = () =>
    start.mutate(
      { category: "Development", taskId: task.id },
      {
        onSuccess: () => toast.success("Timer iniciado nesta tarefa"),
        onError: (err) => toast.error(errorMessage(err)),
      },
    );

  return (
    <section aria-label="Horas da tarefa" className="space-y-3 rounded-xl border p-4">
      <div className="flex items-baseline gap-2">
        <Clock className="size-4 self-center text-text-muted" aria-hidden />
        {time.isLoading ? (
          <Skeleton className="h-5 w-40" />
        ) : (
          <p>
            <span className="tabular font-medium">{formatDuration(time.total)}</span>{" "}
            <span className="text-text-muted">
              lançadas
              {estimate ? (
                <>
                  {" "}
                  de <span className="tabular">{formatDuration(estimate)}</span> estimadas
                </>
              ) : (
                " · sem estimativa"
              )}
            </span>
          </p>
        )}
      </div>
      {estimate ? (
        <div
          className="h-2 overflow-hidden rounded-full bg-surface-2"
          role="progressbar"
          aria-label="Lançado em relação à estimativa"
          aria-valuemin={0}
          aria-valuemax={estimate}
          aria-valuenow={Math.min(time.total, estimate)}
        >
          <div
            className={cn("h-full rounded-full", over ? "bg-warning" : "bg-accent")}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={startTimer}
          disabled={!!timer || start.isPending || task.status === "Done"}
          title={timer && !timerHere ? "Já há um timer rodando" : undefined}
        >
          <Play aria-hidden />
          {timerHere ? "Timer rodando nesta tarefa" : "Iniciar timer nesta tarefa"}
        </Button>
        <Button size="sm" variant="outline" onClick={() => quickLog.open({ taskId: task.id })}>
          <Plus aria-hidden /> Lançar horas
        </Button>
      </div>
    </section>
  );
}

function SourceMeeting({ meetingId }: { meetingId: string }) {
  const { data, isLoading, isError } = useSourceMeeting(meetingId);
  return (
    <Field label="Origem">
      {isLoading ? (
        <Skeleton className="h-5 w-48" />
      ) : data?.deleted ? (
        <p className="text-text-muted/70 italic">Reunião de origem excluída</p>
      ) : data ? (
        <Link
          to="/reunioes/$id"
          params={{ id: meetingId }}
          search={{}}
          className="inline-flex items-center gap-2 text-accent hover:underline"
        >
          <Link2 className="size-4" aria-hidden />
          {data.meeting.title}
          <span className="text-meta text-text-muted">
            · {formatInstant(data.meeting.heldAt, "d MMM")}
          </span>
        </Link>
      ) : isError ? (
        <p className="text-text-muted">Não consegui carregar a reunião.</p>
      ) : null}
    </Field>
  );
}

// ------------------------------------------------------------ timeline

type TimelineItem =
  | { type: "activity"; key: string; at: string; text: ReactNode; actorId: string }
  | { type: "handoff"; key: string; at: string; note: TaskDetails["handoffs"][number] };

function Timeline({ details }: { details: TaskDetails }) {
  const members = useMembers();
  const first = (id: string | null) =>
    members.find((m) => m.id === id)?.displayName.split(" ")[0] ?? "alguém";
  const due = (v: string | null) =>
    v ? format(fromDateOnly(v), "d MMM", { locale: ptBR }) : "sem prazo";
  const status = (v: string | null) =>
    v && v in STATUS_LABEL ? STATUS_LABEL[v as keyof typeof STATUS_LABEL] : (v ?? "—");

  // OwnerChanged junto de uma nota de passagem vira só a nota (mesma ação).
  const handoffTimes = details.handoffs.map((h) => Date.parse(h.createdAt));
  const items: TimelineItem[] = [
    ...details.activities
      .filter(
        (a) =>
          a.kind !== "OwnerChanged" ||
          !handoffTimes.some((t) => Math.abs(t - Date.parse(a.occurredAt)) < 10_000),
      )
      .map((a): TimelineItem => {
        const actor = first(a.actorId);
        const text =
          a.kind === "Created" ? (
            <>
              <b>{actor}</b> criou a tarefa
            </>
          ) : a.kind === "StatusChanged" ? (
            <>
              <b>{actor}</b> moveu de {status(a.from)} para <b>{status(a.to)}</b>
            </>
          ) : a.kind === "OwnerChanged" ? (
            <>
              <b>{actor}</b> passou de {first(a.from)} para <b>{first(a.to)}</b>
            </>
          ) : (
            <>
              <b>{actor}</b> mudou o prazo de {due(a.from)} para <b>{due(a.to)}</b>
            </>
          );
        return {
          type: "activity",
          key: `${a.kind}-${a.occurredAt}-${a.to}`,
          at: a.occurredAt,
          text,
          actorId: a.actorId,
        };
      }),
    ...details.handoffs.map(
      (note): TimelineItem => ({
        type: "handoff",
        key: `h-${note.createdAt}`,
        at: note.createdAt,
        note,
      }),
    ),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <section aria-label="Histórico" className="space-y-3">
      <h3 className="font-medium">Histórico</h3>
      <ol className="space-y-3 border-l pl-4">
        {items.map((item) =>
          item.type === "activity" ? (
            <li key={item.key} className="relative text-text-muted">
              <TimelineDot member={members.find((m) => m.id === item.actorId)} />
              <span className="[&_b]:font-medium [&_b]:text-text">{item.text}</span>
              <span className="tabular ml-2 text-meta">{formatInstant(item.at)}</span>
            </li>
          ) : (
            <li key={item.key} className="relative">
              <TimelineDot member={members.find((m) => m.id === item.note.authorId)} />
              <div className="space-y-2 rounded-lg bg-surface-2 p-3">
                <p className="text-meta text-text-muted">
                  Nota de passagem · {first(item.note.fromOwnerId)} → {first(item.note.toOwnerId)} ·{" "}
                  <span className="tabular">{formatInstant(item.at)}</span>
                </p>
                <dl className="grid gap-1.5 sm:grid-cols-[8rem_1fr]">
                  <dt className="text-meta text-text-muted">Estado atual</dt>
                  <dd className="break-words">{item.note.currentState}</dd>
                  <dt className="text-meta text-text-muted">Já tentado</dt>
                  <dd className="break-words">{item.note.tried}</dd>
                  <dt className="text-meta text-text-muted">Próximo passo</dt>
                  <dd className="break-words">{item.note.nextStep}</dd>
                </dl>
              </div>
            </li>
          ),
        )}
      </ol>
    </section>
  );
}

function TimelineDot({ member }: { member: Member | undefined }) {
  return (
    <span
      aria-hidden
      className={cn(
        "-left-[21px] absolute top-1.5 size-2.5 rounded-full ring-4 ring-surface",
        member?.role === "Parceiro" ? "bg-parceiro" : "bg-titular",
      )}
    />
  );
}
