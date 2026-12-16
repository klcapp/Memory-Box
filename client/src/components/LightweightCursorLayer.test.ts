import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LightweightCursorLayer, { visibleCursorPositions } from "./LightweightCursorLayer";

describe("lightweight collaborator cursor markers", () => {
  it("renders markers only for collaborators with a sampled active-page position", () => {
    expect(visibleCursorPositions([{ userId: 1, displayName: "Ari", cursorX: 250, cursorY: 750 }, { userId: 2, displayName: "Mo", cursorX: null, cursorY: null }])).toEqual([{ userId: 1, displayName: "Ari", cursorX: 250, cursorY: 750, left: "25%", top: "75%" }]);
  });

  it("renders a labelled marker at the sampled position in the editor overlay", () => {
    const markup = renderToStaticMarkup(createElement(LightweightCursorLayer, { cursors: [{ userId: 4, displayName: "Collaborator One", cursorX: 420, cursorY: 180 }] }));
    expect(markup).toContain("Collaborator One");
    expect(markup).toContain("left:42%");
    expect(markup).toContain("top:18%");
  });
});
