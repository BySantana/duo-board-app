import { api, apiBlob } from "../client";
import type { CurrentMember, Member, UpdateProfileRequest } from "../types";

export const getMembers = () => api<Member[]>("/members");
export const getMe = () => api<CurrentMember>("/members/me");

/** Muda o nome de exibição do membro logado. */
export const updateMe = (body: UpdateProfileRequest) =>
  api<CurrentMember>("/members/me", { method: "PATCH", body });

/** Envia ou troca a foto (multipart, campo `file`). Reduza antes: limite de 1 MB. */
export function uploadMyPhoto(photo: Blob): Promise<CurrentMember> {
  const form = new FormData();
  const ext = photo.type === "image/webp" ? "webp" : photo.type === "image/png" ? "png" : "jpg";
  form.append("file", photo, `foto.${ext}`);
  return api<CurrentMember>("/members/me/photo", { method: "PUT", body: form });
}

export const deleteMyPhoto = () => api<void>("/members/me/photo", { method: "DELETE" });

/** A imagem de um `photoUrl` (relativo à origem da API; exige token, então não serve em `<img src>`). */
export const getPhoto = async (photoUrl: string, signal?: AbortSignal) =>
  (await apiBlob(photoUrl, { fromOrigin: true, signal })).blob;
