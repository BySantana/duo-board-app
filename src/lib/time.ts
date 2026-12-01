import { TZDate } from "@date-fns/tz";
import { addDays, format, isMonday, parseISO, startOfWeek } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { DateOnly } from "@/api/types";

/** Fuso fixo do app. "Hoje", "semana" e "mês" são sempre calculados aqui. */
export const TZ = "America/Sao_Paulo";

type Clock = Date | number;

/** Instante atual (ou `at`) visto no fuso de São Paulo. */
export function nowSP(at: Clock = Date.now()): TZDate {
  return new TZDate(typeof at === "number" ? at : at.getTime(), TZ);
}

/** Converte `yyyy-MM-dd` em uma data à meia-noite de São Paulo. */
export function fromDateOnly(value: DateOnly): TZDate {
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) throw new Error(`DateOnly inválido: ${value}`);
  return new TZDate(y, m - 1, d, TZ);
}

export function toDateOnly(date: Date): DateOnly {
  return format(date instanceof TZDate ? date : new TZDate(date.getTime(), TZ), "yyyy-MM-dd");
}

/** Data de hoje em São Paulo, `yyyy-MM-dd`. */
export function today(at: Clock = Date.now()): DateOnly {
  return format(nowSP(at), "yyyy-MM-dd");
}

export function yesterday(at: Clock = Date.now()): DateOnly {
  return addDaysTo(today(at), -1);
}

export function addDaysTo(value: DateOnly, days: number): DateOnly {
  return format(addDays(fromDateOnly(value), days), "yyyy-MM-dd");
}

/** Segunda-feira da semana de `value` (padrão: hoje em SP). */
export function weekStart(value: DateOnly = today()): DateOnly {
  return format(startOfWeek(fromDateOnly(value), { weekStartsOn: 1 }), "yyyy-MM-dd");
}

export function weekEnd(value: DateOnly = today()): DateOnly {
  return addDaysTo(weekStart(value), 6);
}

export function isMondayDate(value: DateOnly): boolean {
  return isMonday(fromDateOnly(value));
}

export function monthOf(value: DateOnly): { year: number; month: number } {
  const [y, m] = value.split("-").map(Number);
  return { year: y ?? 0, month: m ?? 0 };
}

export function monthRange(year: number, month: number): { from: DateOnly; to: DateOnly } {
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = new TZDate(year, month, 0, TZ).getDate();
  return { from, to: `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}` };
}

export function monthName(month: number): string {
  return format(new TZDate(2026, month - 1, 1, TZ), "MMMM", { locale: ptBR });
}

export function isFutureDate(value: DateOnly, at: Clock = Date.now()): boolean {
  return value > today(at);
}

/** Formata um instante ISO em São Paulo. */
export function formatInstant(value: string, pattern = "dd/MM HH:mm"): string {
  return format(new TZDate(parseISO(value).getTime(), TZ), pattern, { locale: ptBR });
}

