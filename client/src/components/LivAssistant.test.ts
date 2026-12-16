import { describe, expect, it } from "vitest";
import { getLivQuickReplies } from "@/lib/livQuickReplies";

describe("Liv quick replies", () => {
  it("offers general help shortcuts outside the editor", () => {
    expect(getLivQuickReplies(undefined)).toContain("How do family review links work?");
  });

  it("switches to page-aware shortcut questions inside the editor", () => {
    const replies = getLivQuickReplies({ bookType: "children's storybook", pageNumber: 2, layout: "comic", textBlocks: ["The kite rose high."] });
    expect(replies).toContain("Is this layout balanced?");
    expect(replies).toContain("Improve the wording on this page");
  });
});
