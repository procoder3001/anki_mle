import type { GeneratedCardDraft, PasteEntry } from "./types";

function uniq(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

export function normalizeText(input: string) {
  return input
    .toLowerCase()
    .replace(/```[\s\S]*?```/g, " code block ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function similarityHash(input: string) {
  const text = normalizeText(input);
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 33) ^ text.charCodeAt(index);
  }
  return (hash >>> 0).toString(16);
}

function shingles(text: string) {
  const tokens = normalizeText(text).split(" ").filter(Boolean);
  if (tokens.length <= 4) return new Set(tokens);
  const grams = new Set<string>();
  for (let index = 0; index <= tokens.length - 4; index += 1) {
    grams.add(tokens.slice(index, index + 4).join(" "));
  }
  return grams;
}

export function textSimilarity(a: string, b: string) {
  const left = shingles(a);
  const right = shingles(b);
  if (!left.size || !right.size) return 0;
  let overlap = 0;
  left.forEach((gram) => {
    if (right.has(gram)) overlap += 1;
  });
  return overlap / (left.size + right.size - overlap);
}

export function findLikelyDuplicate(rawText: string, entries: PasteEntry[]) {
  const hash = similarityHash(rawText);
  let best: { entry: PasteEntry; score: number } | undefined;

  entries.forEach((entry) => {
    const score = entry.similarityHash === hash ? 1 : textSimilarity(rawText, entry.rawText);
    if (!best || score > best.score) best = { entry, score };
  });

  return best && best.score >= 0.72 ? best : undefined;
}

function sentenceCase(text: string) {
  const trimmed = text.trim().replace(/\s+/g, " ");
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function generateCardsFromText(
  rawText: string,
  category: string,
  tags: string[]
): GeneratedCardDraft[] {
  const cleaned = rawText.trim();
  if (!cleaned) return [];

  const drafts: GeneratedCardDraft[] = [];
  const codeBlocks = Array.from(cleaned.matchAll(/```([\s\S]*?)```/g)).map((match) =>
    match[1].trim()
  );
  const withoutCode = cleaned.replace(/```[\s\S]*?```/g, "");
  const lines = withoutCode
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  let currentHeading = category;

  for (const line of lines) {
    const heading = line.match(/^#{1,4}\s+(.+)/);
    if (heading) {
      currentHeading = sentenceCase(heading[1]);
      continue;
    }

    const definition = line.match(/^[-*]?\s*`?([^:`]+?)`?\s*:\s+(.{12,})$/);
    if (definition) {
      drafts.push({
        question: `What is ${definition[1].trim()}?`,
        answer: sentenceCase(definition[2]),
        category,
        tags: uniq([...tags, currentHeading]),
        difficulty: "medium"
      });
      continue;
    }

    const causal = line.match(/^(.{8,80}?)\s+(?:is|are|means|refers to)\s+(.{16,})$/i);
    if (causal) {
      drafts.push({
        question: `Explain ${causal[1].trim()}.`,
        answer: sentenceCase(causal[2]),
        category,
        tags: uniq([...tags, currentHeading]),
        difficulty: "medium"
      });
      continue;
    }

    const bullet = line.match(/^[-*]\s+(.{18,})$/);
    if (bullet) {
      drafts.push({
        question: `What should you remember about ${currentHeading}?`,
        answer: sentenceCase(bullet[1]),
        category,
        tags: uniq([...tags, currentHeading]),
        difficulty: "easy"
      });
    }
  }

  const paragraphs = withoutCode
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 80);

  paragraphs.slice(0, 6).forEach((paragraph) => {
    if (drafts.length >= 12) return;
    const firstSentence = paragraph.split(/(?<=[.!?])\s+/)[0] ?? paragraph;
    drafts.push({
      question: `What is the key idea in: "${firstSentence.slice(0, 90)}${firstSentence.length > 90 ? "..." : ""}"?`,
      answer: paragraph,
      category,
      tags: uniq(tags),
      difficulty: paragraph.length > 350 ? "hard" : "medium"
    });
  });

  codeBlocks.slice(0, 4).forEach((block) => {
    drafts.push({
      question: "What concept or behavior does this code demonstrate?",
      answer: `\`\`\`\n${block}\n\`\`\``,
      category,
      tags: uniq([...tags, "code"]),
      difficulty: "hard"
    });
  });

  if (!drafts.length) {
    drafts.push({
      question: "What is the main takeaway from this note?",
      answer: cleaned,
      category,
      tags: uniq(tags),
      difficulty: "medium"
    });
  }

  return drafts.slice(0, 12);
}
