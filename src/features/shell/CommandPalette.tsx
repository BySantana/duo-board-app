import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  CalendarCheck,
  ClipboardPen,
  Gauge,
  Loader2,
  MoonStar,
  NotebookPen,
  Play,
  Plus,
  Search,
  Square,
  Timer,
  UserRound,
} from "lucide-react";
import { type ReactNode, useDeferredValue, useEffect, useState } from "react";
import { create } from "zustand";
import { listTasks } from "@/api/endpoints/tasks";
import { keys } from "@/api/keys";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isTitular, useMe, useMembers } from "@/features/auth/hooks";
import { useProfileDialog } from "@/features/auth/ProfileDialog";
import { STATUS_LABEL } from "@/features/tasks/transitions";
import { useQuickLog } from "@/features/time/QuickLogDialog";
import { useTimerActions } from "@/features/time/timerActions";
import { useTheme } from "@/lib/theme";
import { monthOf, today } from "@/lib/time";
import { NAV_ITEMS } from "./nav";

/** Abertura da palette e da ajuda de atalhos (usadas pelo botão do topo e pelos atalhos). */
export const usePalette = create<{
  open: boolean;
  help: boolean;
  setOpen: (open: boolean) => void;
  setHelp: (help: boolean) => void;
}>((set) => ({
  open: false,
  help: false,
  setOpen: (open) => set({ open }),
  setHelp: (help) => set({ help }),
}));

const SEARCH_DEBOUNCE_MS = 200;

/** Sem acento e minúsculo, para "reuniao" achar "Reunião". */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

interface Action {
  id: string;
  label: string;
  keywords?: string;
  icon: ReactNode;
  shortcut?: string;
  run: () => void;
}

