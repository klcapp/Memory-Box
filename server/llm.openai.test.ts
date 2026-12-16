import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invokeLLM } from "./_core/llm";

const okResponse = () =>
  new Response(JSON.stringify({ id: "x", created: 0, model: "gpt-5-nano", choices: [{ index: 0, message: { role: "assistant", content: "hi" }, finish_reason: "stop" }], usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 } }), { status: 200 });

const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => okResponse());

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  vi.stubEnv("OPENAI_API_KEY", "sk-test-not-real");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("invokeLLM (OpenAI direct)", () => {
  it("posts to https://api.openai.com/v1/chat/completions by default with a Bearer key", async () => {
    vi.stubEnv("OPENAI_BASE_URL", "");
    const result = await invokeLLM({ model: "gpt-5-nano", maxCompletionTokens: 120, messages: [{ role: "user", content: "hello" }] });
    expect(result.usage?.total_tokens).toBe(4);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://api.openai.com/v1/chat/completions");
    expect((init?.headers as Record<string, string>).authorization).toBe("Bearer sk-test-not-real");
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({ model: "gpt-5-nano", max_completion_tokens: 120 });
  });

  it("honours OPENAI_BASE_URL and sends legacy maxTokens as max_completion_tokens", async () => {
    vi.stubEnv("OPENAI_BASE_URL", "https://proxy.example.com/");
    await invokeLLM({ model: "gpt-5-mini", maxTokens: 700, messages: [{ role: "user", content: "hello" }] });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://proxy.example.com/v1/chat/completions");
    const body = JSON.parse(String(init?.body));
    expect(body.max_completion_tokens).toBe(700);
    expect(body).not.toHaveProperty("max_tokens");
  });

  it("refuses to call out without OPENAI_API_KEY", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    await expect(invokeLLM({ messages: [{ role: "user", content: "hello" }] })).rejects.toThrow(/OPENAI_API_KEY/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
