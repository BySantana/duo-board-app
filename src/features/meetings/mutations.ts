import {
  type InfiniteData,
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import {
  addActionItem,
  addDecision,
  convertActionItem,
  createMeeting,
  deleteActionItem,
  deleteDecision,
  deleteMeeting,
  markMeetingRead,
  updateMeeting,
} from "@/api/endpoints/meetings";
import { errorMessage } from "@/api/errors";
import { keys } from "@/api/keys";
import type {
  ActionItemInput,
  ConvertActionItemRequest,
  CreateMeetingRequest,
  Guid,
  Meeting,
  MeetingSummary,
  MyWeek,
  PagedResult,
  UpdateMeetingRequest,
} from "@/api/types";
import { useMe } from "@/features/auth/hooks";
import { invalidateTask } from "@/features/tasks/mutations";

type MeetingPages = InfiniteData<PagedResult<MeetingSummary>>;

/** Aplica `fn` ao resumo da reunião em todas as listas `['meetings', …]`. */
function patchSummaries(
  qc: QueryClient,
  id: Guid,
  fn: (m: MeetingSummary) => MeetingSummary | null,
) {
  qc.setQueriesData<MeetingPages>({ queryKey: keys.meetingsAll() }, (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => {
            const items = page.items.flatMap((m) => {
              if (m.id !== id) return [m];
              const next = fn(m);
              return next ? [next] : [];
            });
            return {
              ...page,
              items,
              totalCount: page.totalCount - (page.items.length - items.length),
            };
          }),
        }
      : data,
  );
}

/** Resposta da API vira o cache do detalhe; listas recebem título/data/duração novos. */
function storeMeeting(qc: QueryClient, meeting: Meeting) {
  qc.setQueryData(keys.meeting(meeting.id), meeting);
  patchSummaries(qc, meeting.id, (m) => ({
    ...m,
    title: meeting.title,
    heldAt: meeting.heldAt,
    durationMinutes: meeting.durationMinutes,
  }));
}

const toastError = (err: unknown) => toast.error(errorMessage(err));

/**
 * Criar. Erros ficam para o formulário (`timesheet.*` aparece perto do toggle de horas).
 * Com `logTime`, as horas mudam também.
 */
export function useCreateMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateMeetingRequest) => createMeeting(body),
    onSuccess: (meeting, body) => {
      qc.setQueryData(keys.meeting(meeting.id), meeting);
      return Promise.all([
        qc.invalidateQueries({ queryKey: keys.meetingsAll() }),
        qc.invalidateQueries({ queryKey: keys.myWeek() }),
        body.logTime ? qc.invalidateQueries({ queryKey: keys.timeAll() }) : undefined,
      ]);
    },
  });
}

export function useUpdateMeeting(id: Guid) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateMeetingRequest) => updateMeeting(id, body),
    onSuccess: (meeting) => {
      storeMeeting(qc, meeting);
      return qc.invalidateQueries({ queryKey: keys.myWeek() });
    },
  });
}

/** Excluir: erros (inclusive `meetings.time_entry_locked`) ficam para o dialog. */
export function useDeleteMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (meeting: Meeting) => deleteMeeting(meeting.id),
    onSuccess: (_d, meeting) => {
      patchSummaries(qc, meeting.id, () => null);
      qc.removeQueries({ queryKey: keys.meeting(meeting.id), exact: true });
      return Promise.all([
        qc.invalidateQueries({ queryKey: keys.meetingsAll() }),
        qc.invalidateQueries({ queryKey: keys.myWeek() }),
        qc.invalidateQueries({ queryKey: keys.timeAll() }),
        // tarefas criadas a partir dela passam a mostrar "Reunião de origem excluída"
        qc.invalidateQueries({ queryKey: keys.meeting(meeting.id) }),
      ]);
    },
  });
}

export function useAddDecision(id: Guid) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => addDecision(id, text),
    onSuccess: (m) => storeMeeting(qc, m),
  });
}

