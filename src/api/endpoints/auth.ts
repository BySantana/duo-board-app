import { api } from "../client";
import type { TokenResponse } from "../types";

export const login = (email: string, password: string) =>
  api<TokenResponse>("/auth/login", { method: "POST", body: { email, password }, auth: false });
