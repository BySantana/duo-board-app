import { z } from "zod";
import { fromLocalInput, parseDuration } from "@/lib/time";

export const titleSchema = z.string().trim().min(1, "Dê um título").max(120, "Até 120 caracteres");
export const durationSchema = z.string().refine((v) => {
  const m = parseDuration(v);
  return m !== null && m <= 960;
}, "De 1 min a 16h (ex.: 45, 1h30)");
export const heldAtSchema = z
  .string()
  .refine((v) => fromLocalInput(v) !== null, "Informe data e hora")
  .refine(
    (v) => Date.parse(fromLocalInput(v) ?? "") <= Date.now() + 60_000,
    "A reunião não pode estar no futuro",
  );
export const summarySchema = z.string().max(4000, "Até 4000 caracteres");
