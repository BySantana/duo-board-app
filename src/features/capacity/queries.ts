import { useQueries } from "@tanstack/react-query";
import { getCapacity, getCurrentCapacity } from "@/api/endpoints/capacity";
import { keys } from "@/api/keys";
import type { DateOnly } from "@/api/types";
import { addDaysTo, weekStart } from "@/lib/time";

/** A semana atual usa `/capacity/current` (com polling); as outras, `/capacity/{segunda}`. */
export const capacityKey = (week: DateOnly) =>
  week === weekStart() ? keys.capacity("current") : keys.capacity(week);

/** Semana atual + as próximas `count - 1`. */
export function useCapacityWeeks(count = 4) {
  const first = weekStart();
  const weeks = Array.from({ length: count }, (_, i) => addDaysTo(first, i * 7));
  const results = useQueries({
    queries: weeks.map((week, i) =>
      i === 0
        ? {
            queryKey: keys.capacity("current"),
            queryFn: getCurrentCapacity,
            refetchInterval: 60_000,
            refetchIntervalInBackground: false,
          }
        : { queryKey: keys.capacity(week), queryFn: () => getCapacity(week) },
    ),
  });
  return weeks.map((week, i) => ({ week, query: results[i] }));
}
