import { HttpResponse, http } from "msw";
import { setupWorker } from "msw/browser";
import { HEALTH_URL } from "@/api/client";
import { handlers } from "./handlers";

/** Liga a API falsa no navegador (só com VITE_MOCK_API=true em dev). */
export async function startMockApi() {
  const worker = setupWorker(
    http.get(HEALTH_URL, () => HttpResponse.text("Healthy")),
    ...handlers,
  );
  await worker.start({ onUnhandledFrame: "bypass", quiet: true });
  console.info("[DuoBoard] API mock ligada. Login: titular@duoboard.test / duoboard");
}
