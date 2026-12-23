import { ENV } from "./_core/env";
import { invokeLLM } from "./_core/llm";
import { runMeteredAi } from "./routers/liv";
import { writingBudget, type BookTemplate, type Child } from "../shared/bookTemplates";

/** AI writing help needs a key; without one, books use their template's own words. */
export function aiWritingAvailable() {
  return Boolean(ENV.openaiApiKey);
}

const MAX_PAGE_TEXT = 600;

/** The AI's answer, if it is exactly `expected` non-empty, short page texts; otherwise null. */
export function parseRewrite(content: string, expected: number): string[] | null {
  try {
    const parsed = JSON.parse(content) as { pages?: unknown };
    if (!Array.isArray(parsed.pages) || parsed.pages.length !== expected) return null;
    const pages = parsed.pages.map(value => typeof value === "string" ? value.trim() : "");
    return pages.every(text => text.length > 0 && text.length <= MAX_PAGE_TEXT) ? pages : null;
  } catch {
    return null;
  }
}

/**
 * Asks the AI to rewrite the pages' words for this child, in the template's voice.
 * Sends only words: the child's name, age and look, the parent's notes and the
 * current page texts. Never images, file names or storage details.
 * Any failure returns the texts unchanged, so a book is never left blank.
 */
export async function rewriteWithAi(ownerId: number, template: BookTemplate, child: Child, texts: string[], notes: string): Promise<{ texts: string[]; aiWritten: boolean }> {
  if (!aiWritingAvailable() || texts.length === 0) return { texts, aiWritten: false };
  try {
    const budget = writingBudget(texts.length);
    const rewritten = await runMeteredAi(ownerId, "final polish", { model: "gpt-5-mini", maxCompletionTokens: budget, requestUnits: 1 }, async () => {
      const response = await invokeLLM({
        model: "gpt-5-mini",
        maxTokens: budget,
        messages: [
          { role: "system", content: "You write warm, original, age-appropriate words for personalised children's books. Keep each page short enough to read aloud (one to three sentences). Never invent medical, religious or sensitive facts, never describe what is in photos, and never mention AI. Return only the requested JSON." },
          { role: "user", content: [
            `Book: "${template.title}". Voice: ${template.voice}.`,
            `Main character: ${child.name}${child.age != null ? `, age ${child.age}` : ""}${child.look ? `, look: ${child.look}` : ""}. Pronouns: ${child.audience === "girl" ? "she/her" : child.audience === "boy" ? "he/him" : "they/them"}.`,
            `Parent's notes (use them if they fit): ${notes.trim() || "none"}.`,
            `Rewrite each of these ${texts.length} pages for this child, keeping the same order and story, one entry per page:`,
            JSON.stringify(texts),
          ].join("\n") },
        ],
        responseFormat: { type: "json_schema", json_schema: { name: "book_pages", strict: true, schema: { type: "object", properties: { pages: { type: "array", items: { type: "string" }, minItems: texts.length, maxItems: texts.length } }, required: ["pages"], additionalProperties: false } } },
      });
      const content = response.choices[0]?.message.content;
      return { result: typeof content === "string" ? parseRewrite(content, texts.length) : null, usage: response.usage };
    });
    return rewritten ? { texts: rewritten, aiWritten: true } : { texts, aiWritten: false };
  } catch (error) {
    console.warn("[BookWriter] using the template's words:", error instanceof Error ? error.message : error);
    return { texts, aiWritten: false };
  }
}
