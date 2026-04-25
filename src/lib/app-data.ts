import type { AppData } from "./types";

export const emptyAppData: AppData = {
  flashcards: [],
  pasteEntries: [],
  reviewLogs: [],
  stats: {
    xp: 0,
    level: 1,
    streakDays: 0,
    reviewsToday: 0
  }
};

export function uid(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export function coerceAppData(value: unknown): AppData {
  const candidate = value as Partial<AppData> | undefined;
  return {
    flashcards: Array.isArray(candidate?.flashcards) ? candidate.flashcards : [],
    pasteEntries: Array.isArray(candidate?.pasteEntries) ? candidate.pasteEntries : [],
    reviewLogs: Array.isArray(candidate?.reviewLogs) ? candidate.reviewLogs : [],
    stats: {
      ...emptyAppData.stats,
      ...(candidate?.stats ?? {})
    }
  };
}
