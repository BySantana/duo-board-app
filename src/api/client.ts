import type { Problem, TokenResponse } from "./types";

/** Base da API, com `/api/v1` e sem barra no fim. */
export const API_URL: string = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");
/** Origem da API, sem `/api/v1`: base dos `photoUrl` (relativos à origem). */
export const API_ORIGIN: string = API_URL.replace(/\/api\/v1$/, "");
/** `/health/ready` fica na raiz, fora de `/api/v1`. */
export const HEALTH_URL = `${API_ORIGIN}/health/ready`;

const REFRESH_KEY = "duoboard.refresh";
/** Renova quando faltar isso ou menos para o access token expirar. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

// ---------------------------------------------------------------- erros

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly detail?: string;
  readonly traceId?: string;

  constructor(problem: Problem, message?: string) {
    super(message ?? problem.detail ?? problem.title ?? `HTTP ${problem.status}`);
    this.name = "ApiError";
    this.status = problem.status;
    this.code = problem.code;
    this.detail = problem.detail;
    this.traceId = problem.traceId;
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

// ---------------------------------------------------------------- sessão

interface SessionState {
  accessToken: string | null;
  expiresAt: number; // epoch ms
}

const session: SessionState = { accessToken: null, expiresAt: 0 };
let refreshPromise: Promise<void> | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
const expiredListeners = new Set<() => void>();

function readRefreshToken(): string | null {
  try {
    return localStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
}

function writeRefreshToken(value: string | null) {
  try {
    if (value) localStorage.setItem(REFRESH_KEY, value);
    else localStorage.removeItem(REFRESH_KEY);
  } catch {
    // storage indisponível: a sessão só vive em memória
  }
}

export function hasRefreshToken(): boolean {
  return readRefreshToken() !== null;
}

export function isAuthenticated(): boolean {
  return session.accessToken !== null;
}

/** Guarda tokens recebidos de `/auth/login` ou `/auth/refresh`. */
export function setTokens(tokens: TokenResponse) {
  session.accessToken = tokens.accessToken;
  session.expiresAt = Date.now() + tokens.expiresIn * 1000;
  writeRefreshToken(tokens.refreshToken);
  scheduleProactiveRefresh();
}

/** Logout local: a API não revoga tokens (API-GAPS #1). */
export function clearTokens() {
  session.accessToken = null;
  session.expiresAt = 0;
  writeRefreshToken(null);
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
}

/** Chamado quando a renovação falha e o usuário precisa logar de novo. */
export function onSessionExpired(listener: () => void): () => void {
  expiredListeners.add(listener);
  return () => expiredListeners.delete(listener);
}

function scheduleProactiveRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer);
  const delay = Math.max(0, session.expiresAt - Date.now() - REFRESH_MARGIN_MS);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    refreshSession().catch(() => {
      // falha aqui já limpou a sessão (401) ou será tentada de novo no próximo request (rede)
    });
  }, delay);
}

/**
 * Renova a sessão. Single-flight: chamadas simultâneas compartilham a mesma Promise.
 * 401 do refresh → limpa tokens e avisa os ouvintes de sessão expirada.
 */
export function refreshSession(): Promise<void> {
  if (refreshPromise) return refreshPromise;

  const refreshToken = readRefreshToken();
  if (!refreshToken) {
    return Promise.reject(new ApiError({ status: 401 }, "Sessão expirada"));
  }

  refreshPromise = (async () => {
    let res: Response;
    try {
      res = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
    } catch (err) {
      throw networkError(err);
    }

    if (!res.ok) {
      if (res.status === 401 || res.status === 400) {
        clearTokens();
        for (const listener of expiredListeners) listener();
      }
      throw await toApiError(res);
    }

    setTokens((await res.json()) as TokenResponse);
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

function needsProactiveRefresh(): boolean {
  if (!hasRefreshToken()) return false;
  if (!session.accessToken) return true;
  return session.expiresAt - Date.now() <= REFRESH_MARGIN_MS;
}

// ---------------------------------------------------------------- request

type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** JSON, ou `FormData` (multipart: o navegador define o `Content-Type` com o boundary). */
  body?: unknown;
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
  /** `false` para rotas públicas (`/auth/*`): não envia token nem tenta renovar. */
  auth?: boolean;
  /** O `path` é relativo à origem da API (ex.: `photoUrl`), não à base `/api/v1`. */
  fromOrigin?: boolean;
}

export function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = `${API_URL}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

function networkError(err: unknown): ApiError {
  return new ApiError(
    { status: 0, detail: "Sem conexão com o servidor" },
    err instanceof Error ? err.message : "Falha de rede",
  );
}

async function toApiError(res: Response): Promise<ApiError> {
  let problem: Problem = { status: res.status };
  try {
    const text = await res.text();
    if (text) problem = { ...(JSON.parse(text) as Problem), status: res.status };
  } catch {
    // corpo vazio ou não-JSON: erro genérico com o status
  }
  return new ApiError(problem);
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const { method = "GET", body, query, signal, auth = true, fromOrigin = false } = options;
  const url = fromOrigin ? `${API_ORIGIN}${path}` : buildUrl(path, query);
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;

  if (auth && needsProactiveRefresh()) {
    try {
      await refreshSession();
    } catch (err) {
      // sem token válido nenhum: não adianta tentar a chamada
      if (!session.accessToken) throw err;
    }
  }

  const doFetch = async (): Promise<{ res: Response; usedToken: string | null }> => {
    const usedToken = auth ? session.accessToken : null;
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
    if (usedToken) headers.Authorization = `Bearer ${usedToken}`;
    try {
      const res = await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
        signal,
      });
      return { res, usedToken };
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      throw networkError(err);
    }
  };

  let { res, usedToken } = await doFetch();

  if (res.status === 401 && auth && hasRefreshToken()) {
    // Se outro request já renovou enquanto este estava em voo, só repete.
    if (session.accessToken === usedToken) await refreshSession();
    ({ res } = await doFetch());
  }

  if (!res.ok) throw await toApiError(res);
  return res;
}

/** Chamada JSON. `204` (ou corpo vazio) → `undefined`. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await send(path, options);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Download autenticado (CSV, foto). Nome vem do `Content-Disposition`, quando houver. */
export async function apiBlob(
  path: string,
  options: RequestOptions = {},
): Promise<{ blob: Blob; filename: string | null }> {
  const res = await send(path, options);
  return { blob: await res.blob(), filename: filenameFrom(res.headers.get("Content-Disposition")) };
}

export function filenameFrom(header: string | null): string | null {
  if (!header) return null;
  const star = header.match(/filename\*=(?:UTF-8'')?([^;]+)/i);
  if (star?.[1]) return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ""));
  const plain = header.match(/filename="?([^";]+)"?/i);
  return plain?.[1]?.trim() ?? null;
}

/** Só para testes. */
export function __resetClientForTests() {
  clearTokens();
  refreshPromise = null;
  expiredListeners.clear();
}
