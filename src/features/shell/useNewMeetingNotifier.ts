import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useMyWeek } from "@/features/week/queries";

/**
 * Sem websocket, o polling de /me/week traz reuniões novas. Quando aparece uma que
 * não estava na leitura anterior, mostra um toast discreto.
 */
export function useNewMeetingNotifier() {
  const { data } = useMyWeek();
  const navigate = useNavigate();
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!data) return;
    const ids = data.unreadMeetings.map((m) => m.id);
    if (seen.current === null) {
      seen.current = new Set(ids); // primeira carga: nada é "novo"
      return;
    }
    const fresh = data.unreadMeetings.filter((m) => !seen.current?.has(m.id));
    for (const id of ids) seen.current.add(id);
    const first = fresh[0];
    if (!first) return;
    toast.info(
      fresh.length === 1 ? `Nova reunião: ${first.title}` : `${fresh.length} reuniões novas`,
      {
        action: {
          label: "Ler",
          onClick: () =>
            fresh.length === 1
              ? navigate({ to: "/reunioes/$id", params: { id: first.id }, search: {} })
              : navigate({ to: "/reunioes", search: { filtro: "naolidas" } }),
        },
      },
    );
  }, [data, navigate]);
}
