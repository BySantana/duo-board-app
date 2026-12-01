import { api } from "../client";
import type { MyWeek } from "../types";

export const getMyWeek = () => api<MyWeek>("/me/week");
