import { describe, expect, it } from "vitest";
import { getLivQuickReplies } from "./livQuickReplies";

describe("Liv collaboration quick replies", () => {
  it("offers a summary and final polish prompt when collaboration activity is available", () => {
    expect(getLivQuickReplies({ bookType: "children's storybook", pageNumber: 2, layout: "comic", textBlocks: ["A small adventure"], collaborationActivity: ["Ari updated a comic layout"] })).toEqual(["Summarize recent collaboration changes", "Suggest final design polish", "Is this layout balanced?"]);
  });
});
