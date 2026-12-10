import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { NetworkBanner } from "@/components/common/NetworkBanner";
import { ProfileDialog } from "@/features/auth/ProfileDialog";
import { useSession } from "@/features/auth/session";
import { BottomNav } from "@/features/shell/BottomNav";
import { CommandPalette } from "@/features/shell/CommandPalette";
import { ShortcutsHelp } from "@/features/shell/ShortcutsHelp";
import { Sidebar } from "@/features/shell/Sidebar";
import { TopBar } from "@/features/shell/TopBar";
import { useGlobalShortcuts } from "@/features/shell/useGlobalShortcuts";
import { useNewMeetingNotifier } from "@/features/shell/useNewMeetingNotifier";
import { QuickLogProvider } from "@/features/time/QuickLogDialog";
import { TimerBar } from "@/features/time/TimerBar";
import { TimerDialogs } from "@/features/time/timerActions";

export const Route = createFileRoute("/_app")({
  beforeLoad: () => {
    if (useSession.getState().status !== "authenticated") throw redirect({ to: "/login" });
  },
  component: AppLayout,
});

function AppLayout() {
  useNewMeetingNotifier();
  const onHoras = useRouterState({ select: (s) => s.location.pathname === "/horas" });

  return (
    <QuickLogProvider>
      <div className="flex min-h-dvh">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <NetworkBanner />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-36 md:px-6 md:pt-6 md:pb-10">
            <Outlet />
          </main>
        </div>
        {!onHoras && (
          <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+72px)] z-40 md:hidden">
            <TimerBar variant="pill" />
          </div>
        )}
        <BottomNav />
      </div>
      <GlobalUi />
    </QuickLogProvider>
  );
}

/** Palette, ajuda de atalhos, diálogos do timer e atalhos globais (precisam do QuickLog). */
function GlobalUi() {
  useGlobalShortcuts();
  return (
    <>
      <CommandPalette />
      <ShortcutsHelp />
      <TimerDialogs />
      <ProfileDialog />
    </>
  );
}
