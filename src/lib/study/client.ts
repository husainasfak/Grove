/** The only file that talks to the model. Provider, URL and model come from env (OpenRouter by default). */
import OpenAI from "openai";
import { fail } from "@/lib/session";

type Message = OpenAI.Chat.Completions.ChatCompletionMessageParam;

export const model = () => process.env.AI_MODEL ?? "";

function client() {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey || !model()) throw fail("AI is not set up: add AI_API_KEY and AI_MODEL to the environment", 503);
  return new OpenAI({ apiKey, baseURL: process.env.AI_BASE_URL || "https://openrouter.ai/api/v1", timeout: 90_000, maxRetries: 1 });
}

const providerError = (e: unknown) => {
  console.error("AI request failed", e);
  return fail("The AI service failed. Try again, or check the model and key.", 502);
};

export async function complete(messages: Message[], timeout?: number) {
  const ai = client();
  const r = await ai.chat.completions.create({ model: model(), messages }, { timeout }).catch((e) => { throw providerError(e); });
  if (r.choices?.[0]?.finish_reason === "length") throw fail("The AI's reply was cut off. Split the page or use a model with a longer output limit.", 502);
  return r.choices?.[0]?.message?.content ?? "";
}

/** Plain-text stream of the reply. */
export async function stream(messages: Message[]) {
  const ai = client();
  const chunks = await ai.chat.completions.create({ model: model(), messages, stream: true }).catch((e) => { throw providerError(e); });
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(out) {
      try {
        for await (const c of chunks) {
          const t = c.choices?.[0]?.delta?.content;
          if (t) out.enqueue(encoder.encode(t));
        }
        out.close();
      } catch (e) { console.error("AI stream failed", e); out.error(e); }
    },
    cancel() { chunks.controller.abort(); },
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
