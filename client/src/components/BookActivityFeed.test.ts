import { describe, expect, it } from "vitest";
import { filterBookActivity } from "./BookActivityFeed";

const items = [
  { id: "a", type: "edit" as const, pageId: 1, actor: "Ari", message: "Ari updated a collage layout", createdAt: new Date("2026-01-01") },
  { id: "b", type: "comment" as const, pageId: 2, actor: "Mo", message: "Mo left feedback", createdAt: new Date("2026-01-02") },
];

describe("book activity filters", () => {
  it("filters the shared activity stream by page, collaborator, and event type", () => {
    expect(filterBookActivity(items, { page: "2", actor: "Mo", type: "comment" }).map(item => item.id)).toEqual(["b"]);
    expect(filterBookActivity(items, { page: "all", actor: "Ari", type: "all" }).map(item => item.id)).toEqual(["a"]);
  });

  it("finds matching activity by keyword within an inclusive date range", () => {
    expect(filterBookActivity(items, { page: "all", actor: "all", type: "all", query: "collage", from: "2026-01-01", to: "2026-01-01" }).map(item => item.id)).toEqual(["a"]);
    expect(filterBookActivity(items, { page: "all", actor: "all", type: "all", query: "feedback", from: "2026-01-03", to: "2026-01-04" })).toEqual([]);
  });
});
