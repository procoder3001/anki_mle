"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { emptyAppData, uid, coerceAppData } from "@/lib/app-data";
import {
  findLikelyDuplicate,
  generateCardsFromText,
  similarityHash
} from "@/lib/card-generator";
import { createClient, hasSupabaseConfig } from "@/lib/supabase/client";
import { loadSnapshot, saveSnapshot } from "@/lib/supabase/snapshot";
import { applyActivity, createInitialReviewState, scheduleReview, xpForRating } from "@/lib/srs";
import type {
  AppData,
  Difficulty,
  Flashcard,
  GeneratedCardDraft,
  ReviewRating
} from "@/lib/types";
import { DEFAULT_CATEGORIES } from "@/lib/types";

const STORAGE_KEY = "technical-mastery-data-v1";
const tabs = ["capture", "review", "history", "categories", "challenge"] as const;
type Tab = (typeof tabs)[number];

function splitTags(value: string) {
  return Array.from(
    new Set(
      value
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean)
    )
  );
}

function formatDue(value: string) {
  const date = new Date(value);
  const now = new Date();
  if (date <= now) return "due now";
  const hours = Math.round((date.getTime() - now.getTime()) / (1000 * 60 * 60));
  if (hours < 24) return `in ${Math.max(1, hours)}h`;
  return `in ${Math.round(hours / 24)}d`;
}

function markdownLite(value: string) {
  return value.split("\n").map((line, index) => (
    <span key={`${line}-${index}`}>
      {line}
      <br />
    </span>
  ));
}

