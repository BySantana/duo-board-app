import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setTokens } from "@/api/client";
import { keys } from "@/api/keys";
import type { CurrentMember } from "@/api/types";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import { parceiro, renderWithApp, titular } from "@/test/render";
import { API, server } from "@/test/server";
import { ProfileDialog, useProfileDialog } from "./ProfileDialog";

// Canvas e createImageBitmap não existem no jsdom: a preparação da foto é testada à parte.
vi.mock("@/lib/photo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/photo")>()),
  preparePhoto: vi.fn(async () => new Blob(["foto"], { type: "image/webp" })),
}));

const PHOTO_URL = "/api/v1/members/m-titular/photo?v=abc";
const withPhoto: CurrentMember = { ...titular, photoUrl: PHOTO_URL };

function photoHandler() {
  return http.get(`${API}/members/:id/photo`, ({ params }) =>
    params.id === "m-titular"
      ? new HttpResponse(new Uint8Array([1, 2, 3]), { headers: { "Content-Type": "image/webp" } })
      : HttpResponse.json({ status: 404, code: "members.photo_not_found" }, { status: 404 }),
  );
}

function openDialog(me: CurrentMember = titular) {
  useProfileDialog.setState({ open: true });
  return renderWithApp(<ProfileDialog />, me);
}

beforeEach(() => {
  setTokens({ tokenType: "Bearer", accessToken: "a", expiresIn: 3600, refreshToken: "r" });
  // Depois de mudar o perfil o app recarrega GET /members (API.md).
  server.use(http.get(`${API}/members`, () => HttpResponse.json([titular, parceiro])));
});

describe("Perfil: nome", () => {
  it("salva o nome aparado e atualiza o usuário logado", async () => {
    let body: unknown;
    server.use(
      http.patch(`${API}/members/me`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...titular, displayName: "Ana Paula" });
      }),
    );
    const { queryClient } = openDialog();

    const input = screen.getByLabelText("Nome de exibição");
    await userEvent.clear(input);
    await userEvent.type(input, "  Ana Paula ");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nome" }));

    await waitFor(() => expect(body).toEqual({ displayName: "Ana Paula" }));
    await waitFor(() =>
      expect(queryClient.getQueryData<CurrentMember>(keys.me())?.displayName).toBe("Ana Paula"),
    );
    expect(useProfileDialog.getState().open).toBe(false);
  });

  it("nome vazio não chama a API", async () => {
    const patch = vi.fn();
    server.use(http.patch(`${API}/members/me`, patch));
    openDialog();

    await userEvent.clear(screen.getByLabelText("Nome de exibição"));
    await userEvent.type(screen.getByLabelText("Nome de exibição"), "   ");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nome" }));

    expect(await screen.findByText("Escreva seu nome")).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it("members.invalid_display_name aparece no campo", async () => {
    server.use(
      http.patch(`${API}/members/me`, () =>
        HttpResponse.json({ status: 400, code: "members.invalid_display_name" }, { status: 400 }),
      ),
    );
    openDialog();

    await userEvent.type(screen.getByLabelText("Nome de exibição"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nome" }));

    expect(await screen.findByText("O nome precisa ter de 1 a 80 caracteres.")).toBeInTheDocument();
  });
});

describe("Perfil: foto", () => {
  it("escolher, conferir a prévia e enviar como multipart no campo file", async () => {
    let file: FormDataEntryValue | null = null;
    server.use(
      photoHandler(),
      http.put(`${API}/members/me/photo`, async ({ request }) => {
        file = (await request.formData()).get("file");
        return HttpResponse.json(withPhoto);
      }),
    );
    const { queryClient, container } = openDialog();

    const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File(["x"], "eu.png", { type: "image/png" }));
    await userEvent.click(await screen.findByRole("button", { name: "Usar esta foto" }));

    // O Blob chega de outro "realm" (jsdom → fetch do Node): confere pelo tipo, não por instanceof.
    await waitFor(() => expect((file as Blob | null)?.type).toBe("image/webp"));
    await waitFor(() =>
      expect(queryClient.getQueryData<CurrentMember>(keys.me())?.photoUrl).toBe(PHOTO_URL),
    );
    expect(await screen.findByRole("button", { name: "Trocar foto" })).toBeInTheDocument();
  });

  it("members.photo_too_large aparece perto da foto", async () => {
    server.use(
      http.put(`${API}/members/me/photo`, () =>
        HttpResponse.json({ status: 400, code: "members.photo_too_large" }, { status: 400 }),
      ),
    );
    const { container } = openDialog();

    const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File(["x"], "eu.jpg", { type: "image/jpeg" }));
    await userEvent.click(await screen.findByRole("button", { name: "Usar esta foto" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A foto passou de 1 MB. Tente outra imagem.",
    );
  });

  it("413 sem code vira mensagem de foto grande", async () => {
    server.use(http.put(`${API}/members/me/photo`, () => new HttpResponse(null, { status: 413 })));
    const { container } = openDialog();

    const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File(["x"], "eu.jpg", { type: "image/jpeg" }));
    await userEvent.click(await screen.findByRole("button", { name: "Usar esta foto" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("A foto é grande demais");
  });

  it("remover chama DELETE e volta para as iniciais", async () => {
    const del = vi.fn(() => new HttpResponse(null, { status: 204 }));
    server.use(photoHandler(), http.delete(`${API}/members/me/photo`, del));
    const { queryClient } = openDialog(withPhoto);
    queryClient.setQueryData(keys.members(), [withPhoto, parceiro]);

    await userEvent.click(screen.getByRole("button", { name: "Remover" }));

    await waitFor(() => expect(del).toHaveBeenCalledOnce());
    expect(await screen.findByRole("button", { name: "Escolher foto" })).toBeInTheDocument();
    expect(queryClient.getQueryData<CurrentMember>(keys.me())?.photoUrl).toBeNull();
  });
});

describe("MemberAvatar", () => {
  it("baixa a foto com token pela origem da API e mostra a imagem", async () => {
    let auth: string | null = null;
    server.use(
      http.get(`${API}/members/:id/photo`, ({ request }) => {
        auth = request.headers.get("Authorization");
        return new HttpResponse(new Uint8Array([1]), { headers: { "Content-Type": "image/webp" } });
      }),
    );
    const { container, queryClient } = renderWithApp(<MemberAvatar member={withPhoto} />);
    queryClient.setQueryData(keys.members(), [withPhoto, parceiro]);

    await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
    expect(auth).toBe("Bearer a");
    expect(screen.getByRole("img", { name: "Ana" })).toBeInTheDocument();
  });

  it("sem foto (ou foto que some) mostra as iniciais, sem erro", async () => {
    server.use(photoHandler());
    const ghost = { ...parceiro, photoUrl: "/api/v1/members/m-parceiro/photo?v=x" };
    const { container, queryClient } = renderWithApp(<MemberAvatar member={ghost} />);
    queryClient.setQueryData(keys.members(), [titular, ghost]);

    expect(screen.getByRole("img", { name: "Bruno" })).toHaveTextContent("B");
    await new Promise((r) => setTimeout(r, 50));
    expect(container.querySelector("img")).toBeNull();
  });
});
