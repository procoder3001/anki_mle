export type Difficulty = "easy" | "medium" | "hard";
export type ReviewRating = "again" | "hard" | "good" | "easy";

export type ReviewState = {
  dueAt: string;
  lastReviewedAt?: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  lapses: number;
};

export type Flashcard = {
  id: string;
  question: string;
  answer: string;
  category: string;
  tags: string[];
  difficulty: Difficulty;
  createdAt: string;
  sourcePasteId: string;
  reviewState: ReviewState;
};

export type PasteEntry = {
  id: string;
  rawText: string;
  createdAt: string;
  category: string;
  tags: string[];
  cardIds: string[];
  similarityHash: string;
  duplicateOf?: string;
  duplicateScore?: number;
};

export type ReviewLog = {
  id: string;
  cardId: string;
  category: string;
  rating: ReviewRating;
  reviewedAt: string;
  elapsedMs: number;
  xp: number;
};

export type UserStats = {
  xp: number;
  level: number;
  streakDays: number;
  lastActivityDate?: string;
  reviewsToday: number;
};

export type AppData = {
  flashcards: Flashcard[];
  pasteEntries: PasteEntry[];
  reviewLogs: ReviewLog[];
  stats: UserStats;
};

export type GeneratedCardDraft = {
  question: string;
  answer: string;
  category: string;
  tags: string[];
  difficulty: Difficulty;
};

export const DEFAULT_CATEGORIES = [
  "Machine Learning",
  "DSA",
  "System Design",
  "Data Engineering",
  "Software Engineering"
];
