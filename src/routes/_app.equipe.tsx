import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { CapacityGrid } from "@/features/capacity/CapacityGrid";
import { CheckinDay } from "@/features/checkins/CheckinCard";
import { addDaysTo, formatDayLong, isFutureDate, today } from "@/lib/time";

const searchSchema = z.object({
  /** Dia dos check-ins (`yyyy-MM-dd`); sem valor, hoje. */
  dia: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  /** Abre o editor do seu sinal na semana atual (palette "Sinalizar capacidade"). */
  sinalizar: z.boolean().optional().catch(undefined),
});

export const Route = createFileRoute("/_app/equipe")({
  validateSearch: searchSchema,
  component: EquipePage,
});

function EquipePage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const t = today();
  const day = search.dia && !isFutureDate(search.dia) ? search.dia : t;
  const isToday = day === t;

  const go = (next: string) =>
    navigate({ search: { dia: next === t ? undefined : next }, hash: "checkins", replace: true });

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <section aria-labelledby="cap-h" className="space-y-3">
        <div>
          <h2 id="cap-h" className="font-semibold text-section">
            Capacidade
          </h2>
          <p className="text-meta text-text-muted">
            Como cada um está nas próximas semanas. Toque no seu bloco para sinalizar.
          </p>
        </div>
        <CapacityGrid
          openCurrent={!!search.sinalizar}
          onOpened={() =>
            navigate({ search: (prev) => ({ ...prev, sinalizar: undefined }), replace: true })
          }
        />
      </section>

      <section id="checkins" aria-labelledby="chk-h" className="scroll-mt-20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="chk-h" className="font-semibold text-section">
            Check-ins
          </h2>
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Dia anterior"
              onClick={() => go(addDaysTo(day, -1))}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <span className="min-w-32 text-center font-medium" aria-live="polite">
              {formatDayLong(day)}
            </span>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Próximo dia"
              onClick={() => go(addDaysTo(day, 1))}
              disabled={isToday}
            >
              <ChevronRight aria-hidden />
            </Button>
            {!isToday && (
              <Button size="sm" variant="outline" onClick={() => go(t)}>
                Hoje
              </Button>
            )}
          </div>
        </div>
        <CheckinDay date={day} />
      </section>
    </div>
  );
}
