import { Link } from "@tanstack/react-router";
import { LogOut, Menu, Plus, UserRound } from "lucide-react";
import { useState } from "react";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useMe } from "@/features/auth/hooks";
import { useProfileDialog } from "@/features/auth/ProfileDialog";
import { useQuickLog } from "@/features/time/QuickLogDialog";
import { type ThemePreference, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav";
import { useLogout } from "./UserMenu";
import { useNavSignals } from "./useNavSignals";

const PRIMARY = NAV_ITEMS.filter((i) => ["/", "/tarefas", "/horas"].includes(i.to));
const MORE = NAV_ITEMS.filter((i) => ["/reunioes", "/equipe", "/pessoal"].includes(i.to));

const itemClass =
  "relative flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] text-text-muted data-[status=active]:text-text";

/** Bottom nav mobile: Semana, Tarefas, [+], Horas, Mais. */
export function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false);
  const quickLog = useQuickLog();
  const { unreadMeetings, tasksAlert } = useNavSignals();
  const [semana, tarefas, horas] = PRIMARY;

  return (
    <>
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {[semana, tarefas].map(
          (item) =>
            item && (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.to === "/" }}
                className={itemClass}
              >
                <item.icon className="size-5" aria-hidden />
                {item.label}
                {item.to === "/tarefas" && tasksAlert && (
                  <span
                    className="absolute top-2 right-[calc(50%-14px)] size-2 rounded-full bg-danger"
                    role="img"
                    aria-label="Tarefas vencidas"
                  />
                )}
              </Link>
            ),
        )}

        <div className="flex flex-1 items-start justify-center">
          <button
            type="button"
            aria-label="Lançar horas"
            onClick={() => quickLog.open()}
            className="-mt-5 flex size-14 items-center justify-center rounded-full bg-accent text-accent-fg shadow-lg transition-transform duration-[120ms] active:scale-95"
          >
            <Plus className="size-6" aria-hidden />
          </button>
        </div>

        {horas && (
          <Link to={horas.to} className={itemClass}>
            <horas.icon className="size-5" aria-hidden />
            {horas.label}
          </Link>
        )}

        <button type="button" className={itemClass} onClick={() => setMoreOpen(true)}>
          <Menu className="size-5" aria-hidden />
          Mais
          {unreadMeetings > 0 && (
            <span className="tabular absolute top-1.5 right-[calc(50%-18px)] flex h-4 min-w-4 items-center justify-center rounded-full bg-info px-1 text-[10px] text-bg">
              {unreadMeetings}
              <span className="sr-only"> reuniões não lidas</span>
            </span>
          )}
        </button>
      </nav>

      <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} unreadMeetings={unreadMeetings} />
    </>
  );
}

function MoreSheet({
  open,
  onOpenChange,
  unreadMeetings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unreadMeetings: number;
}) {
  const me = useMe();
  const handleLogout = useLogout();
  const openProfile = useProfileDialog((s) => s.setOpen);
  const { preference, setPreference } = useTheme();
  const themes: { value: ThemePreference; label: string }[] = [
    { value: "dark", label: "Escuro" },
    { value: "light", label: "Claro" },
    { value: "system", label: "Sistema" },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="rounded-t-2xl pb-[calc(env(safe-area-inset-bottom)+16px)]"
      >
        <SheetHeader className="flex-row items-center gap-3">
          <MemberAvatar member={me} />
          <SheetTitle>{me.displayName}</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-1 px-4">
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              openProfile(true);
            }}
            className="flex min-h-12 items-center gap-3 rounded-lg px-3 text-left hover:bg-surface-2"
          >
            <UserRound className="size-5 text-text-muted" aria-hidden />
            <span className="flex-1 font-medium">Editar perfil</span>
          </button>
          {MORE.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => onOpenChange(false)}
              className="flex min-h-12 items-center gap-3 rounded-lg px-3 hover:bg-surface-2 data-[status=active]:bg-surface-2"
            >
              <item.icon className="size-5 text-text-muted" aria-hidden />
              <span className="flex-1 font-medium">{item.label}</span>
              {item.to === "/reunioes" && unreadMeetings > 0 && (
                <span className="tabular rounded-full bg-info px-2 text-bg text-meta">
                  {unreadMeetings}
                </span>
              )}
            </Link>
          ))}

          <fieldset className="mt-3 flex gap-1 rounded-lg bg-surface-2 p-1">
            <legend className="sr-only">Tema</legend>
            {themes.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={preference === t.value}
                onClick={() => setPreference(t.value)}
                className={cn(
                  "min-h-10 flex-1 rounded-md font-medium text-text-muted",
                  preference === t.value && "bg-surface text-text",
                )}
              >
                {t.label}
              </button>
            ))}
          </fieldset>

          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              handleLogout();
            }}
            className="mt-2 flex min-h-12 items-center gap-3 rounded-lg px-3 text-danger hover:bg-surface-2"
          >
            <LogOut className="size-5" aria-hidden />
            Sair
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
