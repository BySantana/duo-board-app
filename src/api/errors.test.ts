import { describe, expect, it } from "vitest";
import { ApiError } from "./client";
import { errorMessage, GENERIC_ERROR, isConflict, isLocked, isNetworkError } from "./errors";

describe("errorMessage", () => {
  it("usa o mapa do code", () => {
    const err = new ApiError({ status: 400, code: "timesheet.period_locked", detail: "x" });
    expect(errorMessage(err)).toBe("Esse mês está em fechamento ou fechado.");
    expect(isLocked(err)).toBe(true);
  });

  it("sem mapeamento usa o detail; sem detail, a genérica", () => {
    expect(errorMessage(new ApiError({ status: 400, code: "novo.code", detail: "Detalhe" }))).toBe(
      "Detalhe",
    );
    expect(errorMessage(new ApiError({ status: 500 }))).toBe(GENERIC_ERROR);
    expect(errorMessage(new Error("x"))).toBe(GENERIC_ERROR);
  });

  it("403 sem code e rede", () => {
    expect(errorMessage(new ApiError({ status: 403 }))).toBe("Você não tem permissão para isso.");
    const offline = new ApiError({ status: 0 });
    expect(isNetworkError(offline)).toBe(true);
    expect(errorMessage(offline)).toBe("Sem conexão com o servidor.");
  });

  it("isConflict", () => {
    expect(isConflict(new ApiError({ status: 409, code: "concurrency_conflict" }))).toBe(true);
    expect(isConflict(new ApiError({ status: 409, code: "outro" }))).toBe(false);
  });
});
