import { createFileRoute } from "@tanstack/react-router";
import { PersonalList, PrivateBadge } from "@/features/personal/PersonalList";

export const Route = createFileRoute("/_app/pessoal")({
  component: PessoalPage,
});

function PessoalPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta text-text-muted">Lembretes rápidos, só para você.</p>
        <PrivateBadge />
      </div>
      <PersonalList />
    </div>
  );
}
