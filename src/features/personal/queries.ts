import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createPersonalItem,
  deletePersonalItem,
  listPersonalItems,
  updatePersonalItem,
} from "@/api/endpoints/personal";
import { errorMessage } from "@/api/errors";
import { keys } from "@/api/keys";
import type { DateOnly, Guid, PersonalItem } from "@/api/types";
import { createDeferredStore } from "@/lib/deferred";

const listKey = () => keys.personal({});

/** Pendentes primeiro, depois por prazo (sem prazo no fim) — mesma ordem da API. */
export function sortPersonal(items: PersonalItem[]): PersonalItem[] {
  return [...items].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99") ||
      a.createdAt.localeCompare(b.createdAt),
  );
}

async function listAll(): Promise<PersonalItem[]> {
  const items: PersonalItem[] = [];
  for (let page = 1; page <= 10; page++) {
    const result = await listPersonalItems({ page, pageSize: 100 });
    items.push(...result.items);
    if (items.length >= result.totalCount || result.items.length === 0) break;
  }
  return items;
}

/** Itens pessoais do usuário logado (a API nunca devolve os do outro membro). */
export function usePersonalItems() {
  return useQuery({ queryKey: listKey(), queryFn: listAll, select: sortPersonal });
}

const settle = (queryClient: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.personalAll() }),
    queryClient.invalidateQueries({ queryKey: keys.myWeek() }),
  ]);

export function useCreatePersonal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; dueDate: DateOnly | null }) => createPersonalItem(body),
    onSuccess: (item) => {
      queryClient.setQueryData<PersonalItem[]>(listKey(), (list = []) => [...list, item]);
    },
    onSettled: () => settle(queryClient),
  });
}

/**
 * PUT com os campos atuais (a API exige todos). Otimista: concluir, desmarcar e editar
 * aparecem na hora; rollback no erro.
 */
export function useUpdatePersonal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (item: Pick<PersonalItem, "id" | "title" | "done" | "dueDate">) =>
      updatePersonalItem(item.id, { title: item.title, done: item.done, dueDate: item.dueDate }),
    onMutate: async (item) => {
      await queryClient.cancelQueries({ queryKey: listKey() });
      const previous = queryClient.getQueryData<PersonalItem[]>(listKey());
      queryClient.setQueryData<PersonalItem[]>(listKey(), (list) =>
        list?.map((p) => (p.id === item.id ? { ...p, ...item } : p)),
      );
      return { previous };
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<PersonalItem[]>(listKey(), (list) =>
        list?.map((p) => (p.id === saved.id ? saved : p)),
      );
    },
    onError: (err, _item, context) => {
      if (context?.previous) queryClient.setQueryData(listKey(), context.previous);
      toast.error(errorMessage(err));
    },
    onSettled: () => settle(queryClient),
  });
}

const deletes = createDeferredStore();

export const usePendingPersonalDeletes = (): ReadonlySet<Guid> => deletes.usePending();

/** Exclui com "Desfazer" por 5 s. */
export function useDeletePersonal() {
  const queryClient = useQueryClient();
  return (item: PersonalItem) =>
    deletes.schedule(item.id, "Item excluído", async () => {
      try {
        await deletePersonalItem(item.id);
        queryClient.setQueryData<PersonalItem[]>(listKey(), (list) =>
          list?.filter((p) => p.id !== item.id),
        );
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        await settle(queryClient);
      }
    });
}