export function useDeleteDecision(id: Guid) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (decisionId: Guid) => deleteDecision(id, decisionId),
    onSuccess: (m) => storeMeeting(qc, m),
    onError: toastError,
  });
}

export function useAddActionItem(id: Guid) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ActionItemInput) => addActionItem(id, body),
    onSuccess: (m) => storeMeeting(qc, m),
  });
}

export function useDeleteActionItem(id: Guid) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: Guid) => deleteActionItem(id, itemId),
    onSuccess: (m) => storeMeeting(qc, m),
    onError: (err) => {
      toastError(err);
      return qc.invalidateQueries({ queryKey: keys.meeting(id) });
    },
  });
}

/** Converter item de ação → `meeting/id`, `tasks`, `me/week`. */
export function useConvertActionItem(id: Guid) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, ...body }: { itemId: Guid } & ConvertActionItemRequest) =>
      convertActionItem(id, itemId, body),
    onSuccess: ({ actionItem }) => {
      qc.setQueryData<Meeting>(keys.meeting(id), (m) =>
        m
          ? {
              ...m,
              actionItems: m.actionItems.map((a) => (a.id === actionItem.id ? actionItem : a)),
            }
          : m,
      );
      return Promise.all([
        qc.invalidateQueries({ queryKey: keys.meeting(id) }),
        invalidateTask(qc),
      ]);
    },
    onError: (err) => {
      toastError(err);
      return qc.invalidateQueries({ queryKey: keys.meeting(id) });
    },
  });
}

/** Marcar como lida, otimista: detalhe, listas e banner de `/me/week`. */
export function useMarkRead() {
  const qc = useQueryClient();
  const me = useMe();
  return useMutation({
    mutationFn: (id: Guid) => markMeetingRead(id),
    onMutate: async (id) => {
      await Promise.all([
        qc.cancelQueries({ queryKey: keys.meeting(id), exact: true }),
        qc.cancelQueries({ queryKey: keys.meetingsAll() }),
        qc.cancelQueries({ queryKey: keys.myWeek() }),
      ]);
      const snap = [
        [keys.meeting(id), qc.getQueryData(keys.meeting(id))],
        [keys.myWeek(), qc.getQueryData(keys.myWeek())],
        ...qc.getQueriesData({ queryKey: keys.meetingsAll() }),
      ] as Array<[readonly unknown[], unknown]>;

      qc.setQueryData<Meeting>(keys.meeting(id), (m) =>
        m && !m.reads.some((r) => r.memberId === me.id)
          ? { ...m, reads: [...m.reads, { memberId: me.id, readAt: new Date().toISOString() }] }
          : m,
      );
      // na lista de não lidas ela sai; nas outras, só muda o indicador
      qc.setQueriesData<MeetingPages>(
        { queryKey: keys.meetingsAll(), predicate: (q) => !isUnreadList(q.queryKey) },
        (data) =>
          data
            ? {
                ...data,
                pages: data.pages.map((p) => ({
                  ...p,
                  items: p.items.map((m) => (m.id === id ? { ...m, readByMe: true } : m)),
                })),
              }
            : data,
      );
      qc.setQueryData<MyWeek>(keys.myWeek(), (w) =>
        w ? { ...w, unreadMeetings: w.unreadMeetings.filter((m) => m.id !== id) } : w,
      );
      return { snap };
    },
    onSuccess: (m) => qc.setQueryData(keys.meeting(m.id), m),
    onError: (err, _id, ctx) => {
      for (const [key, data] of ctx?.snap ?? []) qc.setQueryData(key, data);
      toastError(err);
    },
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.meetings({ unread: true }) }),
        qc.invalidateQueries({ queryKey: keys.myWeek() }),
      ]),
  });
}

const isUnreadList = (key: readonly unknown[]) =>
  (key[1] as { unread?: boolean } | undefined)?.unread === true;
