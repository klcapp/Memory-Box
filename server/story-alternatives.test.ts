import { describe, expect, it } from "vitest";
import { hydrateStoryAlternative, parseSavedStoryMoments } from "./routers/books";

describe("saved story alternative persistence contract", () => {
  it("decodes the private stored page moments into a bounded comparison-ready array", () => {
    const moments = parseSavedStoryMoments(JSON.stringify([
      "A bright kite appears in the garden.",
      "A gentle breeze carries the adventure onward.",
      "The family returns home for a cosy goodnight.",
    ]));
    expect(moments).toHaveLength(3);
    expect(moments[0]).toContain("kite");
  });

  it("hydrates a saved alternative into the list and apply shape without exposing any assets", () => {
    const alternative = hydrateStoryAlternative({
      id: 12,
      theme: "bedtime",
      title: "The Kite Finds the Moon",
      story: "A small kite follows the moon home.",
      pageMoments: JSON.stringify(["The kite lifts.", "The moon glows.", "Everyone says goodnight."]),
      createdAt: new Date("2026-08-22T00:00:00.000Z"),
    });
    expect(alternative.id).toBe(12);
    expect(alternative.pageMoments).toHaveLength(3);
    expect(alternative).not.toHaveProperty("storageKey");
  });
});
