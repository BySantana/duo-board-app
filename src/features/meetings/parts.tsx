import { CheckCheck, EyeOff } from "lucide-react";
import type { Meeting } from "@/api/types";
import { useOtherMember } from "@/features/auth/hooks";
import { useNow } from "@/lib/hooks";
import { formatInstant, relativeDay, timeAgo, toDateOnly } from "@/lib/time";
import { cn } from "@/lib/utils";

export const DURATION_CHIPS = [15, 30, 45, 60, 90, 120] as const;

/** "hoje, 14:00", "ontem, 10:00", "24 nov, 10:00". */
export function formatHeldAt(heldAt: string): string {
  return `${relativeDay(toDateOnly(new Date(heldAt)))}, ${formatInstant(heldAt, "HH:mm")}`;
}

/** Recibo de leitura do outro membro: "Bruno leu há 2 h" / "Bruno ainda não leu". */
export function ReadReceipt({ meeting, className }: { meeting: Meeting; className?: string }) {
  const other = useOtherMember();
  const now = useNow(true, 60_000);
  // O recibo é sobre quem não escreveu a ata: o autor ler a própria reunião não interessa.
  if (!other || other.id === meeting.createdById) return null;
  const read = meeting.reads.find((r) => r.memberId === other.id);
  const name = other.displayName.split(" ")[0];

  return (
    <p
      className={cn(
        "inline-flex items-center gap-1.5 text-meta",
        read ? "text-success" : "text-text-muted",
        className,
      )}
    >
      {read ? (
        <CheckCheck className="size-3.5" aria-hidden />
      ) : (
        <EyeOff className="size-3.5" aria-hidden />
      )}
      {read ? `${name} leu ${timeAgo(read.readAt, now)}` : `${name} ainda não leu`}
    </p>
  );
}
