import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getCheckins, putCheckin } from "@/api/endpoints/checkins";
import { keys } from "@/api/keys";
import type { Checkin, DateOnly } from "@/api/types";

/** Check-ins do dia. Com polling de 60 s quando `live` (hoje), só com a aba visível. */
export function useCheckins(date: DateOnly, live = false) {
  return useQuery({
    queryKey: keys.checkins(date),
    queryFn: () => getCheckins(date),
    refetchInterval: live ? 60_000 : false,
    refetchIntervalInBackground: false,
  });
}

/** Grava ou atualiza o check-in do usuário logado na data. */
export function useSaveCheckin(date: DateOnly) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { done: string; next: string; blockers: string | null }) =>
      putCheckin(date, body),
    onSuccess: (saved) => {
      queryClient.setQueryData<Checkin[]>(keys.checkins(date), (list = []) => [
        ...list.filter((c) => c.memberId !== saved.memberId),
        saved,
      ]);
      queryClient.invalidateQueries({ queryKey: keys.checkins(date) });
    },
  });
}
