import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { DateOnly, TimeEntry } from "@/api/types";
import { Duration } from "@/components/common/Duration";
import { MemberAvatar, roleColor } from "@/components/common/MemberAvatar";
import { useMe, useMembers } from "@/features/auth/hooks";
import { addDaysTo, formatDuration, fromDateOnly, today } from "@/lib/time";
import { cn } from "@/lib/utils";

/** Totais dos dois membros no período, com barra dividida nas duas cores. */
export function MemberTotals({ entries }: { entries: TimeEntry[] }) {
  const me = useMe();
  const members = [...useMembers()].sort((a) => (a.id === me.id ? -1 : 1));
  const totals = members.map((m) => ({
    member: m,
    minutes: entries.filter((e) => e.memberId === m.id).reduce((s, e) => s + e.durationMinutes, 0),
  }));
  const sum = totals.reduce((s, t) => s + t.minutes, 0);

  return (
    <div className="space-y-3 rounded-xl border bg-surface p-4">
      <div className="grid grid-cols-2 gap-4">
        {totals.map(({ member, minutes }) => (
          <div key={member.id} className="flex items-center gap-3">
            <MemberAvatar member={member} />
            <div>
              <p className="text-meta text-text-muted">
                {member.id === me.id ? "Você" : member.displayName}
              </p>
              <Duration minutes={minutes} className="font-semibold text-section" />
            </div>
          </div>
        ))}
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        {sum > 0 &&
          totals.map(({ member, minutes }) => (
            <div
              key={member.id}
              className={cn(
                "h-full transition-[width] duration-[320ms]",
                roleColor[member.role].solid,
              )}
              style={{ width: `${(minutes / sum) * 100}%` }}
            />
          ))}
      </div>
    </div>
  );
}

/** Mini-gráfico de barras empilhadas por dia (segunda a domingo) nas cores dos membros. */
export function WeekBars({ weekStart, entries }: { weekStart: DateOnly; entries: TimeEntry[] }) {
  const members = useMembers();
  const days = Array.from({ length: 7 }, (_, i) => addDaysTo(weekStart, i));
  const data = days.map((date) => ({
    date,
    byMember: members.map((m) => ({
      member: m,
      minutes: entries
        .filter((e) => e.date === date && e.memberId === m.id)
        .reduce((s, e) => s + e.durationMinutes, 0),
    })),
  }));
  const max = Math.max(60, ...data.map((d) => d.byMember.reduce((s, b) => s + b.minutes, 0)));

  return (
    <figure className="rounded-xl border bg-surface p-4">
      <div className="flex h-28 items-end gap-2" aria-hidden>
        {data.map((d) => (
          <div key={d.date} className="flex h-full flex-1 flex-col items-center gap-1">
            <div className="flex w-full max-w-10 flex-1 flex-col-reverse overflow-hidden rounded-md bg-surface-2">
              {d.byMember.map((b) => (
                <div
                  key={b.member.id}
                  className={cn(
                    "w-full transition-[height] duration-[320ms]",
                    roleColor[b.member.role].solid,
                  )}
                  style={{ height: `${(b.minutes / max) * 100}%` }}
                />
              ))}
            </div>
            <span
              className={cn(
                "text-[11px] text-text-muted capitalize",
                d.date === today() && "font-medium text-text",
              )}
            >
              {format(fromDateOnly(d.date), "EEEEEE", { locale: ptBR })}
            </span>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>Horas por dia na semana</caption>
          <thead>
            <tr>
              <th>Dia</th>
              {members.map((m) => (
                <th key={m.id}>{m.displayName}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.date}>
                <td>{format(fromDateOnly(d.date), "EEEE", { locale: ptBR })}</td>
                {d.byMember.map((b) => (
                  <td key={b.member.id}>{formatDuration(b.minutes)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
