import "@/styles/globals.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { onSessionExpired } from "@/api/client";
import { BootGate } from "@/features/auth/BootGate";
import { useSession } from "@/features/auth/session";
import { createQueryClient } from "@/lib/query-client";
import { initTheme } from "@/lib/theme";
import { routeTree } from "./routeTree.gen";

initTheme();

const queryClient = createQueryClient();

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  scrollRestoration: true,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// Refresh falhou com 401: volta para o login.
onSessionExpired(() => {
  queryClient.clear();
  useSession.getState().setAnonymous();
  router.navigate({ to: "/login" });
});

async function start() {
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK_API === "true") {
    const { startMockApi } = await import("./mocks/browser");
    await startMockApi();
  }

  const root = document.getElementById("root");
  if (!root) throw new Error("#root não encontrado");

  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <BootGate queryClient={queryClient}>
          <RouterProvider router={router} />
        </BootGate>
      </QueryClientProvider>
    </StrictMode>,
  );
}

start();
