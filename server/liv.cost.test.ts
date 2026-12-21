import { beforeEach, describe, expect, it, vi } from "vitest";

const invokeLLM = vi.hoisted(() => vi.fn());
const database = vi.hoisted(() => ({ select: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn(), transaction: vi.fn() }));
const getBookForOwner = vi.hoisted(() => vi.fn());
vi.mock("./_core/llm", () => ({ invokeLLM }));
vi.mock("./db", () => ({ getDb: vi.fn(async () => database) }));
vi.mock("./books", () => ({ getBookForOwner }));

import { livRouter } from "./routers/liv";

const context = { user: { id: 7, openId: "liv-user", name: "Ari", email: "ari@example.com", loginMethod: "manus", role: "user" as const, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() }, req: {} as never, res: {} as never };

describe("Liv cost controls", () => {
  beforeEach(() => {
    invokeLLM.mockReset();
    database.select.mockReset();
    database.insert.mockReset();
    database.update.mockReset();
    database.delete.mockReset();
    database.select.mockReturnValue({ from: () => ({ where: async () => [] }) });
    // insert(...).values(...) is awaited for usage reservations and chained for preferences.
    database.insert.mockReturnValue({ values: vi.fn(() => Object.assign(Promise.resolve([{ insertId: 41 }]), { onDuplicateKeyUpdate: async () => ({}) })) });
    database.update.mockReturnValue({ set: () => ({ where: async () => ({}) }) });
    database.delete.mockReturnValue({ where: async () => ({}) });
    getBookForOwner.mockResolvedValue({ id: 11, ownerId: 7, title: "A story" });
  });

  it("uses the economical model with a small general guidance budget", async () => {
    invokeLLM.mockResolvedValue({ choices: [{ message: { content: "Try a warmer title and save your draft." } }] });
    await livRouter.createCaller(context).ask({ messages: [{ role: "user", content: "How can I improve this page?" }] });
    expect(invokeLLM).toHaveBeenCalledWith(expect.objectContaining({ model: "gpt-5-nano", maxCompletionTokens: 120 }));
  });

  it("uses an even smaller budget for structured proof-template recommendations", async () => {
    invokeLLM.mockResolvedValue({ choices: [{ message: { content: '{"templateName":"Cover refinement","reason":"A layout update was recorded."}' } }] });
    await livRouter.createCaller(context).recommendProofNote({ bookType: "photo album", recentEdits: ["A collage layout changed"], templates: [{ name: "Cover refinement", category: "cover and layout", content: "Review the cover balance." }] });
    expect(invokeLLM).toHaveBeenCalledWith(expect.objectContaining({ model: "gpt-5-nano", maxCompletionTokens: 72 }));
  });

  it("rejects Liv requests after the monthly AI quota is consumed", async () => {
    database.select.mockReturnValue({ from: () => ({ where: async () => Array.from({ length: 30 }, () => ({ feature: "guidance", requestUnits: 1, promptTokens: 0, completionTokens: 0 })) }) });
    await expect(livRouter.createCaller(context).ask({ messages: [{ role: "user", content: "Help me choose a cover" }] })).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(invokeLLM).not.toHaveBeenCalled();
  });

  it("rejects proof-template recommendations after the monthly AI quota is consumed", async () => {
    database.select.mockReturnValue({ from: () => ({ where: async () => Array.from({ length: 30 }, () => ({ feature: "proof template", requestUnits: 1, promptTokens: 0, completionTokens: 0 })) }) });
    await expect(livRouter.createCaller(context).recommendProofNote({ bookType: "photo album", recentEdits: [], templates: [{ name: "Final check", category: "final review", content: "Confirm the final proof." }] })).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(invokeLLM).not.toHaveBeenCalled();
  });

  it("allows only a verified book owner to store the final-polish model preference", async () => {
    const result = await livRouter.createCaller(context).setFinalPolishQuality({ bookId: 11, enabled: true });
    expect(result).toEqual({ highQualityFinalPolish: true });
    expect(database.insert).toHaveBeenCalled();
    getBookForOwner.mockResolvedValueOnce(undefined);
    await expect(livRouter.createCaller(context).setFinalPolishQuality({ bookId: 11, enabled: false })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("returns the stored high-quality final-polish preference in the owner usage summary", async () => {
    database.select
      .mockReturnValueOnce({ from: () => ({ where: async () => [] }) })
      .mockReturnValueOnce({ from: () => ({ where: () => ({ limit: async () => [{ highQualityFinalPolish: 1 }] }) }) });
    const usage = await livRouter.createCaller(context).getUsage();
    expect(usage.highQualityFinalPolish).toBe(true);
  });

  it("reserves usage before calling the model and keeps it when the call succeeds", async () => {
    const order: string[] = [];
    database.insert.mockImplementation(() => { order.push("reserve"); return { values: () => Promise.resolve([{ insertId: 41 }]) }; });
    invokeLLM.mockImplementation(async () => { order.push("model"); return { choices: [{ message: { content: "Try a shorter caption." } }], usage: { prompt_tokens: 50, completion_tokens: 12 } }; });
    await livRouter.createCaller(context).ask({ messages: [{ role: "user", content: "Caption ideas?" }] });
    expect(order).toEqual(["reserve", "model"]);
    expect(database.update).toHaveBeenCalled();
    expect(database.delete).not.toHaveBeenCalled();
  });

  it("releases the reserved usage and hides provider details when the model call fails", async () => {
    invokeLLM.mockRejectedValue(new Error("LLM invoke failed: 500 – internal provider detail"));
    const error = await livRouter.createCaller(context).ask({ messages: [{ role: "user", content: "Hello" }] }).catch(caught => caught);
    expect(error).toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    expect(String(error.message)).not.toContain("provider detail");
    expect(database.delete).toHaveBeenCalled();
  });

  it("checks the quota for parallel requests one at a time", async () => {
    const used: Array<{ feature: string; requestUnits: number; promptTokens: number; completionTokens: number }> = Array.from({ length: 29 }, () => ({ feature: "guidance", requestUnits: 1, promptTokens: 0, completionTokens: 0 }));
    database.select.mockReturnValue({ from: () => ({ where: async () => [...used] }) });
    database.insert.mockReturnValue({ values: (row: { feature: string; requestUnits: number }) => { used.push({ ...row, promptTokens: 0, completionTokens: 0 }); return Promise.resolve([{ insertId: used.length }]); } });
    invokeLLM.mockResolvedValue({ choices: [{ message: { content: "Sure." } }] });
    const caller = livRouter.createCaller({ ...context, user: { ...context.user, id: 99 } });
    const results = await Promise.allSettled([1, 2, 3].map(() => caller.ask({ messages: [{ role: "user", content: "Hi" }] })));
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(invokeLLM).toHaveBeenCalledTimes(1);
  });

  it("in production, checks the quota inside a transaction that locks the owner's row", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const steps: string[] = [];
      const tx = {
        select: vi.fn((fields?: unknown) => ({ from: () => ({ where: () => fields ? { for: async (mode: string) => { steps.push(`lock:${mode}`); return [{ id: 7 }]; } } : (steps.push("read usage"), Promise.resolve([])) }) })),
        insert: vi.fn(() => ({ values: async () => { steps.push("reserve"); return [{ insertId: 5 }]; } })),
      };
      database.transaction.mockImplementation(async (callback: (t: typeof tx) => Promise<unknown>) => { steps.push("begin"); const result = await callback(tx); steps.push("commit"); return result; });
      invokeLLM.mockImplementation(async () => { steps.push("model"); return { choices: [{ message: { content: "Sure." } }] }; });
      await livRouter.createCaller(context).ask({ messages: [{ role: "user", content: "Hi" }] });
      expect(steps).toEqual(["begin", "lock:update", "read usage", "reserve", "commit", "model"]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
