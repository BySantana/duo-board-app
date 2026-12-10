import type { Guid, Member, MemberRole } from "@/api/types";
import { useMembers } from "@/features/auth/hooks";
import { useMemberPhoto } from "@/features/auth/photo";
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

const sizes = {
  sm: "size-6 text-[10px]",
  md: "size-8 text-xs",
  lg: "size-10 text-sm",
  xl: "size-20 text-2xl",
} as const;
/** Com foto, a cor do papel vira um anel em volta dela. */
const photoRing = { sm: "p-px", md: "p-0.5", lg: "p-0.5", xl: "p-1" } as const;

type AvatarMember = Pick<Member, "displayName" | "role"> & {
  id?: Guid;
  photoUrl?: string | null;
};

interface MemberAvatarProps {
  member: AvatarMember | undefined;
  size?: keyof typeof sizes;
  className?: string;
  /** Mostra esta imagem no lugar da foto atual (prévia antes de enviar). */
  previewSrc?: string | null;
}

export function MemberAvatar({ member, size = "md", className, previewSrc }: MemberAvatarProps) {
  const members = useMembers();
  // A lista de membros é a fonte da foto (API.md › GET /members); o objeto recebido é o reserva.
  const listed = member?.id ? members.find((m) => m.id === member.id) : undefined;
  const photo = useMemberPhoto(listed ? listed.photoUrl : member?.photoUrl);
  const src = previewSrc ?? photo;

  if (!member) {
    return <span className={cn("rounded-full bg-surface-2", sizes[size], className)} aria-hidden />;
  }
  return (
    <span
      role="img"
      aria-label={member.displayName}
      title={member.displayName}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-medium text-bg",
        roleColor[member.role].solid,
        sizes[size],
        src && photoRing[size],
        className,
      )}
    >
      {src ? (
        <img
          src={src}
          alt=""
          draggable={false}
          className="size-full rounded-full bg-surface-2 object-cover"
        />
      ) : (
        initials(member.displayName)
      )}
    </span>
  );
}

/** Dois avatares sobrepostos, para coisas dos dois. */
export function MemberPair({
  members,
  size = "sm",
}: {
  members: AvatarMember[];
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
