/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base da API, com `/api/v1` e sem barra no fim. */
  readonly VITE_API_URL: string;
  /** `"true"` liga a API mock (MSW) no navegador. Só em dev. */
  readonly VITE_MOCK_API?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
