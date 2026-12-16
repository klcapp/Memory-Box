import { afterEach, describe, expect, it, vi } from "vitest";
import { notifyOwner } from "./_core/notification";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("owner notifications outside Manus", () => {
  it("returns false and logs without calling out when not configured", async () => {
    vi.stubEnv("BUILT_IN_FORGE_API_URL", "");
    vi.stubEnv("BUILT_IN_FORGE_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await expect(notifyOwner({ title: "New order", content: "Book #4" })).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(info).toHaveBeenCalledTimes(1);
  });

  it("still validates the payload", async () => {
    await expect(notifyOwner({ title: " ", content: "x" })).rejects.toThrow(/title/);
  });
});
