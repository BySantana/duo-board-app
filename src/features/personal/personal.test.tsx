import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { setTokens } from "@/api/client";
import type { PersonalItem } from "@/api/types";
import { renderWithApp } from "@/test/render";
import { API, server } from "@/test/server";
import { PersonalList } from "./PersonalList";

const item = (over: Partial<PersonalItem>): PersonalItem => ({
  id: "p1",
  title: "Entregar relatório",
  done: false,
  dueDate: "2026-12-02",
  createdAt: "2026-11-01T10:00:00Z",
  ...over,
});

function listHandler(items: PersonalItem[]) {
  return http.get(`${API}/personal-items`, () =>
    HttpResponse.json({ items, page: 1, pageSize: 100, totalCount: items.length }),
  );
}

beforeEach(() => {
  setTokens({ tokenType: "Bearer", accessToken: "a", expiresIn: 3600, refreshToken: "r" });
});

describe("Pessoal", () => {
  it("concluir manda PUT com título e prazo atuais e move para Concluídos", async () => {
    let body: unknown;
    server.use(
      listHandler([item({}), item({ id: "p2", title: "Responder e-mail", dueDate: null })]),
      http.put(`${API}/personal-items/:id`, async ({ request, params }) => {
        body = await request.json();
        const saved = item({ id: String(params.id), done: true });
        server.use(
          listHandler([saved, item({ id: "p2", title: "Responder e-mail", dueDate: null })]),
        );
        return HttpResponse.json(saved);
      }),
    );
    renderWithApp(<PersonalList />);

    await userEvent.click(
      await screen.findByRole("checkbox", { name: "Concluir: Entregar relatório" }),
    );
    await waitFor(() =>
      expect(body).toEqual({ title: "Entregar relatório", done: true, dueDate: "2026-12-02" }),
    );
    const toggle = await screen.findByRole("button", { name: "Concluídos (1)" });
    await userEvent.click(toggle);
    expect(
      within(document.getElementById("personal-done") as HTMLElement).getByText(
        "Entregar relatório",
      ),
    ).toBeInTheDocument();
  });

  it("adiciona com Enter, com prazo opcional, e limpa o campo", async () => {
    let body: unknown;
    server.use(
      listHandler([]),
      http.post(`${API}/personal-items`, async ({ request }) => {
        body = await request.json();
        const created = item({ id: "p9", title: "Pagar boleto", dueDate: null });
        server.use(listHandler([created]));
        return HttpResponse.json(created, { status: 201 });
      }),
    );
    renderWithApp(<PersonalList />);

    const input = await screen.findByRole("textbox", { name: "Novo item" });
    await userEvent.type(input, "  Pagar boleto  {Enter}");
    await waitFor(() => expect(body).toEqual({ title: "Pagar boleto", dueDate: null }));
    expect(await screen.findByText("Pagar boleto")).toBeInTheDocument();
    expect(input).toHaveValue("");
  });

  it("título vazio mostra erro no campo sem chamar a API", async () => {
    let called = false;
    server.use(
      listHandler([]),
      http.post(`${API}/personal-items`, () => {
        called = true;
        return HttpResponse.json({});
      }),
    );
    renderWithApp(<PersonalList />);
    await userEvent.type(await screen.findByRole("textbox", { name: "Novo item" }), "   {Enter}");
    expect(await screen.findByText("Escreva um título")).toBeInTheDocument();
    expect(called).toBe(false);
  });

  it("excluir esconde na hora e só chama a API depois do prazo do Desfazer", async () => {
    let deleted = false;
    server.use(
      listHandler([item({})]),
      http.delete(`${API}/personal-items/:id`, () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithApp(<PersonalList />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Excluir: Entregar relatório" }),
    );
    await waitFor(() => expect(screen.queryByText("Entregar relatório")).not.toBeInTheDocument());
    expect(deleted).toBe(false);
  });
});
