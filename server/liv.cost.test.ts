import { beforeEach, describe, expect, it, vi } from "vitest";

const invokeLLM = vi.hoisted(() => vi.fn());
const database = vi.hoisted(() => ({ select: vi.fn(), insert: vi.fn() }));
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
    database.select.mockReturnValue({ from: () => ({ where: async () => [] }) });
    database.insert.mockReturnValue({ values: () => ({ onDuplicateKeyUpdate: async () => ({}) }) });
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
});
