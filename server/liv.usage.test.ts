import { describe, expect, it } from "vitest";
import { MONTHLY_AI_REQUEST_QUOTA, selectLivModel, summarizeAiUsage } from "./routers/liv";

describe("Liv usage accounting", () => {
  it("summarizes recorded guidance and template tokens with remaining monthly quota", () => {
    const summary = summarizeAiUsage([
      { feature: "guidance", requestUnits: 1, promptTokens: 80, completionTokens: 40 },
      { feature: "proof template", requestUnits: 1, promptTokens: 55, completionTokens: 30 },
      { feature: "final polish", requestUnits: 3, promptTokens: 160, completionTokens: 180 },
    ]);
    expect(summary.limit).toBe(MONTHLY_AI_REQUEST_QUOTA);
    expect(summary.used).toBe(5);
    expect(summary.remaining).toBe(MONTHLY_AI_REQUEST_QUOTA - 5);
    expect(summary.byFeature.guidance.tokens).toBe(120);
    expect(summary.byFeature.proofTemplate.tokens).toBe(85);
    expect(summary.byFeature.finalPolish.requests).toBe(3);
  });

  it("reserves the higher-cost model only for owner-requested final polish", () => {
    expect(selectLivModel("guidance", true)).toMatchObject({ model: "gpt-5-nano", requestUnits: 1, maxCompletionTokens: 120 });
    expect(selectLivModel("final polish", false)).toMatchObject({ model: "gpt-5-nano", requestUnits: 1, maxCompletionTokens: 140 });
    expect(selectLivModel("final polish", true)).toMatchObject({ model: "gpt-5-mini", requestUnits: 3, maxCompletionTokens: 220 });
  });
});
