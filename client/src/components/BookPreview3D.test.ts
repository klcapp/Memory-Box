import { describe, expect, it } from "vitest";
import { pageTurnState } from "./BookPreview3D";

describe("protected 3D page flip", () => {
  it("turns forward from the left binding toward the right", () => {
    const turn = pageTurnState(1);
    expect(turn.initial.rotateY).toBe(-72);
    expect(turn.exit.rotateY).toBe(72);
    expect(turn.transformOrigin).toBe("left center");
  });

  it("turns backward from the right binding toward the left", () => {
    const turn = pageTurnState(-1);
    expect(turn.initial.rotateY).toBe(72);
    expect(turn.exit.rotateY).toBe(-72);
    expect(turn.transformOrigin).toBe("right center");
  });
});
