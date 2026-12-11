import { env } from "../env.js";

export type LlmMessage = { role: "system" | "user" | "assistant"; content: string };

const URL = "https://api.groq.com/openai/v1/chat/completions";
let nextKey = 0;

export class LlmError extends Error {}

/**
 * Call Groq's OpenAI-compatible API. Several free-tier keys may be configured: on a rate
 * limit (429) or server error we move on to the next key before giving up.
 */
async function request(body: object, signal?: AbortSignal): Promise<Response> {
  const keys = env.GROQ_API_KEYS;
  if (!keys.length) throw new LlmError("The answer service isn't configured (GROQ_API_KEYS is empty).");

  let last = "";
  for (let attempt = 0; attempt < keys.length; attempt++) {
    const key = keys[(nextKey + attempt) % keys.length]!;
    const res = await fetch(URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: env.GROQ_MODEL, ...body }),
      signal,
    });
    if (res.ok) {
      nextKey = (nextKey + attempt + 1) % keys.length; // spread load across keys
      return res;
    }
    last = `${res.status} ${(await res.text()).slice(0, 300)}`;
    if (res.status !== 429 && res.status < 500) break;
  }
  console.error("groq request failed:", last);
  throw new LlmError(
    last.startsWith("429")
      ? "The answer service is busy right now (rate limit). Try again in a minute."
      : "The answer service failed. Try again.",
  );
}

const baseParams = { temperature: 0.1, reasoning_effort: "low", include_reasoning: false };

export async function complete(messages: LlmMessage[], maxTokens = 300, opts: { json?: boolean } = {}): Promise<string> {
  const res = await request({
    ...baseParams,
    messages,
    max_completion_tokens: maxTokens,
    ...(opts.json ? { response_format: { type: "json_object" } } : {}),
  });
  const json = (await res.json()) as { choices: { message: { content: string | null } }[] };
  return json.choices[0]?.message.content?.trim() ?? "";
}

/** Yields answer text as it arrives (reasoning tokens are never forwarded). */
export async function* stream(messages: LlmMessage[], signal?: AbortSignal): AsyncGenerator<string> {
  const res = await request({ ...baseParams, messages, stream: true, max_completion_tokens: 1500 }, signal);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    const lines = buf.split("\n");
    buf = lines.pop()!;
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const data = line.slice(6).trim();
      if (data === "[DONE]") return;
      const delta = (JSON.parse(data) as { choices: { delta: { content?: string } }[] }).choices[0]?.delta;
      if (delta?.content) yield delta.content;
    }
  }
}
