import { Check, ChevronRight, ListTodo, Loader2, Lock, Plus, Trash2 } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { hasCode } from "@/api/errors";
import type { DateOnly, PersonalItem } from "@/api/types";
import { DateChip } from "@/components/common/DateChip";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  useCreatePersonal,
  useDeletePersonal,
  usePendingPersonalDeletes,
  usePersonalItems,
  useUpdatePersonal,
} from "./queries";

const TITLE_MAX = 120;
/** Tempo para o risco aparecer antes de o item descer para "Concluídos". */
const STRIKE_MS = 650;

const validateTitle = (value: string) =>
  !value ? "Escreva um título" : value.length > TITLE_MAX ? "Até 120 caracteres" : null;

export function PrivateBadge() {
  return (
    <p className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-meta text-text-muted">
      <Lock className="size-3.5" aria-hidden />
      Só você vê esta lista.
    </p>
  );
}

export function PersonalList() {
  const { data: items, isLoading, isError, refetch } = usePersonalItems();
  const hidden = usePendingPersonalDeletes();
  const reduced = useReducedMotion();
  // Itens que acabaram de ser concluídos: ficam um instante na lista para o risco animar.
  const [striking, setStriking] = useState<ReadonlySet<string>>(new Set());
  const [showDone, setShowDone] = useState(false);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const map = timers.current;
    return () => {
      for (const t of map.values()) clearTimeout(t);
    };
  }, []);

  const onCompleted = (id: string) => {
    if (reduced) return;
    setStriking((s) => new Set(s).add(id));
    clearTimeout(timers.current.get(id));
    timers.current.set(
      id,
      setTimeout(() => {
        setStriking((s) => {
          const next = new Set(s);
          next.delete(id);
          return next;
        });
      }, STRIKE_MS),
    );
  };

  const visible = (items ?? []).filter((i) => !hidden.has(i.id));
  const pending = visible.filter((i) => !i.done || striking.has(i.id));
  const done = visible.filter((i) => i.done && !striking.has(i.id));

  return (
    <div className="space-y-4">
      <AddItem />

      {isLoading ? (
        <div className="space-y-2" role="status" aria-busy="true">
          <span className="sr-only">Carregando itens</span>
          <Skeleton className="h-12 rounded-xl" />
          <Skeleton className="h-12 rounded-xl" />
        </div>
      ) : isError ? (
        <EmptyState
          icon={ListTodo}
          title="Não consegui carregar sua lista."
          action={<Button onClick={() => refetch()}>Tentar de novo</Button>}
        />
      ) : (
        <>
          {pending.length === 0 ? (
            <p className="rounded-xl border border-dashed px-4 py-6 text-center text-text-muted">
              {done.length > 0
                ? "Tudo feito por aqui."
                : "Nada pendente. Anote aqui lembretes rápidos, com títulos genéricos."}
            </p>
          ) : (
            <ul className="divide-y overflow-hidden rounded-xl border bg-surface">
              <AnimatePresence initial={false}>
                {pending.map((item) => (
                  <Row key={item.id} item={item} onCompleted={onCompleted} />
                ))}
              </AnimatePresence>
            </ul>
          )}

          {done.length > 0 && (
            <section className="space-y-2">
              <button
                type="button"
                aria-expanded={showDone}
                aria-controls="personal-done"
                onClick={() => setShowDone((v) => !v)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-text-muted hover:text-text"
              >
                <ChevronRight
                  className={cn(
                    "size-4 transition-transform duration-[120ms]",
                    showDone && "rotate-90",
                  )}
                  aria-hidden
                />
                Concluídos ({done.length})
              </button>
              {showDone && (
                <ul
                  id="personal-done"
                  className="divide-y overflow-hidden rounded-xl border bg-surface"
                >
                  <AnimatePresence initial={false}>
                    {done.map((item) => (
                      <Row key={item.id} item={item} onCompleted={onCompleted} />
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------ adicionar

function AddItem() {
  const id = useId();
  const create = useCreatePersonal();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    const problem = validateTitle(value);
    if (problem) return setError(problem);
    try {
      await create.mutateAsync({ title: value, dueDate: dueDate || null });
      setTitle("");
      setDueDate("");
      setError(null);
      inputRef.current?.focus();
    } catch (err) {
      setError(
        hasCode(err, "personal.invalid_title")
          ? "O título precisa ter de 1 a 120 caracteres."
          : "Não consegui salvar. Tente de novo.",
      );
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-1.5">
      <div className="flex flex-wrap gap-2">
        <label htmlFor={`${id}-title`} className="sr-only">
          Novo item
        </label>
        <Input
          ref={inputRef}
          id={`${id}-title`}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          maxLength={TITLE_MAX}
          placeholder="Adicionar item (Enter salva)"
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          autoComplete="off"
          className="h-11 w-full min-w-0 text-base sm:w-auto sm:flex-1 md:text-body"
        />
        <label htmlFor={`${id}-due`} className="sr-only">
          Prazo (opcional)
        </label>
        <Input
          id={`${id}-due`}
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="h-11 w-auto min-w-0 flex-1 text-base sm:w-40 sm:flex-none md:text-body"
        />
        <Button type="submit" className="h-11" disabled={create.isPending} aria-label="Adicionar">
          {create.isPending ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <Plus aria-hidden />
          )}
          <span className="hidden sm:inline">Adicionar</span>
        </Button>
      </div>
      {error && (
        <p id={`${id}-error`} className="text-danger text-meta">
          {error}
        </p>
      )}
    </form>
  );
}

// ------------------------------------------------------------ linha

function Row({ item, onCompleted }: { item: PersonalItem; onCompleted: (id: string) => void }) {
  const reduced = useReducedMotion();
  const update = useUpdatePersonal();
  const remove = useDeletePersonal();
  const [editing, setEditing] = useState(false);

  const toggle = () => {
    if (!item.done) onCompleted(item.id);
    update.mutate({ id: item.id, title: item.title, dueDate: item.dueDate, done: !item.done });
  };

  return (
    <motion.li
      layout={!reduced}
      initial={reduced ? false : { opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
      className="overflow-hidden"
    >
      {editing ? (
        <EditRow item={item} onClose={() => setEditing(false)} />
      ) : (
        <div className="flex min-h-12 items-center gap-1 pr-1">
          <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
            <input
              type="checkbox"
              checked={item.done}
              onChange={toggle}
              aria-label={item.done ? `Desmarcar: ${item.title}` : `Concluir: ${item.title}`}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className={cn(
                "grid size-5 place-items-center rounded-md border-2 transition-colors duration-[120ms] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent",
                item.done
                  ? "border-accent bg-accent text-accent-fg"
                  : "border-text-muted hover:border-accent hover:bg-accent/15",
              )}
            >
              {item.done && <Check className="size-3.5" strokeWidth={3} />}
            </span>
          </label>
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label={`Editar: ${item.title}`}
            className="flex min-w-0 flex-1 py-2 text-left"
          >
            <span className={cn("relative max-w-full truncate", item.done && "text-text-muted")}>
              {item.title}
              {item.done && (
                <motion.span
                  aria-hidden
                  className="absolute inset-x-0 top-1/2 h-px origin-left bg-text-muted"
                  initial={reduced ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
                />
              )}
            </span>
          </button>
          {item.dueDate && <DateChip date={item.dueDate} done={item.done} />}
          <Button
            variant="ghost"
            size="icon"
            className="size-11 shrink-0 text-text-muted hover:text-danger"
            aria-label={`Excluir: ${item.title}`}
            onClick={() => remove(item)}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      )}
    </motion.li>
  );
}

function EditRow({ item, onClose }: { item: PersonalItem; onClose: () => void }) {
  const id = useId();
  const update = useUpdatePersonal();
  const [title, setTitle] = useState(item.title);
  const [dueDate, setDueDate] = useState<DateOnly | "">(item.dueDate ?? "");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    const problem = validateTitle(value);
    if (problem) return setError(problem);
    if (value !== item.title || (dueDate || null) !== item.dueDate)
      update.mutate({ id: item.id, done: item.done, title: value, dueDate: dueDate || null });
    onClose();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  return (
    <form onSubmit={submit} onKeyDown={onKeyDown} noValidate className="space-y-1.5 p-2">
      <div className="flex flex-wrap gap-2">
        <label htmlFor={`${id}-title`} className="sr-only">
          Título
        </label>
        <Input
          id={`${id}-title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={TITLE_MAX}
          aria-invalid={!!error || undefined}
          autoFocus
          className="h-10 w-full min-w-0 text-base sm:w-auto sm:flex-1 md:text-body"
        />
        <label htmlFor={`${id}-due`} className="sr-only">
          Prazo
        </label>
        <Input
          id={`${id}-due`}
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="h-10 w-auto min-w-0 flex-1 text-base sm:w-40 sm:flex-none md:text-body"
        />
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">Salvar</Button>
        </div>
      </div>
      {error && <p className="text-danger text-meta">{error}</p>}
    </form>
  );
}