export function StudyApp() {
  const [data, setData] = useState<AppData>(emptyAppData);
  const [activeTab, setActiveTab] = useState<Tab>("capture");
  const [activeCategory, setActiveCategory] = useState("All");
  const [syncStatus, setSyncStatus] = useState("Local draft");
  const [userId, setUserId] = useState<string>();
  const hasLoaded = useRef(false);
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    const local = window.localStorage.getItem(STORAGE_KEY);
    if (local) {
      try {
        setData(coerceAppData(JSON.parse(local)));
      } catch {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    }

    async function hydrateCloud() {
      if (!supabase || !hasSupabaseConfig()) {
        hasLoaded.current = true;
        return;
      }

      const {
        data: { user }
      } = await supabase.auth.getUser();
      if (!user) {
        hasLoaded.current = true;
        return;
      }
      setUserId(user.id);

      try {
        const cloud = await loadSnapshot(supabase, user.id);
        if (cloud) {
          setData(cloud);
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cloud));
          setSyncStatus("Synced from cloud");
        } else {
          setSyncStatus("Ready to sync");
        }
      } catch (error) {
        setSyncStatus(error instanceof Error ? error.message : "Cloud sync failed");
      } finally {
        hasLoaded.current = true;
      }
    }

    hydrateCloud();
  }, [supabase]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    if (!hasLoaded.current || !supabase || !userId) return;

    const timeout = window.setTimeout(async () => {
      try {
        await saveSnapshot(supabase, userId, data);
        setSyncStatus("Saved to cloud");
      } catch (error) {
        setSyncStatus(error instanceof Error ? error.message : "Could not save to cloud");
      }
    }, 700);

    return () => window.clearTimeout(timeout);
  }, [data, supabase, userId]);

  const categories = useMemo(() => {
    const fromCards = data.flashcards.map((card) => card.category);
    return ["All", ...Array.from(new Set([...DEFAULT_CATEGORIES, ...fromCards]))];
  }, [data.flashcards]);

  const filteredCards = useMemo(() => {
    if (activeCategory === "All") return data.flashcards;
    return data.flashcards.filter((card) => card.category === activeCategory);
  }, [activeCategory, data.flashcards]);

  const dueCards = useMemo(() => {
    const now = Date.now();
    return filteredCards
      .filter((card) => new Date(card.reviewState.dueAt).getTime() <= now)
      .sort(
        (a, b) =>
          new Date(a.reviewState.dueAt).getTime() - new Date(b.reviewState.dueAt).getTime()
      );
  }, [filteredCards]);

  async function signOut() {
    await supabase?.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div>
          <p className="eyebrow">Private mastery system</p>
          <h1>Technical Mastery</h1>
        </div>

        <div className="level-block">
          <div>
            <span>Level</span>
            <strong>{data.stats.level}</strong>
          </div>
          <div>
            <span>XP</span>
            <strong>{data.stats.xp}</strong>
          </div>
          <div>
            <span>Streak</span>
            <strong>{data.stats.streakDays}d</strong>
          </div>
        </div>

        <label className="field">
          <span>Practice scope</span>
          <select value={activeCategory} onChange={(event) => setActiveCategory(event.target.value)}>
            {categories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>

        <nav className="tab-list" aria-label="Primary">
          {tabs.map((tab) => (
            <button
              key={tab}
              className={activeTab === tab ? "active" : ""}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </nav>

        <div className="sync-box">
          <span>{userId ? "Cloud sync" : "Local mode"}</span>
          <strong>{syncStatus}</strong>
          {supabase ? (
            <button className="link-button" onClick={signOut}>
              Sign out
            </button>
          ) : null}
        </div>
      </aside>

      <section className="main-panel">
        {activeTab === "capture" ? (
          <CapturePanel
            data={data}
            categories={categories.filter((category) => category !== "All")}
            onSave={setData}
          />
        ) : null}
        {activeTab === "review" ? (
          <ReviewPanel
            cards={dueCards}
            totalCards={filteredCards.length}
            activeCategory={activeCategory}
            data={data}
            onChange={setData}
          />
        ) : null}
        {activeTab === "history" ? <HistoryPanel data={data} /> : null}
        {activeTab === "categories" ? <CategoryPanel data={data} /> : null}
        {activeTab === "challenge" ? (
          <ChallengePanel cards={filteredCards} activeCategory={activeCategory} data={data} onChange={setData} />
        ) : null}
      </section>
    </main>
  );
}

function CapturePanel({
  data,
  categories,
  onSave
}: {
  data: AppData;
  categories: string[];
  onSave: (value: AppData) => void;
}) {
  const [rawText, setRawText] = useState("");
  const [category, setCategory] = useState(categories[0] ?? "Machine Learning");
  const [tags, setTags] = useState("");
  const [drafts, setDrafts] = useState<GeneratedCardDraft[]>([]);
  const [duplicate, setDuplicate] = useState<ReturnType<typeof findLikelyDuplicate>>();
  const [isGenerating, setIsGenerating] = useState(false);

  async function generate() {
    const parsedTags = splitTags(tags);
    setDuplicate(findLikelyDuplicate(rawText, data.pasteEntries));
    setIsGenerating(true);

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText, category, tags: parsedTags })
      });

      if (response.ok) {
        const payload = (await response.json()) as { cards?: GeneratedCardDraft[] };
        if (payload.cards?.length) {
          setDrafts(payload.cards);
          return;
        }
      }
    } catch {
      // Fall through to the deterministic local generator.
    } finally {
      setIsGenerating(false);
    }

    setDrafts(generateCardsFromText(rawText, category, parsedTags));
  }

  function updateDraft(index: number, patch: Partial<GeneratedCardDraft>) {
    setDrafts((current) =>
      current.map((draft, draftIndex) => (draftIndex === index ? { ...draft, ...patch } : draft))
    );
  }

  function save() {
    if (!rawText.trim() || !drafts.length) return;
    const pasteId = uid("paste");
    const now = new Date().toISOString();
    const cards: Flashcard[] = drafts.map((draft) => ({
      id: uid("card"),
      question: draft.question.trim(),
      answer: draft.answer.trim(),
      category: draft.category.trim() || category,
      tags: draft.tags,
      difficulty: draft.difficulty,
      createdAt: now,
      sourcePasteId: pasteId,
      reviewState: createInitialReviewState(new Date())
    }));

    onSave({
      ...data,
      flashcards: [...cards, ...data.flashcards],
      pasteEntries: [
        {
          id: pasteId,
          rawText,
          createdAt: now,
          category,
          tags: splitTags(tags),
          cardIds: cards.map((card) => card.id),
          similarityHash: similarityHash(rawText),
          duplicateOf: duplicate?.entry.id,
          duplicateScore: duplicate?.score
        },
        ...data.pasteEntries
      ]
    });

    setRawText("");
    setDrafts([]);
    setDuplicate(undefined);
  }

  return (
    <div className="panel-grid">
      <section className="work-surface">
        <div className="section-heading">
          <p className="eyebrow">Quick capture</p>
          <h2>Paste technical notes and generate flashcards</h2>
        </div>

        <div className="capture-controls">
          <label className="field">
            <span>Category</span>
            <input list="categories" value={category} onChange={(event) => setCategory(event.target.value)} />
            <datalist id="categories">
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </datalist>
          </label>
          <label className="field">
            <span>Tags</span>
            <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="caching, trees" />
          </label>
        </div>

        <textarea
          className="paste-box"
          value={rawText}
          onChange={(event) => setRawText(event.target.value)}
          placeholder="Paste markdown notes, explanations, definitions, lists, or code fences here."
        />

        {duplicate ? (
          <div className="warning">
            Possible duplicate from {new Date(duplicate.entry.createdAt).toLocaleDateString()} (
            {Math.round(duplicate.score * 100)}% similar).
          </div>
        ) : null}

        <div className="button-row">
          <button onClick={generate} disabled={!rawText.trim() || isGenerating}>
            {isGenerating ? "Generating..." : "Generate flashcards"}
          </button>
          <button className="secondary" onClick={save} disabled={!drafts.length}>
            Save {drafts.length || ""} cards
          </button>
        </div>
      </section>

      <section className="draft-list" aria-label="Generated flashcards">
        {drafts.length ? (
          drafts.map((draft, index) => (
            <article className="draft-card" key={`${draft.question}-${index}`}>
              <div className="draft-card-header">
                <span>Card {index + 1}</span>
                <select
                  value={draft.difficulty}
                  onChange={(event) =>
                    updateDraft(index, { difficulty: event.target.value as Difficulty })
                  }
                >
                  <option value="easy">easy</option>
                  <option value="medium">medium</option>
                  <option value="hard">hard</option>
                </select>
              </div>
              <label className="field">
                <span>Question</span>
                <textarea
                  value={draft.question}
                  onChange={(event) => updateDraft(index, { question: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Answer</span>
                <textarea
                  value={draft.answer}
                  onChange={(event) => updateDraft(index, { answer: event.target.value })}
                />
              </label>
            </article>
          ))
        ) : (
          <div className="empty-state">
            <h3>No generated cards yet</h3>
            <p>Paste a note, choose a category, then generate editable card drafts.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function ReviewPanel({
  cards,
  totalCards,
  activeCategory,
  data,
  onChange
}: {
  cards: Flashcard[];
  totalCards: number;
  activeCategory: string;
  data: AppData;
  onChange: (value: AppData) => void;
}) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const startedAt = useRef(Date.now());
  const card = cards[index] ?? cards[0];

  useEffect(() => {
    setIndex(0);
    setRevealed(false);
    startedAt.current = Date.now();
  }, [activeCategory, cards.length]);

  function rate(rating: ReviewRating) {
    if (!card) return;
    const elapsedMs = Date.now() - startedAt.current;
    const xp = xpForRating(rating, elapsedMs);
    const updatedCards = data.flashcards.map((item) =>
      item.id === card.id
        ? { ...item, reviewState: scheduleReview(item.reviewState, rating, new Date()) }
        : item
    );

    onChange({
      ...data,
      flashcards: updatedCards,
      stats: applyActivity(data.stats, xp),
      reviewLogs: [
        {
          id: uid("review"),
          cardId: card.id,
          category: card.category,
          rating,
          reviewedAt: new Date().toISOString(),
          elapsedMs,
          xp
        },
        ...data.reviewLogs
      ].slice(0, 1000)
    });

    setRevealed(false);
    setIndex((current) => Math.min(current, Math.max(0, cards.length - 2)));
    startedAt.current = Date.now();
  }

  if (!card) {
    return (
      <section className="work-surface centered">
        <p className="eyebrow">Review queue</p>
        <h2>No cards due for {activeCategory}</h2>
        <p className="muted">
          You have {totalCards} cards in this scope. Capture more notes or switch categories for more practice.
        </p>
      </section>
    );
  }

  return (
    <section className="review-layout">
      <div className="review-topline">
        <span>{cards.length} due</span>
        <span>{card.category}</span>
        <span>{formatDue(card.reviewState.dueAt)}</span>
      </div>

      <article className="review-card">
        <p className="eyebrow">{card.difficulty} recall</p>
        <h2>{card.question}</h2>
        {revealed ? <div className="answer-block">{markdownLite(card.answer)}</div> : null}
        <div className="tag-row">
          {card.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      </article>

      <div className="button-row review-buttons">
        {!revealed ? (
          <button onClick={() => setRevealed(true)}>Reveal answer</button>
        ) : (
          <>
            <button className="danger" onClick={() => rate("again")}>
              Again
            </button>
            <button className="secondary" onClick={() => rate("hard")}>
              Hard
            </button>
            <button onClick={() => rate("good")}>Good</button>
            <button className="success" onClick={() => rate("easy")}>
              Easy
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function HistoryPanel({ data }: { data: AppData }) {
  const [query, setQuery] = useState("");
  const entries = data.pasteEntries.filter((entry) =>
    `${entry.rawText} ${entry.category} ${entry.tags.join(" ")}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  return (
    <section className="work-surface">
      <div className="section-heading compact">
        <div>
          <p className="eyebrow">Paste history</p>
          <h2>{data.pasteEntries.length} captured entries</h2>
        </div>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search history" />
      </div>

      <div className="history-list">
        {entries.map((entry) => (
          <article className="history-item" key={entry.id}>
            <div>
              <strong>{entry.category}</strong>
              <span>{new Date(entry.createdAt).toLocaleString()}</span>
            </div>
            <p>{entry.rawText.slice(0, 260)}{entry.rawText.length > 260 ? "..." : ""}</p>
            <div className="tag-row">
              <span>{entry.cardIds.length} cards</span>
              {entry.tags.map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
              {entry.duplicateScore ? <span>{Math.round(entry.duplicateScore * 100)}% duplicate</span> : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function CategoryPanel({ data }: { data: AppData }) {
  const rows = Array.from(new Set(data.flashcards.map((card) => card.category))).map((category) => {
    const cards = data.flashcards.filter((card) => card.category === category);
    const logs = data.reviewLogs.filter((log) => log.category === category);
    const correct = logs.filter((log) => log.rating === "good" || log.rating === "easy").length;
    const accuracy = logs.length ? Math.round((correct / logs.length) * 100) : 0;
    const weak = cards.filter((card) => card.reviewState.lapses > 0).length;
    return { category, cards: cards.length, logs: logs.length, accuracy, weak };
  });

  return (
    <section className="work-surface">
      <div className="section-heading">
        <p className="eyebrow">Category mastery</p>
        <h2>Track coverage and weak areas</h2>
      </div>
      <div className="category-grid">
        {rows.map((row) => (
          <article className="metric-card" key={row.category}>
            <h3>{row.category}</h3>
            <div className="metric-row">
              <span>Cards</span>
              <strong>{row.cards}</strong>
            </div>
            <div className="metric-row">
              <span>Reviews</span>
              <strong>{row.logs}</strong>
            </div>
            <div className="metric-row">
              <span>Accuracy</span>
              <strong>{row.accuracy}%</strong>
            </div>
            <div className="mastery-bar">
              <span style={{ width: `${row.accuracy}%` }} />
            </div>
            <p className="muted">{row.weak} cards have lapsed at least once.</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function ChallengePanel({
  cards,
  activeCategory,
  data,
  onChange
}: {
  cards: Flashcard[];
  activeCategory: string;
  data: AppData;
  onChange: (value: AppData) => void;
}) {
  const [running, setRunning] = useState(false);
  const [remaining, setRemaining] = useState(60);
  const [score, setScore] = useState(0);
  const [misses, setMisses] = useState(0);
  const [currentId, setCurrentId] = useState<string>();
  const [revealed, setRevealed] = useState(false);
  const pool = cards.length ? cards : data.flashcards;
  const card = pool.find((item) => item.id === currentId) ?? pool[0];

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      setRemaining((value) => {
        if (value <= 1) {
          setRunning(false);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  function nextCard() {
    if (!pool.length) return;
    const next = pool[Math.floor(Math.random() * pool.length)];
    setCurrentId(next.id);
    setRevealed(false);
  }

  function start() {
    setScore(0);
    setMisses(0);
    setRemaining(60);
    setRunning(true);
    nextCard();
  }

  function mark(correct: boolean) {
    if (!card) return;
    const xp = correct ? 5 : 1;
    if (correct) setScore((value) => value + 1);
    else setMisses((value) => value + 1);

    onChange({
      ...data,
      stats: applyActivity(data.stats, xp),
      reviewLogs: [
        {
          id: uid("challenge"),
          cardId: card.id,
          category: card.category,
          rating: correct ? "good" : "again",
          reviewedAt: new Date().toISOString(),
          elapsedMs: 0,
          xp
        },
        ...data.reviewLogs
      ].slice(0, 1000)
    });
    nextCard();
  }

  return (
    <section className="review-layout">
      <div className="review-topline">
        <span>{activeCategory} boss battle</span>
        <span>{remaining}s</span>
        <span>{score} correct / {misses} missed</span>
      </div>
      {card ? (
        <article className="review-card challenge">
          <p className="eyebrow">{card.category}</p>
          <h2>{card.question}</h2>
          {revealed ? <div className="answer-block">{markdownLite(card.answer)}</div> : null}
        </article>
      ) : (
        <div className="empty-state">
          <h3>No cards available</h3>
          <p>Capture a few notes before starting a challenge.</p>
        </div>
      )}
      <div className="button-row review-buttons">
        {!running ? (
          <button onClick={start} disabled={!pool.length}>
            Start 60s challenge
          </button>
        ) : !revealed ? (
          <button onClick={() => setRevealed(true)}>Reveal</button>
        ) : (
          <>
            <button className="danger" onClick={() => mark(false)}>
              Missed
            </button>
            <button className="success" onClick={() => mark(true)}>
              Correct
            </button>
          </>
        )}
      </div>
    </section>
  );
}