/** "1h30", "45m", "8h". Nunca "90 minutos" nem "1.5h". */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, "0")}`;
}

/** Cronômetro `HH:MM:SS` a partir de milissegundos. */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hh = String(Math.floor(s / 3600)).padStart(2, "0");
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

/**
 * Converte texto digitado em minutos inteiros.
 * Aceita `45`, `45m`, `1h`, `1h30`, `1h30m`, `1:30`, `1,5h`, `1.5h`, `2 h 15`.
 * Retorna `null` se não reconhecer ou se der zero.
 */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, "");
  if (!s) return null;

  let minutes: number | null = null;

  const plain = s.match(/^(\d+)(?:m|min)?$/);
  const clock = s.match(/^(\d+):([0-5]\d)$/);
  const decimal = s.match(/^(\d+)[.,](\d+)h$/);
  const hours = s.match(/^(\d+)h(?:(\d{1,2})(?:m|min)?)?$/);

  if (plain) {
    minutes = Number(plain[1]);
  } else if (clock) {
    minutes = Number(clock[1]) * 60 + Number(clock[2]);
  } else if (decimal) {
    minutes = Math.round(Number(`${decimal[1]}.${decimal[2]}`) * 60);
  } else if (hours) {
    const extra = hours[2] ? Number(hours[2]) : 0;
    if (extra >= 60) return null;
    minutes = Number(hours[1]) * 60 + extra;
  }

  return minutes && minutes > 0 ? minutes : null;
}

/** Dias de `from` até `to` (ambos `yyyy-MM-dd`). Negativo se `to` é antes. */
export function daysBetween(from: DateOnly, to: DateOnly): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const a = Date.UTC(fy ?? 0, (fm ?? 1) - 1, fd ?? 1);
  const b = Date.UTC(ty ?? 0, (tm ?? 1) - 1, td ?? 1);
  return Math.round((b - a) / 86_400_000);
}

const WEEKDAY_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/**
 * "hoje", "amanhã", "ontem", "sex" (até 6 dias à frente) ou "12 dez".
 * Para prazos e datas curtas (DateChip).
 */
export function relativeDay(value: DateOnly, at: Clock = Date.now()): string {
  const diff = daysBetween(today(at), value);
  if (diff === 0) return "hoje";
  if (diff === 1) return "amanhã";
  if (diff === -1) return "ontem";
  const date = fromDateOnly(value);
  if (diff > 1 && diff <= 6) return WEEKDAY_SHORT[date.getDay()] ?? "";
  return format(date, "d MMM", { locale: ptBR }).replace(".", "");
}

/** Saudação pelo horário de São Paulo. */
export function greeting(at: Clock = Date.now()): string {
  const hour = nowSP(at).getHours();
  if (hour < 5) return "Boa noite";
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

/** "23–29 nov" ou "30 nov – 6 dez". */
export function formatWeekRange(start: DateOnly, end: DateOnly): string {
  const a = fromDateOnly(start);
  const b = fromDateOnly(end);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return sameMonth
    ? `${format(a, "d")}–${format(b, "d MMM", { locale: ptBR })}`
    : `${format(a, "d MMM", { locale: ptBR })} – ${format(b, "d MMM", { locale: ptBR })}`;
}

/** Instante ISO → valor de `<input type="datetime-local">` (`yyyy-MM-ddTHH:mm`) em São Paulo. */
export function toLocalInput(value: string | number): string {
  const ms = typeof value === "number" ? value : parseISO(value).getTime();
  return format(new TZDate(ms, TZ), "yyyy-MM-dd'T'HH:mm");
}

/** Valor de `datetime-local` lido em São Paulo → ISO com offset (`…-03:00`). `null` se inválido. */
export function fromLocalInput(value: string): string | null {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  return new TZDate(y, mo - 1, d, h, mi, TZ).toISOString();
}

/** "agora", "há 5 min", "há 2 h", "há 3 d" ou "em 12 nov". */
export function timeAgo(value: string, at: Clock = Date.now()): string {
  const now = typeof at === "number" ? at : at.getTime();
  const diff = Math.max(0, now - parseISO(value).getTime());
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `há ${d} d`;
  return `em ${formatInstant(value, "d MMM").replace(".", "")}`;
}

/** "Hoje", "Ontem" ou "Seg, 24 de nov" — rótulo de navegação por dia. */
export function formatDayLong(value: DateOnly, at: Clock = Date.now()): string {
  const diff = daysBetween(today(at), value);
  if (diff === 0) return "Hoje";
  if (diff === -1) return "Ontem";
  const date = fromDateOnly(value);
  const day = WEEKDAY_SHORT[date.getDay()] ?? "";
  const weekday = day.charAt(0).toUpperCase() + day.slice(1);
  return `${weekday}, ${format(date, "d 'de' MMM", { locale: ptBR }).replace(".", "")}`;
}
