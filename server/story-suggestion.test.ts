import { describe, expect, it } from "vitest";
import { parseStorySuggestion } from "./routers/books";

describe("AI story suggestion contract", () => {
  it("accepts the strict, presentation-ready story suggestion structure", () => {
    const result = parseStorySuggestion(JSON.stringify({
      title: "Maya and the Moonlit Kite",
      story: "Maya held the bright yellow kite close as evening settled over the garden. A gentle breeze lifted the ribbon, and together they followed the silver moon home, where a warm cup of cocoa and a sleepy goodnight were waiting.",
      pageMoments: ["Maya finds the yellow kite.", "The garden breeze begins to sing.", "The kite follows the moon home."],
    }));

    expect(result.title).toBe("Maya and the Moonlit Kite");
    expect(result.pageMoments).toHaveLength(3);
  });
});
