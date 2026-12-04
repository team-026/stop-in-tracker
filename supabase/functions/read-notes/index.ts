// Supabase Edge Function "read-notes"
// Reads note photos (and typed/spoken notes) with Google Gemini and returns the answer text.
// The Gemini key stays here on the server (secret GEMINI_API_KEY); the website never sees it.
// Only people signed in to the tracker can use it.
//
// Optional secret GEMINI_MODEL picks the model (default: gemini-flash-latest).

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return out(405, { error: "method", message: "Use POST" });

  // 1. Must be a signed-in tracker user.
  const auth = req.headers.get("Authorization") || "";
  const url = Deno.env.get("SUPABASE_URL");
  const anon = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
  const who = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: auth, apikey: anon } }).catch(() => null);
  if (!who || !who.ok) return out(401, { error: "session_expired", message: "Please sign in again." });

  // 2. Needs the Gemini key.
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return out(500, { error: "not_setup", message: "GEMINI_API_KEY secret is missing." });

  let body: { prompt?: string; parts?: Array<{ text?: string; mime?: string; data?: string }> };
  try { body = await req.json(); } catch { return out(400, { error: "bad_request", message: "Bad request" }); }
  const parts: unknown[] = [{ text: String(body.prompt || "") }];
  for (const p of body.parts || []) {
    if (p.text) parts.push({ text: String(p.text) });
    else if (p.data && p.mime) parts.push({ inline_data: { mime_type: p.mime, data: p.data } });
  }
  if (parts.length > 30) return out(400, { error: "bad_request", message: "Too many items" });

  // 3. Ask Gemini. Fall back to the lighter model if the main one is busy or unavailable.
  const models = [Deno.env.get("GEMINI_MODEL") || "gemini-flash-latest", "gemini-flash-lite-latest"];
  let last = { status: 500, msg: "" };
  for (const model of models) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    }).catch((e) => ({ ok: false, status: 502, text: async () => String(e) }) as Response);
    if (r.ok) {
      const j = await r.json();
      const cand = j?.candidates?.[0];
      const text = (cand?.content?.parts || []).filter((x: { thought?: boolean }) => !x.thought)
        .map((x: { text?: string }) => x.text || "").join("");
      if (!text) return out(200, { error: cand?.finishReason === "SAFETY" ? "refused" : "empty_completion", message: "Nothing came back" });
      return out(200, { text, model });
    }
    last = { status: r.status, msg: (await r.text()).slice(0, 500) };
    if (![404, 429, 500, 503].includes(r.status)) break;
  }
  const code = last.status === 429 ? "rate_limited" : last.status === 400 && /API key/i.test(last.msg) ? "bad_key" : "gemini_error";
  return out(502, { error: code, message: last.msg });
});
