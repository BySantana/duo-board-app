import { useReducedMotion } from "motion/react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import type { Member, TimeCategory, TimeReport } from "@/api/types";
import { MemberAvatar, roleColor } from "@/components/common/MemberAvatar";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { useMe, useMembers } from "@/features/auth/hooks";
import { useTaskIndex } from "@/features/tasks/queries";
import { CATEGORIES } from "@/features/time/categories";
import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";

type Row = TimeReport["members"][number];

/** Eu primeiro, sempre na mesma ordem (a cor segue a pessoa, não a posição). */
function useOrdered(report: TimeReport) {
  const me = useMe();
  const members = useMembers();
  const rows = [...report.members].sort((a) => (a.memberId === me.id ? -1 : 1));
  return rows.map((row) => ({
    row,
    member: members.find((m) => m.id === row.memberId),
    isMe: row.memberId === me.id,
  }));
}

const firstName = (row: Row, member: Member | undefined) =>
  (member?.displayName ?? row.displayName).split(" ")[0] ?? row.displayName;

const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

// ------------------------------------------------------------ divisão da dupla

export function SplitPanel({ report }: { report: TimeReport }) {
  const ordered = useOrdered(report);
  // Barra sempre Titular → Parceiro, para a marca de 50% ficar no mesmo lugar para os dois.
  const byRole = [...ordered].sort((a) => (a.member?.role === "Titular" ? -1 : 1));
  const ahead = ordered.find((o) => o.row.deviationFromHalfMinutes > 0);

  return (
    <section
      aria-labelledby="split-h"
      className="space-y-4 rounded-xl border bg-surface p-4 md:p-5"
    >
      <h2 id="split-h" className="font-semibold text-section">
        Divisão da dupla
      </h2>
      <div className="grid grid-cols-2 gap-4">
        {ordered.map(({ row, member, isMe }) => (
          <div key={row.memberId} className="min-w-0 space-y-1">
            <p className="flex items-center gap-2 text-meta text-text-muted">
              <MemberAvatar member={member} size="sm" />
              <span className="truncate">{isMe ? "Você" : firstName(row, member)}</span>
            </p>
            <p className="tabular font-mono font-semibold text-[32px] leading-none md:text-[40px]">
              {formatDuration(row.totalMinutes)}
            </p>
            <p className="tabular text-meta text-text-muted">{pct(row.percentage)}</p>
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <div className="relative flex h-3 gap-0.5 overflow-hidden rounded-full bg-surface-2">
          {report.totalMinutes > 0 &&
            byRole.map(({ row, member }) => (
              <div
                key={row.memberId}
                className={cn("h-full", member ? roleColor[member.role].solid : "bg-border")}
                style={{ width: `${row.percentage}%` }}
              />
            ))}
          <span
            aria-hidden
            className="absolute inset-y-[-2px] left-1/2 w-0.5 -translate-x-1/2 bg-text"
          />
        </div>
        <div className="flex justify-between text-meta text-text-muted" aria-hidden>
          <span>0%</span>
          <span>50%</span>
          <span>100%</span>
        </div>
      </div>

      <p className="text-body">
        {report.totalMinutes === 0
          ? "Nenhuma hora lançada no mês."
          : ahead && ahead.row.deviationFromHalfMinutes >= 1
            ? `${ahead.isMe ? "Você fez" : `${firstName(ahead.row, ahead.member)} fez`} ${formatDuration(
                ahead.row.deviationFromHalfMinutes,
              )} a mais que a metade.`
            : "Divisão exata: metade para cada um."}
        {report.totalMinutes > 0 && (
          <span className="text-text-muted">
            {" "}
            Total da dupla: {formatDuration(report.totalMinutes)}.
          </span>
        )}
      </p>
    </section>
  );
}

// ------------------------------------------------------------ por categoria

export function CategoryChart({ report }: { report: TimeReport }) {
  const reduced = useReducedMotion();
  const ordered = useOrdered(report);
  const config = Object.fromEntries(
    ordered.map(({ row, member, isMe }) => [
      row.memberId,
      {
        label: isMe ? "Você" : firstName(row, member),
        color: member?.role === "Parceiro" ? "var(--member-parceiro)" : "var(--member-titular)",
      },
    ]),
  ) satisfies ChartConfig;

  const used = CATEGORIES.filter((c) =>
    report.members.some((m) => (m.byCategory[c.value] ?? 0) > 0),
  );
  const data = used.map((c) => ({
    category: c.label,
    ...Object.fromEntries(report.members.map((m) => [m.memberId, m.byCategory[c.value] ?? 0])),
  }));

  if (used.length === 0) return null;

  // Marcas em horas redondas (1h, 2h, 4h…), não em frações do maior valor.
  const max = Math.max(
    ...used.map((c) => report.members.reduce((sum, m) => sum + (m.byCategory[c.value] ?? 0), 0)),
  );
  const stepHours = [1, 2, 4, 8, 12, 24, 40].find((h) => max / (h * 60) <= 5) ?? 80;
  const ticks = Array.from(
    { length: Math.ceil(max / (stepHours * 60)) + 1 },
    (_, i) => i * stepHours * 60,
  );

  return (
    <section aria-labelledby="cat-h" className="space-y-3 rounded-xl border bg-surface p-4 md:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="cat-h" className="font-semibold text-section">
          Por categoria
        </h2>
        <ul className="flex gap-3 text-meta text-text-muted">
          {ordered.map(({ row, member, isMe }) => (
            <li key={row.memberId} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn(
                  "size-2.5 rounded-sm",
                  member ? roleColor[member.role].solid : "bg-border",
                )}
              />
              {isMe ? "Você" : firstName(row, member)}
            </li>
          ))}
        </ul>
      </div>
      <ChartContainer
        config={config}
        className="aspect-auto w-full"
        style={{ height: Math.max(120, used.length * 44 + 32) }}
        aria-hidden
      >
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 8, top: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" strokeOpacity={0.6} />
          <XAxis
            type="number"
            ticks={ticks}
            domain={[0, ticks.at(-1) ?? "auto"]}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => formatDuration(v)}
            className="text-meta"
          />
          <YAxis
            type="category"
            dataKey="category"
            tickLine={false}
            axisLine={false}
            width={104}
            className="text-meta"
          />
          <ChartTooltip
            cursor={{ fill: "var(--surface-2)" }}
            content={
              <ChartTooltipContent
                formatter={(value, name) => (
                  <div className="flex w-full items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-1.5 text-text-muted">
                      <span
                        className="size-2.5 rounded-sm"
                        style={{ background: `var(--color-${String(name)})` }}
                      />
                      {config[String(name)]?.label}
                    </span>
                    <span className="tabular font-medium text-text">
                      {formatDuration(Number(value))}
                    </span>
                  </div>
                )}
              />
            }
          />
          {ordered.map(({ row }, i) => (
            <Bar
              key={row.memberId}
              dataKey={row.memberId}
              stackId="members"
              fill={`var(--color-${row.memberId})`}
              stroke="var(--surface)"
              strokeWidth={2}
              barSize={20}
              radius={i === ordered.length - 1 ? [0, 4, 4, 0] : 0}
              isAnimationActive={!reduced}
            />
          ))}
        </BarChart>
      </ChartContainer>

      {/* Equivalente textual do gráfico (leitor de tela e quem prefere números). */}
      <details className="text-body">
        <summary className="cursor-pointer text-meta text-text-muted">Ver como tabela</summary>
        <CategoryTable report={report} ordered={ordered} used={used.map((c) => c.value)} />
      </details>
    </section>
  );
}

function CategoryTable({
  report,
  ordered,
  used,
}: {
  report: TimeReport;
  ordered: ReturnType<typeof useOrdered>;
  used: TimeCategory[];
}) {
  return (
    <table className="mt-2 w-full text-left">
      <caption className="sr-only">Horas por categoria e membro</caption>
      <thead className="text-meta text-text-muted">
        <tr>
          <th className="py-1 font-medium">Categoria</th>
          {ordered.map(({ row, member, isMe }) => (
            <th key={row.memberId} className="py-1 text-right font-medium">
              {isMe ? "Você" : firstName(row, member)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {used.map((c) => (
          <tr key={c} className="border-t">
            <td className="py-1">{CATEGORIES.find((x) => x.value === c)?.label}</td>
            {ordered.map(({ row }) => (
              <td key={row.memberId} className="tabular py-1 text-right">
                {formatDuration(
                  report.members.find((m) => m.memberId === row.memberId)?.byCategory[c] ?? 0,
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ------------------------------------------------------------ por tarefa

export function TaskTable({ report }: { report: TimeReport }) {
  const ordered = useOrdered(report);
  const tasks = useTaskIndex();
  if (report.tasks.length === 0) return null;

  return (
    <section aria-labelledby="task-h" className="space-y-3 rounded-xl border bg-surface p-4 md:p-5">
      <h2 id="task-h" className="font-semibold text-section">
        Por tarefa
      </h2>
      <div>
        <table className="w-full table-fixed text-left text-body">
          <thead className="text-meta text-text-muted">
            <tr>
              <th className="py-2 pr-2 font-medium">Tarefa</th>
              <th className="w-16 py-2 text-right font-medium md:w-20">Total</th>
              <th className="w-20 py-2 pl-3 font-medium md:w-48">
                <span className="sr-only">Divisão</span>
                <span aria-hidden>Divisão</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {report.tasks.map((t) => {
              const title =
                t.taskId === null
                  ? "Sem tarefa"
                  : (tasks.get(t.taskId)?.title ?? "Tarefa excluída");
              const muted = t.taskId === null || !tasks.get(t.taskId ?? "");
              return (
                <tr key={t.taskId ?? "none"} className="border-t">
                  <td
                    className={cn("max-w-0 truncate py-2 pr-2", muted && "text-text-muted italic")}
                  >
                    {title}
                  </td>
                  <td className="tabular py-2 text-right">{formatDuration(t.totalMinutes)}</td>
                  <td className="py-2 pl-3">
                    <div
                      className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-surface-2"
                      role="img"
                      aria-label={ordered
                        .map(
                          ({ row, member, isMe }) =>
                            `${isMe ? "Você" : firstName(row, member)}: ${formatDuration(
                              t.byMember[row.memberId] ?? 0,
                            )}`,
                        )
                        .join(", ")}
                    >
                      {ordered.map(({ row, member }) => {
                        const minutes = t.byMember[row.memberId] ?? 0;
                        if (!minutes) return null;
                        return (
                          <div
                            key={row.memberId}
                            className={cn(member ? roleColor[member.role].solid : "bg-border")}
                            style={{ width: `${(minutes / t.totalMinutes) * 100}%` }}
                            title={`${firstName(row, member)}: ${formatDuration(minutes)}`}
                          />
                        );
                      })}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
