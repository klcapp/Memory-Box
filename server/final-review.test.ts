import { describe, expect, it } from "vitest";
import { buildPrintHandoffSteps, canCompleteReviewAssignment, canConfirmPrintReadiness, canCreateReviewAssignment, createWatermarkedProofPdf, parseProofSnapshot } from "./routers/collaboration";

describe("final review proof approval", () => {
  it("builds a watermarked PDF proof without source asset URLs", () => {
    const proof = createWatermarkedProofPdf({ title: "Milo’s moon book", pages: [{ pageNumber: 1, layout: "story spread", content: JSON.stringify({ blocks: [{ kind: "text", content: "Milo meets the moon" }] }) }] });
    const text = Buffer.from(proof.split(",")[1] ?? "", "base64").toString("utf8");
    expect(proof.startsWith("data:application/pdf;base64,")).toBe(true);
    expect(text).toContain("MEMORYBOOK OWNER PROOF");
    expect(text).toContain("Milo's moon book");
    expect(text).toContain("Milo meets the moon");
    expect(text).toContain("PAGE 1");
    expect(text).not.toContain("/manus-storage/");
    expect(text).not.toContain("/storage/");
  });

  it("requires page review and comment resolution before final approval", () => {
    expect(canConfirmPrintReadiness({ pagesReviewed: true, commentsResolved: true, finalChecked: true })).toBe(true);
    expect(canConfirmPrintReadiness({ pagesReviewed: false, commentsResolved: true, finalChecked: true })).toBe(false);
  });

  it("allows owners to assign only active collaborators and lets only the assigned active collaborator complete work", () => {
    expect(canCreateReviewAssignment({ isOwner: true, collaboratorStatus: "active", pageBelongsToBook: true })).toBe(true);
    expect(canCreateReviewAssignment({ isOwner: false, collaboratorStatus: "active", pageBelongsToBook: true })).toBe(false);
    expect(canCompleteReviewAssignment({ assignmentEmail: "collaborator@example.com", userEmail: "COLLABORATOR@example.com", collaboratorStatus: "active" })).toBe(true);
    expect(canCompleteReviewAssignment({ assignmentEmail: "collaborator@example.com", userEmail: "other@example.com", collaboratorStatus: "active" })).toBe(false);
  });

  it("maps print-vendor lifecycle milestones through the current handoff state", () => {
    const steps = buildPrintHandoffSteps("shipped");
    expect(steps.find(step => step.key === "shipped")?.current).toBe(true);
    expect(steps.find(step => step.key === "quality check")?.complete).toBe(true);
    expect(steps.find(step => step.key === "delivered")?.complete).toBe(false);
  });

  it("retains saved page snapshots for later proof-version comparison", () => {
    const pages = parseProofSnapshot(JSON.stringify([{ pageNumber: 1, layout: "collage", content: "{\"blocks\":[]}" }, { pageNumber: 2, layout: "story spread", content: "{\"blocks\":[]}" }]));
    expect(pages).toHaveLength(2);
    expect(pages[1]?.layout).toBe("story spread");
  });
});
