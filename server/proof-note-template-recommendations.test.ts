import { describe, expect, it } from "vitest";
import { recommendProofNoteCategory } from "./routers/collaboration";
import { PROOF_NOTE_TEMPLATES } from "../client/src/components/ProofVersionComparison";

describe("proof note template recommendations", () => {
  it("keeps built-in templates organized by the intended review stages", () => {
    expect(PROOF_NOTE_TEMPLATES.map(template => template.category)).toEqual([
      "approval",
      "cover and layout",
      "copy and typography",
      "cover and layout",
      "final review",
    ]);
  });

  it("uses recent safe edit summaries to choose a practical review category", () => {
    expect(recommendProofNoteCategory(["Avery updated a collage layout"], "photo album")).toBe("cover and layout");
    expect(recommendProofNoteCategory(["Riley refined the story text"], "children's storybook")).toBe("copy and typography");
    expect(recommendProofNoteCategory(["Sam updated the final page"], "bedtime")).toBe("final review");
  });
});
