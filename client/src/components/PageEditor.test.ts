import { describe, expect, it } from "vitest";
import { moveEditorBlock, type EditorBlock } from "./PageEditor";

const blocks: EditorBlock[] = [
  { id: "photo-1", kind: "image", label: "garden.jpg", content: "" },
  { id: "text-1", kind: "text", label: "New text", content: "A gentle breeze" },
  { id: "photo-2", kind: "image", label: "kite.jpg", content: "" },
];

describe("drag-and-drop page editor ordering", () => {
  it("moves the dragged block to the dropped position", () => {
    expect(moveEditorBlock(blocks, "photo-2", "photo-1").map(block => block.id)).toEqual(["photo-2", "photo-1", "text-1"]);
  });

  it("leaves the editor state unchanged for an unknown block", () => {
    expect(moveEditorBlock(blocks, "missing", "photo-1")).toEqual(blocks);
  });
});
