import { motion, useReducedMotion } from "motion/react";
import { useMemo } from "react";

const PIECES = 28;

/**
 * Confete curto e discreto nas cores dos dois membros, quando o mês fecha.
 * Com `prefers-reduced-motion`, não aparece.
 */
export function Confetti({ burst }: { burst: number }) {
  const reduced = useReducedMotion();
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        id: `${burst}-${i}`,
        x: (Math.random() - 0.5) * 360,
        y: 140 + Math.random() * 160,
        rotate: (Math.random() - 0.5) * 540,
        delay: Math.random() * 0.15,
        color: i % 2 === 0 ? "var(--member-titular)" : "var(--member-parceiro)",
        round: i % 3 === 0,
      })),
    [burst],
  );
  if (reduced || burst === 0) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-24 z-50 flex justify-center"
    >
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute size-2"
          style={{ background: p.color, borderRadius: p.round ? 9999 : 2 }}
          initial={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
          animate={{ opacity: 0, x: p.x, y: p.y, rotate: p.rotate, scale: 0.6 }}
          transition={{ duration: 1.2, delay: p.delay, ease: [0.2, 0, 0, 1] }}
        />
      ))}
    </div>
  );
}
