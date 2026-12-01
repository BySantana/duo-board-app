import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, OctagonAlert, PenLine } from "lucide-react";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { errorMessage } from "@/api/errors";
import type { Checkin, DateOnly } from "@/api/types";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMe, useMembers, useOtherMember } from "@/features/auth/hooks";
import { formatInstant, today } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useCheckins, useSaveCheckin } from "./queries";

const schema = z.object({
  done: z.string().trim().min(1, "Conte o que fez").max(1000, "Até 1000 caracteres"),
  next: z.string().trim().min(1, "Conte o que vem a seguir").max(1000, "Até 1000 caracteres"),
  blockers: z.string().trim().max(1000, "Até 1000 caracteres"),
});
type FormValues = z.infer<typeof schema>;

/** Home: formulário compacto se você não fez o check-in de hoje; os dois check-ins se fez. */
export function CheckinCard() {
  const me = useMe();
  const date = today();
  const { data: checkins, isLoading } = useCheckins(date, true);
  const [editing, setEditing] = useState(false);
  const mine = checkins?.find((c) => c.memberId === me.id);

  if (isLoading) return <Skeleton className="h-40 w-full rounded-xl" />;

  if (!mine || editing) {
    return <CheckinForm date={date} current={mine} onDone={() => setEditing(false)} wide />;
  }

  const other = checkins?.find((c) => c.memberId !== me.id);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 [&>*]:min-w-0">
      <CheckinView checkin={mine} onEdit={() => setEditing(true)} />
      {other ? <CheckinView checkin={other} /> : <PartnerMissing isToday />}
    </div>
  );
}

/**
 * Equipe: os dois check-ins de um dia lado a lado (empilhados no mobile).
 * O seu vira formulário quando você ainda não fez ou está editando.
 */
export function CheckinDay({ date }: { date: DateOnly }) {
  const me = useMe();
  const isToday = date === today();
  const { data: checkins, isLoading, isError, refetch } = useCheckins(date, isToday);
  const [editing, setEditing] = useState<DateOnly | null>(null);
  const mine = checkins?.find((c) => c.memberId === me.id);
  const other = checkins?.find((c) => c.memberId !== me.id);
  const isEditing = editing === date;

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    );
  }
  if (isError) {
    return (
      <p className="rounded-xl border border-dashed px-4 py-6 text-center text-text-muted">
        Não consegui carregar os check-ins.{" "}
        <button type="button" className="underline" onClick={() => refetch()}>
          Tentar de novo
        </button>
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 [&>*]:min-w-0">
      {mine && !isEditing ? (
        <CheckinView checkin={mine} onEdit={() => setEditing(date)} />
      ) : !mine && !isToday && !isEditing ? (
        <div className="flex flex-col items-start gap-3 self-start rounded-xl border border-dashed p-4 text-text-muted">
          <p className="flex items-center gap-2">
            <MemberAvatar member={me} size="sm" />
            Você não fez check-in neste dia.
          </p>
          <Button variant="outline" size="sm" onClick={() => setEditing(date)}>
            <PenLine aria-hidden />
            Preencher agora
          </Button>
        </div>
      ) : (
        <CheckinForm
          key={date}
          date={date}
          current={mine}
          onDone={() => setEditing(null)}
          canCancel={!!mine || !isToday}
        />
      )}
      {other ? <CheckinView checkin={other} /> : <PartnerMissing isToday={isToday} />}
    </div>
  );
}

function PartnerMissing({ isToday }: { isToday: boolean }) {
  const other = useOtherMember();
  const name = other?.displayName.split(" ")[0] ?? "A outra pessoa";
  return (
    <div className="flex items-center gap-3 self-start rounded-xl border border-dashed p-4 text-text-muted">
      <MemberAvatar member={other} size="sm" />
      {isToday
        ? `${name} ainda não fez o check-in de hoje.`
        : `${name} não fez check-in neste dia.`}
    </div>
  );
}

function CheckinView({ checkin, onEdit }: { checkin: Checkin; onEdit?: () => void }) {
  const members = useMembers();
  const member = members.find((m) => m.id === checkin.memberId);
  return (
    <article className="space-y-2 rounded-xl border bg-surface p-4">
      <header className="flex items-center gap-2">
        <MemberAvatar member={member} size="sm" />
        <span className="min-w-0 flex-1 truncate font-medium">
          {onEdit ? "Você" : member?.displayName}
        </span>
        <span className="text-meta text-text-muted">
          {formatInstant(checkin.updatedAt, "HH:mm")}
        </span>
        {onEdit && (
          <Button variant="ghost" size="sm" onClick={onEdit}>
            Editar
          </Button>
        )}
      </header>
      <dl className="space-y-1.5">
        <div>
          <dt className="text-meta text-text-muted">Fiz</dt>
          <dd className="whitespace-pre-line break-words">{checkin.done}</dd>
        </div>
        <div>
          <dt className="text-meta text-text-muted">A seguir</dt>
          <dd className="whitespace-pre-line break-words">{checkin.next}</dd>
        </div>
        {checkin.blockers && (
          <div className="rounded-lg bg-danger/10 p-2 text-danger">
            <dt className="flex items-center gap-1 text-meta font-medium">
              <OctagonAlert className="size-3.5" aria-hidden /> Bloqueios
            </dt>
            <dd className="whitespace-pre-line break-words">{checkin.blockers}</dd>
          </div>
        )}
      </dl>
    </article>
  );
}

function CheckinForm({
  date,
  current,
  onDone,
  canCancel = !!current,
  wide = false,
}: {
  date: DateOnly;
  current?: Checkin;
  onDone: () => void;
  canCancel?: boolean;
  /** Home: os três campos lado a lado no desktop. */
  wide?: boolean;
}) {
  const uid = useId();
  const save = useSaveCheckin(date);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      done: current?.done ?? "",
      next: current?.next ?? "",
      blockers: current?.blockers ?? "",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync({
        done: values.done,
        next: values.next,
        blockers: values.blockers || null,
      });
      toast.success("Check-in salvo");
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  });

  const fields = [
    { name: "done", label: "O que fiz", placeholder: "Revisei o PR, ajustei o filtro" },
    { name: "next", label: "O que vem a seguir", placeholder: "Escrever os testes" },
    { name: "blockers", label: "Bloqueios (opcional)", placeholder: "Nada travando" },
  ] as const;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3 rounded-xl border bg-surface p-4">
      <div className={cn("grid gap-3", wide && "md:grid-cols-3")}>
        {fields.map((f) => (
          <div key={f.name} className="space-y-1.5">
            <Label htmlFor={`${uid}-${f.name}`}>{f.label}</Label>
            <Textarea
              id={`${uid}-${f.name}`}
              rows={2}
              maxLength={1000}
              placeholder={f.placeholder}
              aria-invalid={!!errors[f.name]}
              className="min-h-16 text-base"
              {...register(f.name)}
            />
            {errors[f.name] && <p className="text-danger text-meta">{errors[f.name]?.message}</p>}
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        {canCancel && (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
          Salvar check-in
        </Button>
      </div>
    </form>
  );
}
