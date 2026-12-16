import { describe, expect, it } from "vitest";
import { PROOF_NOTE_TEMPLATES } from "./ProofVersionComparison";

describe("proof note templates", () => {
  it("provides concise templates for approval and common proof refinements", () => {
    expect(PROOF_NOTE_TEMPLATES.map(template => template.label)).toEqual([
      "Ready to approve",
      "Cover refinement",
      "Typography check",
      "Layout adjustment",
      "One final check",
    ]);
    expect(PROOF_NOTE_TEMPLATES.every(template => template.text.length > 20)).toBe(true);
  });
});
