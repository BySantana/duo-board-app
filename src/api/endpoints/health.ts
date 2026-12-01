import { HEALTH_URL } from "../client";

/** `true` se a API e o banco estão prontos. Nunca lança. */
export async function checkReady(signal?: AbortSignal): Promise<boolean> {
  try {
    const res = await fetch(HEALTH_URL, { signal });
    return res.ok;
  } catch {
    return false;
  }
}
