import { z } from "zod";
export type Meter = (
  model: string,
  prompt: string,
  limit: number,
) => Promise<(input: number, output: number) => Promise<void>>;
export type ProviderChoice = "auto" | "openai" | "deepseek";

type TextRequest = {
  meter?: Meter;
  signal?: AbortSignal;
  prompt: string;
  visionSchema?: Record<string, unknown>;
  provider?: ProviderChoice;
  deep?: boolean;
  image?: { base64: string; mimeType: string };
};

function configured(provider: ProviderChoice) {
  return provider === "openai"
    ? Boolean(process.env.OPENAI_API_KEY)
    : Boolean(process.env.DEEPSEEK_API_KEY);
}

export function chooseProvider({
  image,
  provider,
}: Pick<TextRequest, "provider" | "image" | "deep">) {
  const target = image
    ? "openai"
    : provider === "openai"
      ? "openai"
      : "deepseek";
  if (!configured(target)) throw new Error("خدمة التحليل غير متاحة.");
  return target;
}

export async function generateText({
  meter,
  signal,
  prompt,
  visionSchema,
  provider = "auto",
  deep = false,
  image,
}: TextRequest) {
  const selected = chooseProvider({ provider, deep, image });
  const isDeepSeek = selected === "deepseek";
  const apiKey = isDeepSeek
    ? process.env.DEEPSEEK_API_KEY
    : process.env.OPENAI_API_KEY;
  const url = isDeepSeek
    ? "https://api.deepseek.com/chat/completions"
    : "https://api.openai.com/v1/chat/completions";
  const model = isDeepSeek
    ? deep
      ? "deepseek-reasoner"
      : "deepseek-chat"
    : deep
      ? "gpt-4o"
      : "gpt-4o-mini";
  const content: Array<Record<string, unknown>> = [
    { type: "text", text: prompt },
  ];
  if (image && !isDeepSeek)
    content.push({
      type: "image_url",
      image_url: {
        detail: "high",
        url: "data:" + image.mimeType + ";base64," + image.base64,
      },
    });
  if (image && isDeepSeek)
    throw new Error(
      "DeepSeek text routing does not accept images; choose OpenAI  for vision.",
    );
  const limit = 1800;
  const settle = await meter?.(model, prompt, limit);
  const response = await fetch(url, {
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(26000)])
      : AbortSignal.timeout(26000),
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + apiKey,
    },
    body: JSON.stringify({
      model,
      ...(meter ? { max_tokens: limit } : {}),
      messages: [{ role: "user", content: isDeepSeek ? prompt : content }],
      response_format:
        image && visionSchema
          ? {
              type: "json_schema",
              json_schema: {
                name: "kangaroo_reading",
                strict: true,
                schema: visionSchema,
              },
            }
          : { type: "json_object" },
    }),
  });
  if (!response.ok) throw new Error(selected + " API error " + response.status);
  const payload = await response.json();
  if (settle) {
    const usage = z
      .object({
        prompt_tokens: z.number().int().nonnegative(),
        completion_tokens: z.number().int().nonnegative(),
      })
      .parse(payload?.usage);
    await settle(usage.prompt_tokens, usage.completion_tokens);
  }
  return z
    .string()
    .trim()
    .min(1)
    .parse(payload?.choices?.[0]?.message?.content);
}

export async function embedWithOpenAI(text: string) {
  if (!process.env.OPENAI_API_KEY) return null;
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    signal: AbortSignal.timeout(24000),
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + process.env.OPENAI_API_KEY,
    },
    body: JSON.stringify({ model: "text-embedding-3-small", input: text }),
  });
  if (!response.ok)
    throw new Error("OpenAI embedding error " + response.status);
  const payload = (await response.json()) as {
    data?: Array<{ embedding?: number[] }>;
  };
  return payload.data?.[0]?.embedding ?? null;
}
