import {
  CalendarDays,
  Clock,
  type LucideIcon,
  NotebookPen,
  SquareKanban,
  SquareUserRound,
  Users,
} from "lucide-react";

export interface NavItem {
  to: "/" | "/tarefas" | "/horas" | "/reunioes" | "/equipe" | "/pessoal";
  label: string;
  title: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Semana", title: "Minha semana", icon: CalendarDays },
  { to: "/tarefas", label: "Tarefas", title: "Tarefas", icon: SquareKanban },
  { to: "/horas", label: "Horas", title: "Horas", icon: Clock },
  { to: "/reunioes", label: "Reuniões", title: "Reuniões", icon: NotebookPen },
  { to: "/equipe", label: "Equipe", title: "Equipe", icon: Users },
  { to: "/pessoal", label: "Pessoal", title: "Pessoal", icon: SquareUserRound },
];

export function titleFor(pathname: string): string {
  const match = [...NAV_ITEMS]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => (item.to === "/" ? pathname === "/" : pathname.startsWith(item.to)));
  if (pathname.startsWith("/horas/fechamento")) return "Fechamento do mês";
  return match?.title ?? "DuoBoard";
}
