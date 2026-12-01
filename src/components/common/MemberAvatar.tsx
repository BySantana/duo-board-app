import type { Member, MemberRole } from "@/api/types";
import { cn } from "@/lib/utils";

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** Classes de cor por papel (o mapeamento é por papel, não por pessoa). */
export const roleColor: Record<MemberRole, { solid: string; soft: string; text: string }> = {
  Titular: { solid: "bg-titular", soft: "bg-titular-soft", text: "text-titular" },
  Parceiro: { solid: "bg-parceiro", soft: "bg-parceiro-soft", text: "text-parceiro" },
};

const sizes = { sm: "size-6 text-[10px]", md: "size-8 text-xs", lg: "size-10 text-sm" } as const;

interface MemberAvatarProps {
  member: Pick<Member, "displayName" | "role"> | undefined;
  size?: keyof typeof sizes;
  className?: string;
}

export function MemberAvatar({ member, size = "md", className }: MemberAvatarProps) {
  if (!member) {
    return <span className={cn("rounded-full bg-surface-2", sizes[size], className)} aria-hidden />;
  }
  return (
    <span
      role="img"
      aria-label={member.displayName}
      title={member.displayName}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-medium text-bg",
        roleColor[member.role].solid,
        sizes[size],
        className,
      )}
    >
      {initials(member.displayName)}
    </span>
  );
}

/** Dois avatares sobrepostos, para coisas dos dois. */
export function MemberPair({
  members,
  size = "sm",
}: {
  members: Pick<Member, "displayName" | "role">[];
  size?: keyof typeof sizes;
}) {
  return (
    <span className="-space-x-2 inline-flex">
      {members.map((m) => (
        <MemberAvatar key={m.displayName} member={m} size={size} className="ring-2 ring-surface" />
      ))}
    </span>
  );
}
