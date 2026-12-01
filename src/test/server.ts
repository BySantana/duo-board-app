import { setupServer } from "msw/node";

/** Base usada nos testes (definida em vite.config.ts › test.env). */
export const API = "http://api.test/api/v1";

export const server = setupServer();
