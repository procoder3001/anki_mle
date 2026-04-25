import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

const GenerateRequest = z.object({
  rawText: z.string().min(1),
  category: z.string().min(1),
  tags: z.array(z.string()).default([])
});

const CardSchema = z.object({
  question: z.string(),
  answer: z.string(),
  category: z.string(),
  tags: z.array(z.string()),
  difficulty: z.enum(["easy", "medium", "hard"])
});

const GeneratedCardsSchema = z.object({
  cards: z.array(CardSchema)
});

export async function POST(request: NextRequest) {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "OPENAI_API_KEY is not configured." }, { status: 501 });
  }

  const body = GenerateRequest.safeParse(await request.json());
  if (!body.success) {
    return NextResponse.json({ error: "Invalid generation request." }, { status: 400 });
  }

  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const { rawText, category, tags } = body.data;

  try {
    const response = await openai.responses.parse({
      model: process.env.OPENAI_FLASHCARD_MODEL ?? "gpt-4.1-mini",
      input: [
        {
          role: "system",
          content:
            "Generate concise, technically accurate active-recall flashcards from pasted study notes. Prefer questions that test understanding, tradeoffs, implementation details, and failure modes. Keep answers self-contained. Return JSON only through the provided schema."
        },
        {
          role: "user",
          content: JSON.stringify({
            category,
            tags,
            note: rawText
          })
        }
      ],
      text: {
        format: zodTextFormat(GeneratedCardsSchema, "generated_flashcards")
      }
    });

    return NextResponse.json(response.output_parsed);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Flashcard generation failed." },
      { status: 502 }
    );
  }
}
