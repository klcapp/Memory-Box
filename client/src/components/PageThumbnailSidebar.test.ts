import { describe, expect, it } from "vitest";
import { reorderThumbnailPages, type SavedBookPage } from "./PageThumbnailSidebar";

const pages: SavedBookPage[] = [
  { id: 1, pageNumber: 1, layout: "collage", content: "{}" },
  { id: 2, pageNumber: 2, layout: "comic", content: "{}" },
  { id: 3, pageNumber: 3, layout: "story spread", content: "{}" },
];

describe("book thumbnail ordering", () => {
  it("moves a page and recalculates its reading order", () => {
    const reordered = reorderThumbnailPages(pages, 3, 1);
    expect(reordered.map(page => page.id)).toEqual([3, 1, 2]);
    expect(reordered.map(page => page.pageNumber)).toEqual([1, 2, 3]);
  });
});
