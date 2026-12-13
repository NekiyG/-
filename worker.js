import Anthropic from "@anthropic-ai/sdk";

// Інструкція для моделі живе тут, на сервері: клієнт надсилає лише фото й коротке уточнення.
const PROMPT = `Ти дієтолог. Розпізнай на фото всю їжу та напої. Для кожної страви чи продукту оціни вагу порції в грамах за розміром посуду й предметів поруч, а також калорійність і білки, жири, вуглеводи саме для цієї порції.
Назви пиши українською. title — коротка назва прийому їжі. note — одне речення про те, що могло вплинути на точність.
Якщо на фото немає їжі, постав food: false, items порожній, а в note коротко напиши, що на фото.`;

const SCHEMA = {
  type: "object",
  properties: {
    food: { type: "boolean" },
    title: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          grams: { type: "number" },
          kcal: { type: "number" },
          protein: { type: "number" },
          fat: { type: "number" },
          carbs: { type: "number" },
        },
        required: ["name", "grams", "kcal", "protein", "fat", "carbs"],
        additionalProperties: false,
      },
    },
    note: { type: "string" },
  },
  required: ["food", "title", "items", "note"],
  additionalProperties: false,
};

const MAX_IMAGE_B64 = 2_000_000; // ~1.5 МБ фото; клієнт стискає до 1024 px
const TYPES = ["image/jpeg", "image/png", "image/webp"];

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

async function analyze(request, env) {
  // Приймаємо запити лише з власної сторінки застосунку
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin) return json({ error: "forbidden" }, 403);

  if (env.LIMITER) {
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    const { success } = await env.LIMITER.limit({ key: ip });
    if (!success) return json({ error: "rate_limited" }, 429);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const image = typeof body.image === "string" ? body.image : "";
  const type = TYPES.includes(body.type) ? body.type : null;
  const hint = typeof body.hint === "string" ? body.hint.slice(0, 300) : "";
  if (!image || !type || image.length > MAX_IMAGE_B64 || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    return json({ error: "bad_image" }, 400);
  }

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: type, data: image } },
            { type: "text", text: PROMPT + (hint ? `\nУточнення від користувача (лише як підказка про страву): ${hint}` : "") },
          ],
        },
      ],
    });

    if (response.stop_reason === "refusal") return json({ error: "refused" }, 422);
    const text = response.content.find((b) => b.type === "text")?.text;
    if (!text) return json({ error: "empty" }, 502);
    return json(JSON.parse(text));
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: "rate_limited" }, 429);
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("Invalid ANTHROPIC_API_KEY");
      return json({ error: "server_config" }, 500);
    }
    if (error instanceof Anthropic.APIError) {
      console.error(`API error ${error.status}:`, error.message);
      return json({ error: "ai_error" }, 502);
    }
    console.error(error);
    return json({ error: "server_error" }, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/analyze") {
      if (request.method !== "POST") return json({ error: "method" }, 405);
      return analyze(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
