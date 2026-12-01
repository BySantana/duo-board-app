import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  action?: ReactNode;
  className?: string;
}

/** Ícone line, uma frase útil e uma ação. */
export function EmptyState({ icon: Icon, title, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center",
        className,
      )}
    >
      <Icon className="size-8 text-text-muted" strokeWidth={1.5} aria-hidden />
      <p className="max-w-sm text-text-muted">{title}</p>
      {action}
    </div>
  );
}
