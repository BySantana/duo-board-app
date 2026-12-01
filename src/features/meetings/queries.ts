import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { getMeeting, listMeetings } from "@/api/endpoints/meetings";
import { keys } from "@/api/keys";
import type { Guid, Meeting } from "@/api/types";
import { useTimeEntries } from "@/features/time/queries";
import { toDateOnly } from "@/lib/time";

const PAGE_SIZE = 30;

/**
 * Lista paginada (mais recentes primeiro). A de não lidas faz polling de 60 s com a aba
 * visível, para a sensação de "ao vivo".
 */
export function useMeetings(unread: boolean) {
  return useInfiniteQuery({
    queryKey: keys.meetings({ unread }),
    queryFn: ({ pageParam }) => listMeetings({ unread, page: pageParam, pageSize: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined,
    refetchInterval: unread ? 60_000 : false,
    refetchIntervalInBackground: false,
  });
}

export function useMeeting(id: Guid) {
  return useQuery({ queryKey: keys.meeting(id), queryFn: () => getMeeting(id) });
}

/** Dia da reunião em São Paulo (é o dia em que o `logTime` lança as horas). */
export const meetingDate = (meeting: Pick<Meeting, "heldAt">) =>
  toDateOnly(new Date(meeting.heldAt));

/**
 * Lançamento criado pelo `logTime`, se houver. A API não filtra `/time-entries` por reunião:
 * busca os lançamentos de quem criou, no dia da reunião, e procura o `meetingId`.
 */
export function useMeetingLogEntry(meeting: Meeting, enabled: boolean) {
  const date = meetingDate(meeting);
  const query = useTimeEntries({ memberId: meeting.createdById, from: date, to: date });
  const entry = enabled ? (query.data ?? []).find((e) => e.meetingId === meeting.id) : undefined;
  return { entry, isLoading: enabled && query.isLoading };
}
