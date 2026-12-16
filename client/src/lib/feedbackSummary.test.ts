import { describe, expect, it } from "vitest";
import { countUnreadFeedback } from "./feedbackSummary";

describe("editor feedback notifications", () => {
  it("counts only unresolved feedback that an owner has not read", () => {
    const now = new Date();
    expect(countUnreadFeedback([{ ownerReadAt: null, resolvedAt: null }, { ownerReadAt: now, resolvedAt: null }, { ownerReadAt: null, resolvedAt: now }])).toBe(1);
  });
});
