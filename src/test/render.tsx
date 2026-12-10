import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { keys } from "@/api/keys";
import type { CurrentMember, Member } from "@/api/types";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSession } from "@/features/auth/session";

export const titular: CurrentMember = {
  id: "m-titular",
  displayName: "Ana",
  role: "Titular",
  email: "titular@exemplo.test",
  photoUrl: null,
};
export const parceiro: Member = {
  id: "m-parceiro",
  displayName: "Bruno",
  role: "Parceiro",
  photoUrl: null,
};

/** Envolve `ui` num router em memória, para componentes com `<Link>`. */
function withRouter(ui: ReactElement) {
  const rootRoute = createRootRoute({ component: () => ui });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return <RouterProvider router={router} />;
}

/** Renderiza com QueryClient novo e sessão autenticada (padrão: Titular). */
export function renderWithApp(
  ui: ReactElement,
  me: CurrentMember = titular,
  options: { router?: boolean } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
  queryClient.setQueryData(keys.me(), me);
  queryClient.setQueryData(keys.members(), [titular, parceiro]);
  useSession.getState().setAuthenticated(me);

  const result = render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{options.router ? withRouter(ui) : ui}</TooltipProvider>
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
}
