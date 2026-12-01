import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { MeetingSheet } from "@/features/meetings/MeetingSheet";

/** Detalhe como Sheet sobre a lista (a lista continua montada no `_app.reunioes`). */
export const Route = createFileRoute("/_app/reunioes/$id")({
  component: MeetingDetailRoute,
});

function MeetingDetailRoute() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  return (
    <MeetingSheet
      key={id}
      id={id}
      onClose={() => navigate({ to: "/reunioes", search: (prev) => prev })}
    />
  );
}
