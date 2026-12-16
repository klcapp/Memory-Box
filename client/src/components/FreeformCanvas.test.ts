import { describe, expect, it } from "vitest";
import { withFreeformPositions } from "./FreeformCanvas";

describe("freeform page layout", () => {
  it("serializes default positions for private image and text blocks", () => {
    const positioned = withFreeformPositions([{ id: "photo-1", kind: "image", label: "Garden photo", content: "" }, { id: "text-1", kind: "text", label: "Caption", content: "A sunny afternoon" }]);
    expect(positioned[0]?.position).toMatchObject({ x: 10, y: 10 });
    expect(positioned[1]?.position?.w).toBe(44);
  });

  it("preserves a parent’s manual block position when saving a layout", () => {
    const positioned = withFreeformPositions([{ id: "text-1", kind: "text", label: "Caption", content: "A sunny afternoon", position: { x: 33, y: 55, w: 42, h: 18 } }]);
    expect(positioned[0]?.position).toEqual({ x: 33, y: 55, w: 42, h: 18 });
  });
});
