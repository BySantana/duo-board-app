import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

interface LogoProps {
  size?: number;
  /** O ícone "respira" (tela de cold start). */
  breathing?: boolean;
  className?: string;
}

/** Ícone do app (gerado de branding/icon.png; o PNG de 192 já está no precache do PWA). */
export function Logo({ size = 32, breathing = false, className }: LogoProps) {
  const reduced = useReducedMotion();
  const animate = breathing && !reduced;

  return (
    <motion.img
      src="/pwa-192x192.png"
      alt=""
      aria-hidden
      width={size}
      height={size}
      draggable={false}
      decoding="async"
      className={cn("inline-block shrink-0 select-none", className)}
      style={{ width: size, height: size }}
      animate={animate ? { scale: [1, 0.94, 1], opacity: [1, 0.8, 1] } : undefined}
      transition={animate ? { duration: 2.4, repeat: Infinity, ease: "easeInOut" } : undefined}
    />
  );
}
