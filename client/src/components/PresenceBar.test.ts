import { describe, expect, it, vi } from "vitest";
import { PresenceAvatar } from "./PresenceBar";

describe("presence avatar navigation", () => {
  it("invokes the shared workspace page-jump callback for the collaborator active page", () => {
    const jump = vi.fn();
    const button = PresenceAvatar({ person: { userId: 8, displayName: "Ari Lane", initials: "AL", pageId: 17 }, color: "bg-[#B46D83]", onJumpToPage: jump }) as unknown as { props: { onClick: () => void } };
    button.props.onClick();
    expect(jump).toHaveBeenCalledWith(17);
  });
});
