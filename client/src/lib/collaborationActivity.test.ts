import { describe, expect, it } from "vitest";
import { activityPresenceSummary, activityRevisionLabel, unreadCollaborationCount } from "./collaborationActivity";

describe("populated collaboration activity states", () => {
  it("prepares visible avatar initials for multiple active collaborators", () => {
    expect(activityPresenceSummary([{ userId: 1, displayName: "Ari Lane" }, { userId: 2, displayName: "Mo" }])).toEqual([{ userId: 1, displayName: "Ari Lane", initials: "AL" }, { userId: 2, displayName: "Mo", initials: "M" }]);
  });

  it("retains a collaborator active page for presence-avatar navigation", () => {
    expect(activityPresenceSummary([{ userId: 7, displayName: "Ari Lane", pageId: 14 }])).toEqual([{ userId: 7, displayName: "Ari Lane", initials: "AL", pageId: 14 }]);
  });

  it("formats revision history and counts unread access updates", () => {
    expect(activityRevisionLabel({ actorName: "Ari Lane", action: "reverted", layout: "freeform" })).toBe("Ari Lane · reverted · freeform");
    expect(unreadCollaborationCount([{ readAt: null }, { readAt: new Date() }, { readAt: null }])).toBe(2);
  });
});
