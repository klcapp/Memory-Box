import { describe, expect, it } from "vitest";
import { canEditBook, resolveBookAccessRole } from "./books";

describe("shared book permissions", () => {
  it("grants owners and accepted editors page-editing rights", () => {
    expect(resolveBookAccessRole({ ownerId: 1, userId: 1 })).toBe("owner");
    expect(resolveBookAccessRole({ ownerId: 1, userId: 2, collaborator: { role: "editor", status: "active", acceptedByUserId: 2 } })).toBe("editor");
    expect(canEditBook("owner")).toBe(true);
    expect(canEditBook("editor")).toBe(true);
  });

  it("keeps viewers read-only and blocks unaccepted or removed collaborators", () => {
    expect(resolveBookAccessRole({ ownerId: 1, userId: 2, collaborator: { role: "viewer", status: "active", acceptedByUserId: 2 } })).toBe("viewer");
    expect(canEditBook("viewer")).toBe(false);
    expect(resolveBookAccessRole({ ownerId: 1, userId: 2, collaborator: { role: "editor", status: "invited", acceptedByUserId: null } })).toBeUndefined();
    expect(resolveBookAccessRole({ ownerId: 1, userId: 2, collaborator: { role: "editor", status: "removed", acceptedByUserId: 2 } })).toBeUndefined();
  });
});
