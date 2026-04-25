import type { ReviewRating, ReviewState, UserStats } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function createInitialReviewState(now = new Date()): ReviewState {
  return {
    dueAt: now.toISOString(),
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    lapses: 0
  };
}

export function scheduleReview(
  current: ReviewState,
  rating: ReviewRating,
  reviewedAt = new Date()
): ReviewState {
  const easeDelta: Record<ReviewRating, number> = {
    again: -0.25,
    hard: -0.15,
    good: 0,
    easy: 0.15
  };

  const easeFactor = Math.max(1.3, current.easeFactor + easeDelta[rating]);
  let intervalDays = current.intervalDays;
  let repetitions = current.repetitions;
  let lapses = current.lapses;

  if (rating === "again") {
    intervalDays = 5 / (24 * 60);
    repetitions = 0;
    lapses += 1;
  } else if (rating === "hard") {
    intervalDays = Math.max(1, current.intervalDays * 1.2 || 1);
    repetitions += 1;
  } else if (rating === "good") {
    if (current.repetitions === 0) intervalDays = 1;
    else if (current.repetitions === 1) intervalDays = 3;
    else intervalDays = Math.max(1, current.intervalDays * easeFactor);
    repetitions += 1;
  } else {
    if (current.repetitions === 0) intervalDays = 4;
    else intervalDays = Math.max(2, current.intervalDays * easeFactor * 1.4);
    repetitions += 1;
  }

  return {
    dueAt: new Date(reviewedAt.getTime() + intervalDays * DAY_MS).toISOString(),
    lastReviewedAt: reviewedAt.toISOString(),
    intervalDays: Number(intervalDays.toFixed(3)),
    easeFactor: Number(easeFactor.toFixed(2)),
    repetitions,
    lapses
  };
}

export function xpForRating(rating: ReviewRating, elapsedMs: number) {
  const base = rating === "again" ? 2 : rating === "hard" ? 6 : rating === "good" ? 10 : 14;
  const speedBonus = elapsedMs < 8000 && rating !== "again" ? 3 : 0;
  return base + speedBonus;
}

export function applyActivity(stats: UserStats, xp: number, now = new Date()): UserStats {
  const today = now.toISOString().slice(0, 10);
  const previous = stats.lastActivityDate;
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const streakDays =
    previous === today ? stats.streakDays : previous === yesterday ? stats.streakDays + 1 : 1;
  const nextXp = stats.xp + xp;

  return {
    xp: nextXp,
    level: Math.max(1, Math.floor(Math.sqrt(nextXp / 120)) + 1),
    streakDays,
    lastActivityDate: today,
    reviewsToday: previous === today ? stats.reviewsToday + 1 : 1
  };
}
