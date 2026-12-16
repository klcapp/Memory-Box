import { describe, expect, it } from "vitest";
import { createTemplateBlocks, resolveTouchDropTargetId, type EditorBlock } from "./PageEditor";

const photoBlocks: EditorBlock[] = [
  { id: "photo-1", kind: "image", label: "garden.jpg", content: "" },
  { id: "photo-2", kind: "image", label: "kite.jpg", content: "" },
];

describe("page templates and touch targets", () => {
  it("creates a collage with three images and a caption", () => {
    const blocks = createTemplateBlocks("collage", photoBlocks);
    expect(blocks.filter(block => block.kind === "image")).toHaveLength(3);
    expect(blocks.at(-1)?.kind).toBe("text");
  });

  it("creates a comic with alternating visual and caption beats", () => {
    const blocks = createTemplateBlocks("comic", photoBlocks);
    expect(blocks.map(block => block.kind)).toEqual(["image", "text", "image", "text", "image", "text"]);
  });

  it("resolves a touch release target from its page block attribute", () => {
    const element = { closest: () => ({ getAttribute: () => "photo-2" }) };
    expect(resolveTouchDropTargetId(element)).toBe("photo-2");
  });
});
