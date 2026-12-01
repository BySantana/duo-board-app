import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { TaskSheet } from "@/features/tasks/TaskSheet";

/** Detalhe como Sheet sobre o board (o board continua montado no `_app.tarefas`). */
export const Route = createFileRoute("/_app/tarefas/$id")({
  component: TaskDetailRoute,
});

function TaskDetailRoute() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  return (
    <TaskSheet
      key={id}
      id={id}
      onClose={() => navigate({ to: "/tarefas", search: (prev) => prev })}
    />
  );
}
