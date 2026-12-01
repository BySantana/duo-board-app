import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deleteTimeEntry } from "@/api/endpoints/time";
import { errorMessage } from "@/api/errors";
import type { Guid, TimeEntry } from "@/api/types";
import { createDeferredStore } from "@/lib/deferred";
import { formatDuration } from "@/lib/time";
import { invalidateTime } from "./queries";

const store = createDeferredStore();

/** IDs escondidos porque a exclusão ainda pode ser desfeita. */
export function usePendingDeletes(): ReadonlySet<Guid> {
  return store.usePending();
}

/** Apaga com "Desfazer" por 5 s: a chamada real só acontece depois. */
export function useDeferredDelete() {
  const queryClient = useQueryClient();
  return (entry: TimeEntry) =>
    store.schedule(entry.id, `${formatDuration(entry.durationMinutes)} apagados`, async () => {
      try {
        await deleteTimeEntry(entry.id);
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        await invalidateTime(queryClient);
      }
    });
}
