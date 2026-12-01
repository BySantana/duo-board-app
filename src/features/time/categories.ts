import {
  CalendarRange,
  Code,
  Ellipsis,
  LifeBuoy,
  type LucideIcon,
  ScanEye,
  Users,
} from "lucide-react";
import type { TimeCategory } from "@/api/types";

export interface CategoryInfo {
  value: TimeCategory;
  label: string;
  short: string;
  icon: LucideIcon;
}

export const CATEGORIES: CategoryInfo[] = [
  { value: "Development", label: "Desenvolvimento", short: "Dev", icon: Code },
  { value: "Meeting", label: "Reunião", short: "Reunião", icon: Users },
  { value: "Review", label: "Review", short: "Review", icon: ScanEye },
  { value: "Support", label: "Suporte", short: "Suporte", icon: LifeBuoy },
  { value: "Planning", label: "Planejamento", short: "Planej.", icon: CalendarRange },
  { value: "Other", label: "Outro", short: "Outro", icon: Ellipsis },
];

export const CATEGORY: Record<TimeCategory, CategoryInfo> = Object.fromEntries(
  CATEGORIES.map((c) => [c.value, c]),
) as Record<TimeCategory, CategoryInfo>;

const LAST_KEY = "duoboard.lastCategory";

export function lastCategory(): TimeCategory {
  try {
    const value = localStorage.getItem(LAST_KEY);
    if (value && value in CATEGORY) return value as TimeCategory;
  } catch {
    // sem storage
  }
  return "Development";
}

export function rememberCategory(category: TimeCategory) {
  try {
    localStorage.setItem(LAST_KEY, category);
  } catch {
    // sem storage
  }
}
