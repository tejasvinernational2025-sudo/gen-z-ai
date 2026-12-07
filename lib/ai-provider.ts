export type ProviderName = "groq" | "gemini" | "deepseek" | "openai" | "claude";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ProviderResult = {
  text: string;
  provider: ProviderName;
  model: string;
};

const GEMINI_CHAT_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
];
const GEMINI_CHAT_TIMEOUT_MS = 8_000;

function preferredProvider(): ProviderName {
  const configured = process.env.GENZ_AI_PROVIDER?.toLowerCase();

  if (configured === "groq" && process.env.GROQ_API_KEY) return "groq";
  if (configured === "gemini" && process.env.GEMINI_API_KEY) return "gemini";
  if (configured === "openai" && process.env.OPENAI_API_KEY) return "openai";
  if (configured === "claude" && process.env.ANTHROPIC_API_KEY) return "claude";
  if (configured === "deepseek" && process.env.DEEPSEEK_API_KEY) return "deepseek";

  if (process.env.GROQ_API_KEY) return "groq";
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.DEEPSEEK_API_KEY) return "deepseek";
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.ANTHROPIC_API_KEY) return "claude";

  throw new Error("No AI provider API key is configured");
}

function collectGeminiText(data: any) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((part: { text?: string }) => (typeof part?.text === "string" ? part.text : ""))
    .filter(Boolean)
    .join("\n")
    .trim();
}

function geminiModelChain() {
  const configured = process.env.GEMINI_CHAT_MODEL?.trim();
  return [configured, ...GEMINI_CHAT_MODELS]
    .filter((model): model is string => Boolean(model))
    .filter((model, index, models) => models.indexOf(model) === index);
}

function canFallbackGemini(status: number) {
  return status === 404 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function callGemini(system: string, messages: ChatMessage[]): Promise<ProviderResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

  const contents = messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));

  let lastStatus = 0;
  let lastDetail = "";

  for (const model of geminiModelChain()) {
    let response: Response;

    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          signal: AbortSignal.timeout(GEMINI_CHAT_TIMEOUT_MS),
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: system }],
            },
            contents,
            generationConfig: {
              maxOutputTokens: 800,
              thinkingConfig: {
                thinkingLevel: model.includes("3.8") ? "low" : "minimal",
              },
            },
          }),
        }
      );
    } catch {
      lastStatus = 408;
      lastDetail = "Gemini request timed out";
      continue;
    }

    if (response.ok) {
      const data = await response.json();
      const text = collectGeminiText(data);
      if (!text) {
        lastStatus = 502;
        lastDetail = "Gemini returned an empty response";
        continue;
      }

      return { text, provider: "gemini", model };
    }

    lastStatus = response.status;
    lastDetail = (await response.text()).slice(0, 300);

    if (!canFallbackGemini(response.status)) {
      throw new Error(`Gemini error (${response.status}): ${lastDetail}`);
    }
  }

  throw new Error(
    `Gemini models are temporarily busy/unavailable (${lastStatus || 503}). Please try again shortly.`
  );
}


async function callGroq(system: string, messages: ChatMessage[], notes = false): Promise<ProviderResult> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured");
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
  const isGptOss = /^openai\/gpt-oss-(20b|120b)$/.test(model);

  // GPT-OSS completion budgets include reasoning. Leave room for visible text,
  // especially Hindi revision notes. Retry only an empty or truncated completion.
  for (let attempt = 0; attempt < 2; attempt++) {
    let response: Response;
    try {
      response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(notes ? 15_000 : 8_000),
        body: JSON.stringify({
          model,
          messages: [{ role: "system", content: system }, ...messages],
          max_completion_tokens: notes ? (attempt ? 3200 : 2200) : (attempt ? 1800 : 900),
          ...(isGptOss && (notes || attempt > 0) ? { reasoning_effort: "low", reasoning_format: "hidden" } : {}),
          temperature: 0.4,
        }),
      });
    } catch {
      throw new Error("Groq request timed out. Please retry.");
    }
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Groq error (${response.status}): ${detail.slice(0, 300)}`);
    }
    const data = await response.json();
    const choice = data?.choices?.[0];
    const text = typeof choice?.message?.content === "string" ? choice.message.content.trim() : "";
    const incomplete = notes && choice?.finish_reason === "length";
    if (text && !incomplete) return { text, provider: "groq", model };
    console.warn("Groq completion incomplete", { model, notes, attempt, finishReason: choice?.finish_reason, completionTokens: data?.usage?.completion_tokens });
  }
  throw new Error("AI could not finish the answer. Please retry. No chat credit was used.");
}

async function callDeepSeek(system: string, messages: ChatMessage[]): Promise<ProviderResult> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("DEEPSEEK_API_KEY is not configured");

  const model = process.env.DEEPSEEK_MODEL || "deepseek-flash";
  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: system }, ...messages],
      max_tokens: 1200,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`DeepSeek error (${response.status}): ${detail.slice(0, 300)}`);
  }

  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error("DeepSeek returned an empty response");

  return { text, provider: "deepseek", model };
}

async function callOpenAI(system: string, messages: ChatMessage[]): Promise<ProviderResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured");
  if (!model) throw new Error("OPENAI_MODEL is not configured");

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: system }, ...messages],
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`OpenAI error (${response.status}): ${detail.slice(0, 300)}`);
  }

  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error("OpenAI returned an empty response");

  return { text, provider: "openai", model };
}

async function callClaude(system: string, messages: ChatMessage[]): Promise<ProviderResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const model = process.env.ANTHROPIC_MODEL;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured");
  if (!model) throw new Error("ANTHROPIC_MODEL is not configured");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1200,
      system,
      messages,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Claude error (${response.status}): ${detail.slice(0, 300)}`);
  }

  const data = await response.json();
  const text = data?.content?.find((item: { type?: string; text?: string }) => item?.type === "text")?.text;
  if (!text) throw new Error("Claude returned an empty response");

  return { text, provider: "claude", model };
}

export async function callAI(system: string, messages: ChatMessage[], options: { notes?: boolean } = {}) {
  // Text tutoring prefers Groq when configured for lower latency.
  // Photo/PDF routes use their own Gemini multimodal path and are unaffected.
  if (process.env.GROQ_API_KEY) return callGroq(system, messages, options.notes);

  const provider = preferredProvider();

  if (provider === "groq") return callGroq(system, messages, options.notes);
  if (provider === "gemini") return callGemini(system, messages);
  if (provider === "openai") return callOpenAI(system, messages);
  if (provider === "claude") return callClaude(system, messages);
  return callDeepSeek(system, messages);
}
