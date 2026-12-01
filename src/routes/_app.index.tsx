import { createFileRoute, Link } from "@tanstack/react-router";
import { CloudOff } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/features/auth/hooks";
import { CheckinCard } from "@/features/checkins/CheckinCard";
import { useMyWeek } from "@/features/week/queries";
import {
  CapacityPair,
  MyDeliveries,
  PersonalPreview,
  Section,
  UnreadMeetingsBanner,
  WeekHours,
} from "@/features/week/sections";
import { formatWeekRange, greeting } from "@/lib/time";

export const Route = createFileRoute("/_app/")({
  component: WeekPage,
});

/** Ordem pensada para "abri o app por 30 segundos" (DESIGN.md › Minha semana). */
function WeekPage() {
  const me = useMe();
  const { data: week, isLoading, isError, refetch } = useMyWeek();
  const firstName = me.displayName.split(" ")[0];

  if (isLoading) return <WeekSkeleton />;
  if (isError || !week) {
    return (
      <EmptyState
        icon={CloudOff}
        title="Não consegui carregar sua semana."
        action={<Button onClick={() => refetch()}>Tentar de novo</Button>}
      />
    );
  }

  return (
    <div className="space-y-8">
      {/* 1. saudação */}
      <p className="text-text-muted">
        {greeting()}, <span className="text-text">{firstName}</span> ·{" "}
        {formatWeekRange(week.weekStart, week.weekEnd)}
      </p>

      {/* 2. reuniões não lidas (só vem preenchido para o Parceiro) */}
      <UnreadMeetingsBanner meetings={week.unreadMeetings} />

      {/* 3. capacidade */}
      <Section title="Capacidade da dupla">
        <CapacityPair capacity={week.capacity} weekStart={week.weekStart} />
      </Section>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* 4. entregas */}
        <Section
          title="Minhas entregas da semana"
          action={
            <Link to="/tarefas" className="text-meta text-text-muted hover:text-text">
              ver tarefas
            </Link>
          }
        >
          <MyDeliveries tasks={week.tasks} />
        </Section>

        {/* 5. horas */}
        <Section title="Horas da semana">
          <WeekHours weekStart={week.weekStart} weekEnd={week.weekEnd} />
        </Section>
      </div>

      {/* 6. check-in */}
      <Section title="Check-in de hoje">
        <CheckinCard />
      </Section>

      {/* 7. pessoal */}
      <Section
        title="Pessoal"
        action={
          <Link to="/pessoal" className="text-meta text-text-muted hover:text-text">
            ver todos
          </Link>
        }
      >
        <PersonalPreview items={week.personalItems} />
      </Section>
    </div>
  );
}

function WeekSkeleton() {
  return (
    <div className="space-y-8" role="status" aria-busy="true" aria-label="Carregando sua semana">
      <Skeleton className="h-5 w-56" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
      </div>
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}
