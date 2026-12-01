import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronDown, CircleDashed, ListChecks, Loader2, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { ActionItem, Guid, Meeting } from "@/api/types";
import { DateChip } from "@/components/common/DateChip";
import { MemberAvatar, roleColor } from "@/components/common/MemberAvatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMe, useMembers } from "@/features/auth/hooks";
import { useTaskIndex } from "@/features/tasks/queries";
import { cn } from "@/lib/utils";
import { useConvertActionItem, useDeleteActionItem } from "./mutations";

/**
 * Item de ação. Pendente: linha simples com "Virar tarefa" (um toque quando há dono sugerido).
 * Convertido: vira um "card" com a faixa do dono e o link para a tarefa (animação de layout).
 */
export function ActionItemRow({
  meeting,
  item,
  canEdit,
}: {
  meeting: Meeting;
  item: ActionItem;
  canEdit: boolean;
}) {
  const reduced = useReducedMotion();
  const me = useMe();
  const members = useMembers();
  const task = useTaskIndex().get(item.taskId ?? "");
  // Convertido: o dono é o da tarefa (pode ter sido escolhido na hora); senão, o sugerido.
  const ownerId = task?.ownerId ?? item.suggestedOwnerId;
  const owner = members.find((m) => m.id === ownerId);
  const convert = useConvertActionItem(meeting.id);
  const remove = useDeleteActionItem(meeting.id);
  const [justConverted, setJustConverted] = useState(false);
  const converted = !!item.taskId;

  const run = (ownerId: Guid | null) =>
    convert.mutate({ itemId: item.id, ownerId }, { onSuccess: () => setJustConverted(true) });

  // Ordem do menu: eu primeiro.
  const owners = [
    ...members.filter((m) => m.id === me.id),
    ...members.filter((m) => m.id !== me.id),
  ];

  return (
    <motion.li
      layout={!reduced}
      transition={{
        layout: { type: "spring", stiffness: 400, damping: 30 },
        scale: { duration: 0.45, ease: [0.2, 0, 0, 1] },
      }}
      initial={false}
      animate={justConverted && !reduced ? { scale: [1, 0.97, 1.01, 1] } : { scale: 1 }}
      className={cn(
        "relative flex flex-col gap-2 overflow-hidden rounded-lg p-3 transition-colors duration-200 sm:flex-row sm:items-center",
        converted ? "border bg-surface shadow-sm" : "bg-surface-2/60",
      )}
    >
      {converted && (
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-0 left-0 w-[3px]",
            owner ? roleColor[owner.role].solid : "bg-accent",
          )}
        />
      )}
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {converted ? (
          <ListChecks className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
        ) : (
          <CircleDashed className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <p className="break-words">{item.text}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-meta text-text-muted">
            {owner ? (
              <span className="inline-flex items-center gap-1.5">
                <MemberAvatar member={owner} size="sm" />
                {owner.displayName.split(" ")[0]}
              </span>
            ) : (
              <span>Sem dono sugerido</span>
            )}
            {item.dueDate && <DateChip date={item.dueDate} />}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 pl-6 sm:pl-0">
        {item.taskId ? (
          <Button asChild size="sm" variant="ghost" className="text-accent">
            <Link to="/tarefas/$id" params={{ id: item.taskId }} search={{}}>
              Ver tarefa <ArrowUpRight aria-hidden />
            </Link>
          </Button>
        ) : canEdit ? (
          <>
            {item.suggestedOwnerId ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => run(null)}
                disabled={convert.isPending}
              >
                {convert.isPending && <Loader2 className="animate-spin" aria-hidden />}
                Virar tarefa
              </Button>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" disabled={convert.isPending}>
                    {convert.isPending && <Loader2 className="animate-spin" aria-hidden />}
                    Virar tarefa <ChevronDown aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Dono da tarefa</DropdownMenuLabel>
                  {owners.map((m) => (
                    <DropdownMenuItem key={m.id} onSelect={() => run(m.id)}>
                      <MemberAvatar member={m} size="sm" />
                      {m.id === me.id ? "Eu" : m.displayName.split(" ")[0]}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button
              size="icon"
              variant="ghost"
              className="size-8 text-text-muted hover:text-danger"
              aria-label={`Excluir item: ${item.text}`}
              onClick={() => remove.mutate(item.id)}
              disabled={remove.isPending}
            >
              <X aria-hidden />
            </Button>
          </>
        ) : (
          <span className="text-meta text-text-muted">Ainda não virou tarefa</span>
        )}
      </div>
    </motion.li>
  );
}
