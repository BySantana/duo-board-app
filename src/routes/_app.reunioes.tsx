import { createFileRoute, Link, Outlet, useNavigate, useParams } from "@tanstack/react-router";
import { CloudOff, NotebookPen, Plus } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import type { MeetingSummary } from "@/api/types";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isTitular, useMe } from "@/features/auth/hooks";
import { MeetingComposer } from "@/features/meetings/MeetingComposer";
import { formatHeldAt } from "@/features/meetings/parts";
import { useMeetings } from "@/features/meetings/queries";
import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  filtro: z.enum(["todas", "naolidas"]).default("todas").catch("todas"),
  /** Abre o composer (Titular). Também usado pela command palette. */
  nova: z.boolean().optional().catch(undefined),
});

export const Route = createFileRoute("/_app/reunioes")({
  validateSearch: searchSchema,
  component: ReunioesPage,
});

const NEW_DOT_MS = 10_000;

function ReunioesPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const me = useMe();
  const canCreate = isTitular(me);
  const unreadOnly = search.filtro === "naolidas";
  const list = useMeetings(unreadOnly);
  // Contagem de não lidas (com polling): alimenta o chip mesmo na aba "Todas".
  const unread = useMeetings(true);
  const unreadCount = unread.data?.pages[0]?.totalCount ?? 0;
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const fresh = useFreshIds(items);

  const set = useCallback(
    (patch: Partial<z.input<typeof searchSchema>>) =>
      navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true }),
    [navigate],
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          {(
            [
              ["todas", "Todas"],
              ["naolidas", "Não lidas"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={search.filtro === value}
              onClick={() => set({ filtro: value })}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-body transition-colors duration-120",
                search.filtro === value
                  ? "border-accent bg-accent/15 text-accent"
                  : "bg-surface hover:bg-surface-2",
              )}
            >
              {label}
              {value === "naolidas" && unreadCount > 0 && (
                <span className="tabular rounded-full bg-info px-1.5 text-meta text-bg">
                  {unreadCount}
                </span>
              )}
            </button>
          ))}
        </div>
        {canCreate && (
          <Button className="ml-auto max-sm:h-11 max-sm:flex-1" onClick={() => set({ nova: true })}>
            <Plus aria-hidden /> Nova reunião
          </Button>
        )}
      </div>

      {list.isLoading ? (
        <ListSkeleton />
      ) : list.isError ? (
        <EmptyState
          icon={CloudOff}
          title="Não consegui carregar as reuniões."
          action={<Button onClick={() => list.refetch()}>Tentar de novo</Button>}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title={
            unreadOnly
              ? "Tudo lido. Nenhuma reunião esperando por você."
              : canCreate
                ? "Nenhuma reunião registrada. Depois da próxima, anote aqui em 2 minutos."
                : "Nenhuma reunião registrada ainda."
          }
          action={
            unreadOnly ? (
              <Button variant="outline" onClick={() => set({ filtro: "todas" })}>
                Ver todas
              </Button>
            ) : canCreate ? (
              <Button onClick={() => set({ nova: true })}>
                <Plus aria-hidden /> Nova reunião
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <MeetingList items={items} fresh={fresh} />
          {list.hasNextPage && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => list.fetchNextPage()}
              disabled={list.isFetchingNextPage}
            >
              Carregar mais
            </Button>
          )}
        </>
      )}

      {canCreate && (
        <MeetingComposer
          open={!!search.nova}
          onOpenChange={(open) => set({ nova: open || undefined })}
          onCreated={(meeting) =>
            navigate({
              to: "/reunioes/$id",
              params: { id: meeting.id },
              search: (prev) => ({ ...prev, nova: undefined }),
            })
          }
        />
      )}
      <Outlet />
    </div>
  );
}

/** IDs que chegaram depois da primeira carga (polling), com o ponto "novo" por 10 s. */
function useFreshIds(items: MeetingSummary[]): Set<string> {
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const ids = items.map((m) => m.id).join(",");

  useEffect(() => {
    const current = ids ? ids.split(",") : [];
    if (seen.current === null) {
      if (current.length) seen.current = new Set(current);
      return;
    }
    const arrived = current.filter((id) => !seen.current?.has(id));
    for (const id of current) seen.current.add(id);
    if (!arrived.length) return;
    setFresh((prev) => new Set([...prev, ...arrived]));
    const timer = setTimeout(
      () => setFresh((prev) => new Set([...prev].filter((id) => !arrived.includes(id)))),
      NEW_DOT_MS,
    );
    return () => clearTimeout(timer);
  }, [ids]);

  return fresh;
}

function MeetingList({ items, fresh }: { items: MeetingSummary[]; fresh: Set<string> }) {
  const reduced = useReducedMotion();
  const params = useParams({ strict: false });
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-surface">
      <AnimatePresence initial={false}>
        {items.map((m) => {
          const active = params.id === m.id;
          return (
            <motion.li
              key={m.id}
              layout={!reduced}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <Link
                to="/reunioes/$id"
                params={{ id: m.id }}
                search={(prev) => prev}
                className={cn(
                  "flex min-h-14 items-center gap-3 px-4 py-3 transition-colors duration-120 hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none",
                  active && "bg-surface-2",
                )}
              >
                <span
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    m.readByMe ? "bg-transparent" : "bg-info",
                  )}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate", !m.readByMe && "font-semibold")}>
                    {!m.readByMe && <span className="sr-only">Não lida: </span>}
                    {m.title}
                  </p>
                  <p className="text-meta text-text-muted">
                    {formatHeldAt(m.heldAt)} ·{" "}
                    <span className="tabular">{formatDuration(m.durationMinutes)}</span>
                  </p>
                </div>
                {fresh.has(m.id) && (
                  <span className="shrink-0 rounded-full bg-accent/15 px-2 text-meta text-accent">
                    novo
                  </span>
                )}
              </Link>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-px overflow-hidden rounded-xl border" aria-busy="true" role="status">
      <span className="sr-only">Carregando reuniões</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3 bg-surface px-4 py-3">
          <Skeleton className="size-2 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-32" />
          </div>
        </div>
      ))}
    </div>
  );
}
