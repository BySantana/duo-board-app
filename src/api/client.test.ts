import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API, server } from "@/test/server";
import {
  __resetClientForTests,
  ApiError,
  api,
  apiBlob,
  filenameFrom,
  hasRefreshToken,
  onSessionExpired,
  refreshSession,
  setTokens,
} from "./client";

const tokens = (n: number, expiresIn = 3600) => ({
  tokenType: "Bearer" as const,
  accessToken: `access-${n}`,
  expiresIn,
  refreshToken: `refresh-${n}`,
});

beforeEach(() => {
  __resetClientForTests();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("refresh single-flight", () => {
  it("3 requests com 401 simultâneos disparam 1 refresh e todos repetem com o token novo", async () => {
    setTokens(tokens(1));
    let refreshCalls = 0;
    const seen: string[] = [];

    server.use(
      http.post(`${API}/auth/refresh`, async ({ request }) => {
        refreshCalls++;
        const body = (await request.json()) as { refreshToken: string };
        expect(body.refreshToken).toBe("refresh-1");
        await new Promise((r) => setTimeout(r, 20));
        return HttpResponse.json(tokens(2));
      }),
      http.get(`${API}/ping/:n`, ({ request, params }) => {
        const auth = request.headers.get("Authorization");
        seen.push(`${params.n}:${auth}`);
        if (auth !== "Bearer access-2") return new HttpResponse(null, { status: 401 });
        return HttpResponse.json({ n: params.n });
      }),
    );

    const results = await Promise.all([api("/ping/1"), api("/ping/2"), api("/ping/3")]);

    expect(results).toEqual([{ n: "1" }, { n: "2" }, { n: "3" }]);
    expect(refreshCalls).toBe(1);
    expect(seen.filter((s) => s.endsWith("access-2"))).toHaveLength(3);
    expect(localStorage.getItem("duoboard.refresh")).toBe("refresh-2");
  });

  it("chamadas diretas a refreshSession compartilham a mesma Promise", async () => {
    setTokens(tokens(1));
    let calls = 0;
    server.use(
      http.post(`${API}/auth/refresh`, () => {
        calls++;
        return HttpResponse.json(tokens(2));
      }),
    );
    const a = refreshSession();
    const b = refreshSession();
    expect(a).toBe(b);
    await Promise.all([a, b]);
    expect(calls).toBe(1);
  });

  it("401 que chega depois de outro request já ter renovado só repete, sem novo refresh", async () => {
    setTokens(tokens(1));
    let refreshCalls = 0;
    let slowCalls = 0;
    server.use(
      http.post(`${API}/auth/refresh`, () => {
        refreshCalls++;
        return HttpResponse.json(tokens(refreshCalls + 1));
      }),
      http.get(`${API}/fast`, ({ request }) =>
        request.headers.get("Authorization") === "Bearer access-1"
          ? new HttpResponse(null, { status: 401 })
          : HttpResponse.json("fast"),
      ),
      http.get(`${API}/slow`, async ({ request }) => {
        slowCalls++;
        const auth = request.headers.get("Authorization");
        if (slowCalls === 1) {
          await new Promise((r) => setTimeout(r, 50)); // responde 401 depois do refresh
          return new HttpResponse(null, { status: 401 });
        }
        return auth === "Bearer access-2"
          ? HttpResponse.json("slow")
          : new HttpResponse(null, { status: 401 });
      }),
    );

    await expect(Promise.all([api("/fast"), api("/slow")])).resolves.toEqual(["fast", "slow"]);
    expect(refreshCalls).toBe(1);
  });

  it("refresh com 401 limpa a sessão e avisa os ouvintes", async () => {
    setTokens(tokens(1));
    const expired = vi.fn();
    onSessionExpired(expired);
    server.use(
      http.post(`${API}/auth/refresh`, () => new HttpResponse(null, { status: 401 })),
      http.get(`${API}/me`, () => new HttpResponse(null, { status: 401 })),
    );

    await expect(api("/me")).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledOnce();
    expect(hasRefreshToken()).toBe(false);
  });
});

describe("refresh proativo", () => {
  it("renova antes do request quando faltam ≤ 5 min para expirar", async () => {
    setTokens(tokens(1, 4 * 60)); // expira em 4 min
    let refreshCalls = 0;
    server.use(
      http.post(`${API}/auth/refresh`, () => {
        refreshCalls++;
        return HttpResponse.json(tokens(2));
      }),
      http.get(`${API}/x`, ({ request }) =>
        HttpResponse.json(request.headers.get("Authorization")),
      ),
    );

    await expect(api("/x")).resolves.toBe("Bearer access-2");
    expect(refreshCalls).toBe(1);
  });

  it("não renova quando ainda falta bastante", async () => {
    setTokens(tokens(1, 3600));
    server.use(
      http.post(`${API}/auth/refresh`, () => HttpResponse.error()),
      http.get(`${API}/x`, ({ request }) =>
        HttpResponse.json(request.headers.get("Authorization")),
      ),
    );
    await expect(api("/x")).resolves.toBe("Bearer access-1");
  });

  it("boot: só com refresh token salvo, renova antes da primeira chamada", async () => {
    localStorage.setItem("duoboard.refresh", "refresh-9");
    server.use(
      http.post(`${API}/auth/refresh`, () => HttpResponse.json(tokens(10))),
      http.get(`${API}/members/me`, ({ request }) =>
        HttpResponse.json(request.headers.get("Authorization")),
      ),
    );
    await expect(api("/members/me")).resolves.toBe("Bearer access-10");
  });
});

describe("request e erros", () => {
  it("Content-Type só quando há corpo; 204 vira undefined", async () => {
    setTokens(tokens(1));
    const contentTypes: (string | null)[] = [];
    server.use(
      http.all(`${API}/thing`, ({ request }) => {
        contentTypes.push(request.headers.get("Content-Type"));
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await expect(api("/thing", { method: "DELETE" })).resolves.toBeUndefined();
    await api("/thing", { method: "POST", body: { a: 1 } });
    expect(contentTypes).toEqual([null, "application/json"]);
  });

  it("monta query ignorando vazios", async () => {
    setTokens(tokens(1));
    server.use(
      http.get(`${API}/q`, ({ request }) => HttpResponse.json(new URL(request.url).search)),
    );
    await expect(
      api("/q", { query: { a: "1", b: undefined, c: null, d: "", e: true, f: 0 } }),
    ).resolves.toBe("?a=1&e=true&f=0");
  });

  it("ProblemDetails vira ApiError com code, detail e traceId", async () => {
    setTokens(tokens(1));
    server.use(
      http.post(`${API}/time-entries`, () =>
        HttpResponse.json(
          {
            status: 400,
            title: "Bad Request",
            detail: "A soma do dia passaria de 960 minutos.",
            code: "timesheet.daily_limit_exceeded",
            traceId: "00-abc",
          },
          { status: 400 },
        ),
      ),
    );

    const err = await api("/time-entries", { method: "POST", body: {} }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 400,
      code: "timesheet.daily_limit_exceeded",
      detail: "A soma do dia passaria de 960 minutos.",
      traceId: "00-abc",
    });
  });

  it("erro sem corpo vira ApiError genérico com o status", async () => {
    setTokens(tokens(1));
    server.use(http.get(`${API}/forbidden`, () => new HttpResponse(null, { status: 403 })));
    await expect(api("/forbidden")).rejects.toMatchObject({ status: 403, code: undefined });
  });

  it("falha de rede (TypeError) vira ApiError com status 0", async () => {
    setTokens(tokens(1));
    server.use(http.get(`${API}/down`, () => HttpResponse.error()));
    await expect(api("/down")).rejects.toMatchObject({ name: "ApiError", status: 0 });
  });

  it("rotas públicas não mandam token nem tentam refresh", async () => {
    setTokens(tokens(1));
    let refreshCalls = 0;
    server.use(
      http.post(`${API}/auth/refresh`, () => {
        refreshCalls++;
        return HttpResponse.json(tokens(2));
      }),
      http.post(`${API}/auth/login`, ({ request }) => {
        expect(request.headers.get("Authorization")).toBeNull();
        return HttpResponse.json(
          { status: 401, code: "members.invalid_credentials" },
          { status: 401 },
        );
      }),
    );
    await expect(
      api("/auth/login", { method: "POST", body: {}, auth: false }),
    ).rejects.toMatchObject({ code: "members.invalid_credentials" });
    expect(refreshCalls).toBe(0);
  });

  it("apiBlob devolve o nome do Content-Disposition", async () => {
    setTokens(tokens(1));
    server.use(
      http.get(
        `${API}/time/export`,
        () =>
          new HttpResponse("a;b\n1;2", {
            headers: {
              "Content-Type": "text/csv",
              "Content-Disposition": 'attachment; filename="horas-2026-11.csv"',
            },
          }),
      ),
    );
    const { blob, filename } = await apiBlob("/time/export", { query: { year: 2026, month: 11 } });
    expect(filename).toBe("horas-2026-11.csv");
    expect(await blob.text()).toBe("a;b\n1;2");
  });

  it("filenameFrom entende filename*", () => {
    expect(filenameFrom("attachment; filename*=UTF-8''horas%202026.csv")).toBe("horas 2026.csv");
    expect(filenameFrom(null)).toBeNull();
  });
});
