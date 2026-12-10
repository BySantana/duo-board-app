import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { LogOut, Monitor, Moon, Sun, UserRound } from "lucide-react";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMe } from "@/features/auth/hooks";
import { useProfileDialog } from "@/features/auth/ProfileDialog";
import { logout } from "@/features/auth/session";
import { type ThemePreference, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function useLogout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return () => {
    logout(queryClient);
    navigate({ to: "/login" });
  };
}

export function ThemeRadio() {
  const { preference, setPreference } = useTheme();
  return (
    <DropdownMenuRadioGroup
      value={preference}
      onValueChange={(v) => setPreference(v as ThemePreference)}
    >
      <DropdownMenuRadioItem value="dark">
        <Moon aria-hidden /> Escuro
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="light">
        <Sun aria-hidden /> Claro
      </DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="system">
        <Monitor aria-hidden /> Sistema
      </DropdownMenuRadioItem>
    </DropdownMenuRadioGroup>
  );
}

export function UserMenu({ collapsed }: { collapsed: boolean }) {
  const me = useMe();
  const handleLogout = useLogout();
  const openProfile = useProfileDialog((s) => s.setOpen);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors duration-[120ms] hover:bg-surface-2",
          collapsed && "justify-center",
        )}
        aria-label="Menu da conta"
      >
        <MemberAvatar member={me} />
        {!collapsed && (
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{me.displayName}</span>
            <span className="block truncate text-meta text-text-muted">{me.email}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuItem onSelect={() => openProfile(true)}>
          <UserRound aria-hidden /> Editar perfil
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Tema</DropdownMenuLabel>
        <ThemeRadio />
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleLogout}>
          <LogOut aria-hidden /> Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
