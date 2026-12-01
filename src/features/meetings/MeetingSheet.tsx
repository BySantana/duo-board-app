import { Loader2, MoreHorizontal, Pencil, Plus, SearchX, Trash2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { errorMessage, isMeetingNotFound } from "@/api/errors";
import type { Guid, Meeting } from "@/api/types";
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
import { isTitular, useMe, useMember, useMembers } from "@/features/auth/hooks";
import { useMediaQuery } from "@/lib/hooks";
import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { ActionItemRow } from "./ActionItemRow";
import { DeleteMeetingDialog } from "./DeleteMeetingDialog";
import { EditMeetingDialog } from "./EditMeetingDialog";
import { useAddActionItem, useAddDecision, useDeleteDecision, useMarkRead } from "./mutations";
import { formatHeldAt, ReadReceipt } from "./parts";
import { useMeeting } from "./queries";

/** Tempo visível antes de marcar como lida. */
export const AUTO_READ_MS = 2000;

/** Detalhe da reunião: Sheet lateral no desktop, bottom sheet no mobile. */
export function MeetingSheet({ id, onClose }: { id: Guid; onClose: () => void }) {
  const desktop = useMediaQuery("(min-width: 768px)");
  const { data, isLoading, error } = useMeeting(id);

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
          <div className="space-y-4 p-6" role="status" aria-busy="true">
            <SheetHeader className="sr-only">
              <SheetTitle>Carregando reunião</SheetTitle>
              <SheetDescription>Carregando</SheetDescription>
            </SheetHeader>
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
          </div>
        ) : data ? (
          <MeetingDetail meeting={data} onDeleted={onClose} />
        ) : (
          <>
            <SheetHeader className="sr-only">
              <SheetTitle>Reunião</SheetTitle>
              <SheetDescription>Não foi possível abrir</SheetDescription>
            </SheetHeader>
            <EmptyState
              icon={SearchX}
              className="m-6"
              title={
                isMeetingNotFound(error)
                  ? "Reunião não encontrada. Ela pode ter sido excluída."
                  : errorMessage(error)
              }
              action={<Button onClick={onClose}>Voltar às reuniões</Button>}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Marca como lida depois de ~2 s com a aba visível. Uma vez por abertura. */
function useAutoRead(meeting: Meeting) {
  const me = useMe();
  const markRead = useMarkRead();
  const unread = !meeting.reads.some((r) => r.memberId === me.id);
  const fired = useRef(false);
  const { mutate } = markRead;

  useEffect(() => {
    if (!unread || fired.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      timer = setTimeout(() => {
        fired.current = true;
        mutate(meeting.id);
      }, AUTO_READ_MS);
    };
    arm();
    document.addEventListener("visibilitychange", arm);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", arm);
    };
  }, [unread, meeting.id, mutate]);
}

function MeetingDetail({ meeting, onDeleted }: { meeting: Meeting; onDeleted: () => void }) {
  const me = useMe();
  const author = useMember(meeting.createdById);
  const canEdit = isTitular(me);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useAutoRead(meeting);

  return (
    <div className="flex flex-col">
      <SheetHeader className="gap-2 border-b p-4 pr-12 md:p-6 md:pr-14">
        <div className="flex items-start gap-2">
          <SheetTitle className="flex-1 text-section font-semibold leading-snug">
            {meeting.title}
          </SheetTitle>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="-mt-1 size-9"
                  aria-label="Mais ações"
                >
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <Pencil aria-hidden /> Editar reunião
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setDeleting(true)}
                  className="text-danger focus:text-danger"
                >
                  <Trash2 aria-hidden /> Excluir reunião
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-text-muted">
          <span>{formatHeldAt(meeting.heldAt)}</span>
          <span aria-hidden>·</span>
          <span className="tabular">{formatDuration(meeting.durationMinutes)}</span>
          {author && (
            <>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1.5">
                <MemberAvatar member={author} size="sm" /> {author.displayName.split(" ")[0]}
              </span>
            </>
          )}
        </SheetDescription>
        <ReadReceipt meeting={meeting} />
      </SheetHeader>

      <div className="space-y-6 p-4 md:p-6">
        <section aria-labelledby="meeting-summary">
          <h3 id="meeting-summary" className="sr-only">
            Resumo
          </h3>
          {meeting.summary ? (
            <p className="whitespace-pre-wrap rounded-xl bg-surface-2 p-4 text-[15px] leading-relaxed">
              {meeting.summary}
            </p>
          ) : (
            <p className="text-text-muted">Sem resumo.</p>
          )}
        </section>

        <Decisions meeting={meeting} canEdit={canEdit} />
        <ActionItems meeting={meeting} canEdit={canEdit} />
      </div>

      {canEdit && (
        <>
          <EditMeetingDialog meeting={meeting} open={editing} onOpenChange={setEditing} />
          <DeleteMeetingDialog
            meeting={meeting}
            open={deleting}
            onOpenChange={setDeleting}
            onDeleted={onDeleted}
          />
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------ decisões

function Decisions({ meeting, canEdit }: { meeting: Meeting; canEdit: boolean }) {
  const reduced = useReducedMotion();
  const add = useAddDecision(meeting.id);
  const remove = useDeleteDecision(meeting.id);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    if (value.length > 500) return setError("Até 500 caracteres");
    add.mutate(value, {
      onSuccess: () => {
        setText("");
        setError(null);
      },
      onError: (err) => setError(errorMessage(err)),
    });
  };

  if (!canEdit && meeting.decisions.length === 0) return null;

  return (
    <section aria-labelledby={`${id}-h`} className="space-y-2">
      <h3 id={`${id}-h`} className="font-semibold">
        Decisões
      </h3>
      {meeting.decisions.length === 0 && <p className="text-text-muted">Nenhuma decisão ainda.</p>}
      <ol className="space-y-1">
        <AnimatePresence initial={false}>
          {meeting.decisions.map((d, i) => (
            <motion.li
              key={d.id}
              layout={!reduced}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="group flex items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2/60"
            >
              <span className="tabular mt-px w-5 shrink-0 text-right font-medium text-text-muted">
                {i + 1}.
              </span>
              <span className="min-w-0 flex-1 break-words">{d.text}</span>
              {canEdit && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7 shrink-0 text-text-muted opacity-100 hover:text-danger md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
                  aria-label={`Excluir decisão ${i + 1}`}
                  onClick={() => remove.mutate(d.id)}
                  disabled={remove.isPending}
                >
                  <X aria-hidden />
                </Button>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
      {canEdit && (
        <form onSubmit={submit} className="flex gap-2">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Nova decisão"
            aria-label="Nova decisão"
            aria-invalid={!!error || undefined}
            maxLength={500}
          />
          <Button
            type="submit"
            variant="outline"
            size="icon"
            aria-label="Adicionar decisão"
            disabled={add.isPending || !text.trim()}
          >
            {add.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Plus aria-hidden />
            )}
          </Button>
        </form>
      )}
      {error && <p className="text-meta text-danger">{error}</p>}
    </section>
  );
}

// ------------------------------------------------------------ itens de ação

function ActionItems({ meeting, canEdit }: { meeting: Meeting; canEdit: boolean }) {
  const id = useId();
  const pending = meeting.actionItems.filter((a) => !a.taskId).length;
  if (!canEdit && meeting.actionItems.length === 0) return null;

  return (
    <section aria-labelledby={`${id}-h`} className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={`${id}-h`} className="font-semibold">
          Itens de ação
        </h3>
        {meeting.actionItems.length > 0 && (
          <span className="text-meta text-text-muted">
            {pending === 0
              ? "todos viraram tarefa"
              : `${pending} de ${meeting.actionItems.length} sem tarefa`}
          </span>
        )}
      </div>
      {meeting.actionItems.length === 0 && (
        <p className="text-text-muted">Nenhum item de ação ainda.</p>
      )}
      <ul className="space-y-2">
        {meeting.actionItems.map((item) => (
          <ActionItemRow key={item.id} meeting={meeting} item={item} canEdit={canEdit} />
        ))}
      </ul>
      {canEdit && <NewActionItem meetingId={meeting.id} />}
    </section>
  );
}

const NO_OWNER = "none";

function NewActionItem({ meetingId }: { meetingId: Guid }) {
  const me = useMe();
  const members = useMembers();
  const add = useAddActionItem(meetingId);
  const [text, setText] = useState("");
  const [owner, setOwner] = useState<string>(NO_OWNER);
  const [due, setDue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    if (value.length > 500) return setError("Até 500 caracteres");
    add.mutate(
      { text: value, suggestedOwnerId: owner === NO_OWNER ? null : owner, dueDate: due || null },
      {
        onSuccess: () => {
          setText("");
          setDue("");
          setError(null);
          toast.success("Item adicionado");
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border border-dashed p-2">
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Novo item de ação"
        aria-label="Novo item de ação"
        aria-invalid={!!error || undefined}
        maxLength={500}
      />
      <div className="flex flex-wrap gap-2">
        <Select value={owner} onValueChange={setOwner}>
          <SelectTrigger className="h-9 w-36" aria-label="Dono sugerido">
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
        <Input
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          aria-label="Prazo"
          className="h-9 w-auto"
        />
        <Button
          type="submit"
          size="sm"
          className="h-9 ml-auto"
          disabled={add.isPending || !text.trim()}
        >
          {add.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
          Adicionar
        </Button>
      </div>
      {error && <p className="text-meta text-danger">{error}</p>}
    </form>
  );
}
