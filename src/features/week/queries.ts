import { useQuery } from "@tanstack/react-query";
import { getMyWeek } from "@/api/endpoints/me";
import { keys } from "@/api/keys";

/** `/me/week` com polling de 60 s (só com a aba visível — padrão do TanStack Query). */
export function useMyWeek() {
  return useQuery({
    queryKey: keys.myWeek(),
    queryFn: getMyWeek,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
