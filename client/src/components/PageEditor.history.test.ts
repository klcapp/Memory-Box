import { describe, expect, it } from "vitest";
import { recordEditorChange, redoEditorChange, undoEditorChange, type EditorBlock } from "./PageEditor";

const original: EditorBlock[] = [{ id: "photo-1", kind: "image", label: "garden.jpg", content: "" }];
const edited: EditorBlock[] = [...original, { id: "text-1", kind: "text", label: "New text", content: "A soft breeze." }];

describe("page editor history", () => {
  it("records, undoes, and redoes an editor change", () => {
    const recorded = recordEditorChange([], original, edited);
    expect(recorded.past).toEqual([original]);
    const undone = undoEditorChange(recorded.past, recorded.current, recorded.future);
    expect(undone.current).toEqual(original);
    const redone = redoEditorChange(undone.past, undone.current, undone.future);
    expect(redone.current).toEqual(edited);
  });
});
