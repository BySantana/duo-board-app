import { describe, expect, it } from "vitest";
import {
  addDaysTo,
  formatClock,
  formatDayLong,
  formatDuration,
  formatWeekRange,
  fromLocalInput,
  isMondayDate,
  monthRange,
  parseDuration,
  relativeDay,
  timeAgo,
  today,
  toLocalInput,
  weekEnd,
  weekStart,
  yesterday,
} from "./time";

describe("today() em São Paulo", () => {
  it("ainda é o dia anterior logo depois da meia-noite UTC", () => {
    // 02:30 UTC de 01/12 = 23:30 de 30/11 em SP (UTC-3)
    expect(today(Date.parse("2026-12-01T02:30:00Z"))).toBe("2026-11-30");
  });

  it("vira o dia à meia-noite de SP (03:00 UTC)", () => {
    expect(today(Date.parse("2026-12-01T02:59:59Z"))).toBe("2026-11-30");
    expect(today(Date.parse("2026-12-01T03:00:00Z"))).toBe("2026-12-01");
  });

  it("yesterday() respeita o fuso", () => {
    expect(yesterday(Date.parse("2026-12-01T02:30:00Z"))).toBe("2026-11-29");
  });
});

describe("semana (segunda a domingo)", () => {
  it("domingo 23:30 em SP ainda pertence à semana que começou na segunda anterior", () => {
    // 2026-11-30 02:30 UTC = domingo 29/11 23:30 em SP
    const d = today(Date.parse("2026-11-30T02:30:00Z"));
    expect(d).toBe("2026-11-29");
    expect(weekStart(d)).toBe("2026-11-23");
    expect(weekEnd(d)).toBe("2026-11-29");
  });

  it("segunda é o próprio início", () => {
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
    expect(isMondayDate("2026-11-30")).toBe(true);
    expect(isMondayDate("2026-11-29")).toBe(false);
  });

  it("atravessa mês e ano", () => {
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
    expect(addDaysTo("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("monthRange", () => {
  it("calcula o último dia do mês", () => {
    expect(monthRange(2026, 11)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(monthRange(2028, 2)).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });
});

describe("parseDuration", () => {
  it.each([
    ["45", 45],
    ["45m", 45],
    ["45 min", 45],
    ["1h", 60],
    ["1h30", 90],
    ["1h30m", 90],
    ["1h05", 65],
    ["1:30", 90],
    ["0:45", 45],
    ["1,5h", 90],
    ["1.5h", 90],
    ["2,25h", 135],
    [" 2 h 15 ", 135],
    ["16h", 960],
  ])("%s → %d", (input, expected) => {
    expect(parseDuration(input)).toBe(expected);
  });

  it.each(["", "abc", "0", "0h", "1h75", "1:75", "-5", "h"])("rejeita %j", (input) => {
    expect(parseDuration(input)).toBeNull();
  });
});

describe("formatDuration", () => {
  it.each([
    [45, "45m"],
    [60, "1h"],
    [90, "1h30"],
    [65, "1h05"],
    [480, "8h"],
    [0, "0m"],
  ])("%d → %s", (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });

  it("formatClock", () => {
    expect(formatClock((42 * 60 + 15) * 1000)).toBe("00:42:15");
    expect(formatClock(3_600_000 + 5_000)).toBe("01:00:05");
  });
});

describe("relativeDay e semana", () => {
  // Domingo, 29/11/2026, 15:00 em SP
  const at = Date.parse("2026-11-29T18:00:00Z");

  it.each([
    ["2026-11-29", "hoje"],
    ["2026-11-30", "amanhã"],
    ["2026-11-28", "ontem"],
    ["2026-12-04", "sex"],
    ["2026-12-05", "sáb"],
    ["2026-12-06", "6 dez"],
    ["2026-11-20", "20 nov"],
  ])("%s → %s", (value, expected) => {
    expect(relativeDay(value, at)).toBe(expected);
  });

  it("formatWeekRange", () => {
    expect(formatWeekRange("2026-11-23", "2026-11-29")).toBe("23–29 nov");
    expect(formatWeekRange("2026-11-30", "2026-12-06")).toBe("30 nov – 6 dez");
  });
});

describe("datetime-local em São Paulo", () => {
  it("ida e volta mantêm o instante", () => {
    const iso = "2026-11-03T13:00:00.000Z"; // 10:00 em SP
    expect(toLocalInput(iso)).toBe("2026-11-03T10:00");
    expect(Date.parse(fromLocalInput("2026-11-03T10:00") ?? "")).toBe(Date.parse(iso));
  });
  it("perto da meia-noite UTC continua no dia de SP", () => {
    expect(toLocalInput("2026-12-01T02:30:00Z")).toBe("2026-11-30T23:30");
  });
  it("rejeita valor inválido", () => {
    expect(fromLocalInput("")).toBeNull();
  });
});

describe("timeAgo", () => {
  const now = Date.parse("2026-11-30T15:00:00Z");
  it("escala de minutos a dias", () => {
    expect(timeAgo("2026-11-30T14:59:40Z", now)).toBe("agora");
    expect(timeAgo("2026-11-30T14:55:00Z", now)).toBe("há 5 min");
    expect(timeAgo("2026-11-30T13:00:00Z", now)).toBe("há 2 h");
    expect(timeAgo("2026-11-27T15:00:00Z", now)).toBe("há 3 d");
    expect(timeAgo("2026-11-12T15:00:00Z", now)).toBe("em 12 nov");
  });
});

describe("formatDayLong", () => {
  const at = new Date("2026-12-01T02:30:00Z"); // 30/11 23:30 em SP
  it("hoje e ontem pelo fuso de SP", () => {
    expect(formatDayLong("2026-11-30", at)).toBe("Hoje");
    expect(formatDayLong("2026-11-29", at)).toBe("Ontem");
  });
  it("outros dias com dia da semana", () => {
    expect(formatDayLong("2026-11-24", at)).toBe("Ter, 24 de nov");
  });
});