export function CommandPalette() {
  const { open, setOpen } = usePalette();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="top-[12%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
        showCloseButton={false}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Buscar e agir</DialogTitle>
          <DialogDescription>Busque tarefas, vá para uma tela ou rode uma ação.</DialogDescription>
        </DialogHeader>
        {open && <PaletteBody onClose={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function PaletteBody({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const me = useMe();
  const members = useMembers();
  const quickLog = useQuickLog();
  const timer = useTimerActions();
  const toggleTheme = useTheme((s) => s.toggle);
  const openProfile = useProfileDialog((s) => s.setOpen);
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim(), SEARCH_DEBOUNCE_MS);
  const deferredQuery = useDeferredValue(query);

  const tasks = useQuery({
    queryKey: keys.tasks({ q, pageSize: 8 }),
    queryFn: ({ signal }) => listTasks({ q, pageSize: 8 }, signal),
    enabled: q.length >= 2,
    staleTime: 10_000,
  });

  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };

  const { year, month } = monthOf(today());
  const actions: Action[] = [
    {
      id: "log",
      label: "Lançar horas",
      keywords: "quicklog lancamento tempo",
      icon: <ClipboardPen />,
      shortcut: "L",
      run: () => quickLog.open(),
    },
    {
      id: "timer",
      label: timer.timer ? "Parar timer" : "Iniciar timer",
      keywords: "cronometro relogio",
      icon: timer.timer ? <Square /> : <Play />,
      shortcut: "T",
      run: () => void timer.toggle(),
    },
    {
      id: "task",
      label: "Nova tarefa",
      keywords: "criar",
      icon: <Plus />,
      shortcut: "N",
      run: () => navigate({ to: "/tarefas", search: (prev) => ({ ...prev, nova: true }) }),
    },
    ...(isTitular(me)
      ? [
          {
            id: "meeting",
            label: "Nova reunião",
            keywords: "registrar ata",
            icon: <NotebookPen />,
            run: () => navigate({ to: "/reunioes", search: { nova: true } }),
          },
        ]
      : []),
    {
      id: "capacity",
      label: "Sinalizar capacidade",
      keywords: "semana disponibilidade tranquilo apertado",
      icon: <Gauge />,
      run: () => navigate({ to: "/equipe", search: { sinalizar: true } }),
    },
    {
      id: "checkin",
      label: "Fazer check-in",
      keywords: "diario fiz",
      icon: <CalendarCheck />,
      run: () => navigate({ to: "/equipe", search: {}, hash: "checkins" }),
    },
    {
      id: "profile",
      label: "Editar perfil",
      keywords: "nome foto avatar conta",
      icon: <UserRound />,
      run: () => openProfile(true),
    },
    {
      id: "theme",
      label: "Trocar tema",
      keywords: "claro escuro dark light",
      icon: <MoonStar />,
      run: toggleTheme,
    },
  ];

  const pages: Action[] = [
    ...NAV_ITEMS.map((item, i) => ({
      id: `go-${item.to}`,
      label: item.title,
      keywords: `ir ${item.label}`,
      icon: <item.icon />,
      shortcut: `G ${"STHREP"[i] ?? ""}`,
      run: () => navigate({ to: item.to }),
    })),
    {
      id: "go-closing",
      label: "Fechamento do mês",
      keywords: "ir relatorio csv periodo",
      icon: <Timer />,
      run: () => navigate({ to: "/horas/fechamento", search: { ano: year, mes: month } }),
    },
  ];

  const needle = fold(deferredQuery.trim());
  const match = (a: Action) => !needle || fold(`${a.label} ${a.keywords ?? ""}`).includes(needle);
  const shownActions = actions.filter(match);
  const shownPages = pages.filter(match);
  const searching = q.length >= 2;
  const results = searching ? (tasks.data?.items ?? []) : [];
  // Os itens mudam de forma assíncrona (busca no servidor): mantém o primeiro selecionado
  // para o Enter sempre ter alvo.
  const firstValue = results[0]
    ? `task-${results[0].id}`
    : (shownActions[0]?.id ?? shownPages[0]?.id ?? "");
  const [selected, setSelected] = useState(firstValue);
  const [lastFirst, setLastFirst] = useState(firstValue);
  if (firstValue !== lastFirst) {
    setLastFirst(firstValue);
    setSelected(firstValue);
  }

  const nothing = shownActions.length === 0 && shownPages.length === 0 && results.length === 0;

  return (
    <Command
      shouldFilter={false}
      loop
      value={selected}
      onValueChange={setSelected}
      className="bg-surface"
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Buscar tarefas ou ações…"
        aria-label="Buscar tarefas ou ações"
        className="text-base md:text-body"
      />
      <CommandList className="max-h-[min(60vh,420px)]">
        {searching && (tasks.isFetching || results.length > 0) && (
          <CommandGroup heading="Tarefas">
            {tasks.isFetching && results.length === 0 ? (
              <div className="flex items-center gap-2 px-2 py-3 text-meta text-text-muted">
                <Loader2 className="size-4 animate-spin" aria-hidden /> Buscando…
              </div>
            ) : (
              results.map((task) => {
                const owner = members.find((m) => m.id === task.ownerId);
                return (
                  <CommandItem
                    key={task.id}
                    value={`task-${task.id}`}
                    onSelect={run(() => navigate({ to: "/tarefas/$id", params: { id: task.id } }))}
                  >
                    <MemberAvatar member={owner} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{task.title}</span>
                    <span className="shrink-0 text-meta text-text-muted">
                      {STATUS_LABEL[task.status]}
                    </span>
                  </CommandItem>
                );
              })
            )}
          </CommandGroup>
        )}
        {nothing && !tasks.isFetching && (
          <CommandEmpty className="py-6 text-center text-text-muted">
            <Search className="mx-auto mb-2 size-5" aria-hidden />
            Nada encontrado.
          </CommandEmpty>
        )}
        {shownActions.length > 0 && (
          <CommandGroup heading="Ações">
            {shownActions.map((a) => (
              <PaletteItem key={a.id} action={a} onSelect={run(a.run)} />
            ))}
          </CommandGroup>
        )}
        {shownPages.length > 0 && (
          <CommandGroup heading="Ir para">
            {shownPages.map((a) => (
              <PaletteItem key={a.id} action={a} onSelect={run(a.run)} />
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );
}

function PaletteItem({ action, onSelect }: { action: Action; onSelect: () => void }) {
  return (
    <CommandItem value={action.id} onSelect={onSelect}>
      <span className="text-text-muted [&>svg]:size-4" aria-hidden>
        {action.icon}
      </span>
      <span className="flex-1">{action.label}</span>
      {action.shortcut && (
        <CommandShortcut className="hidden md:inline">{action.shortcut}</CommandShortcut>
      )}
    </CommandItem>
  );
}
