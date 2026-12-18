// "identify" Edge Function - turns a scanned barcode (UPC/EAN) into a bottle for the Bottles tab of collection.fairclouds.com.
//
// action "lookup" {upc}: 1) barcodes people already confirmed (public.upc_map) -> {known}
//                        2) free product databases (UPCitemdb trial, Open Food Facts) -> {titles}
//                        3) only if those know nothing: Claude with web search -> {titles, ai:true}
//                           (logged in public.ai_analyses as "upc:<code>", reused for 30 days, counts toward the daily limit)
// action "save"   {upc, bottle_id, name, brand, title}: remembers which bottle a barcode is, for every user of the site.
// Signed-in household members only; "friend" members can look up but not save.
// Secrets: ANTHROPIC_API_KEY (optional here: without it step 3 is skipped), AI_MODEL, AI_DAILY_LIMIT, as for "analyze".

import { createClient } from "jsr:@supabase/supabase-js@2";

const MODEL = Deno.env.get("AI_MODEL") || "claude-sonnet-5-5";
const DAILY = Number(Deno.env.get("AI_DAILY_LIMIT") || 25);
const ORIGINS = ["https://collection.fairclouds.com", "http://localhost:8000", "http://127.0.0.1:8000"];
const UA = "collection.fairclouds.com/1.0 (bourbon collection planner)";

function adminKey(): string {
  try {
    const d = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const k = d.default || Object.values(d)[0];
    if (typeof k === "string" && k) return k;
  } catch { /* fall through */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
function cors(req: Request) {
  const o = req.headers.get("origin") || "";
  return { "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
}
function reply(req: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
}
function str(v: unknown, max = 200): string { return typeof v === "string" ? v.slice(0, max).trim() : ""; }

/* GTIN check digit; 13-digit codes starting with 0 are stored as the 12-digit UPC-A */
function normCode(v: unknown): string | null {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 13 && d[0] === "0") d = d.slice(1);
  if (![8, 12, 13, 14].includes(d.length)) return null;
  let sum = 0;
  for (let i = d.length - 2, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += Number(d[i]) * w;
  return (10 - (sum % 10)) % 10 === Number(d[d.length - 1]) ? d : null;
}

async function getJson(url: string, ms = 5000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "User-Agent": UA, "Accept": "application/json" } });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}
async function freeLookup(upc: string) {
  const [a, b] = await Promise.all([
    getJson("https://api.upcitemdb.com/prod/trial/lookup?upc=" + upc),
    getJson("https://world.openfoodfacts.org/api/v2/product/" + (upc.length === 12 ? "0" + upc : upc) + ".json?fields=product_name,brands"),
  ]);
  const titles: string[] = [], src: string[] = [];
  for (const it of (a?.items || []).slice(0, 3)) { const t = str(it.title, 200); if (t) { titles.push(t); src.push("upcitemdb"); } }
  if (b?.status === 1 && b.product?.product_name) { titles.push(str((b.product.brands ? b.product.brands + " " : "") + b.product.product_name, 200)); src.push("openfoodfacts"); }
  return { titles, source: src[0] || "" };
}

async function askClaude(key: string, upc: string) {
  const body = {
    model: MODEL, max_tokens: 600,
    system: "You identify retail products from their barcode for an American whiskey collection app. Search the web for the exact barcode number. Only report a product if a source ties that exact number to it. Answer with ONLY a JSON object: {\"found\": true|false, \"brand\": \"\", \"name\": \"full product name as on the label, without bottle size\", \"size\": \"\", \"confidence\": \"high\"|\"medium\"|\"low\"}",
    messages: [{ role: "user", content: "Barcode (UPC/EAN): " + upc + ". What whiskey product is this?" }],
    tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 2 }],
  };
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60_000);
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: ctl.signal, headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify(body) });
  } finally { clearTimeout(t); }
  if (!res.ok) throw Object.assign(new Error("Claude API " + res.status), { status: res.status, detail: (await res.text()).slice(0, 300) });
  const j = await res.json();
  let text = "";
  for (const b of j.content || []) if (b.type === "text") text += b.text;
  const a = text.indexOf("{"), z = text.lastIndexOf("}");
  const r = a >= 0 && z > a ? JSON.parse(text.slice(a, z + 1)) : { found: false };
  return {
    r: { found: !!r.found, brand: str(r.brand, 120), name: str(r.name, 200), size: str(r.size, 40), confidence: ["high", "medium", "low"].includes(r.confidence) ? r.confidence : "low" },
    inTok: j.usage?.input_tokens || 0, outTok: j.usage?.output_tokens || 0, searches: j.usage?.server_tool_use?.web_search_requests || 0,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return reply(req, 405, { error: "method" });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, adminKey(), { auth: { persistSession: false } });

  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: ud, error: ue } = await admin.auth.getUser(jwt);
  if (ue || !ud?.user) return reply(req, 401, { error: "signin" });
  const uid = ud.user.id;
  const { data: mem, error: me } = await admin.from("members").select("household_id,role").eq("user_id", uid).limit(1);
  if (me) { console.error("members lookup failed", me.message); return reply(req, 502, { error: "failed" }); }
  if (!mem?.length) return reply(req, 403, { error: "household" });
  const role = mem[0].role, hid = mem[0].household_id;

  let body: any;
  try { body = await req.json(); } catch { return reply(req, 400, { error: "json" }); }
  const upc = normCode(body?.upc);
  if (!upc) return reply(req, 400, { error: "bad_code" });

  if (body?.action === "save") {
    if (role === "friend") return reply(req, 403, { error: "friend" });
    const bottle_id = str(body.bottle_id, 200), name = str(body.name, 300);
    if (!bottle_id || !name) return reply(req, 400, { error: "bottle" });
    const { data: cur } = await admin.from("upc_map").select("bottle_id,confirmations").eq("upc", upc).limit(1);
    const same = cur?.length && cur[0].bottle_id === bottle_id;
    const { error } = await admin.from("upc_map").upsert({
      upc, bottle_id, name, brand: str(body.brand, 200), lookup_title: str(body.title, 300), confirmed_by: uid, household_id: hid,
      confirmations: same ? (cur![0].confirmations || 1) + 1 : 1, updated_at: new Date().toISOString(),
    }, { onConflict: "upc" });
    if (error) { console.error("upc save failed", error.message); return reply(req, 502, { error: "failed" }); }
    return reply(req, 200, { saved: true, upc });
  }

  // 1. already confirmed
  const { data: hit } = await admin.from("upc_map").select("bottle_id,name,brand,confirmations").eq("upc", upc).limit(1);
  if (hit?.length) return reply(req, 200, { upc, known: hit[0] });

  // 2. free product databases
  const free = await freeLookup(upc);
  if (free.titles.length) return reply(req, 200, { upc, titles: free.titles, source: free.source });

  // 3. Claude, only for codes nobody knows (cached 30 days, counts toward the daily limit)
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return reply(req, 200, { upc, titles: [], source: "" });
  const ck = "upc:" + upc;
  const { data: old } = await admin.from("ai_analyses").select("result").eq("cache_key", ck).gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(1);
  let r: any = old?.length ? old[0].result : null;
  if (!r) {
    const { count } = await admin.from("ai_analyses").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("cached", false).gte("created_at", new Date(Date.now() - 864e5).toISOString());
    if ((count || 0) >= DAILY) return reply(req, 200, { upc, titles: [], source: "", limit: true });
    try {
      const a = await askClaude(apiKey, upc);
      r = a.r;
      const { error: ie } = await admin.from("ai_analyses").insert({ user_id: uid, household_id: hid, cache_key: ck, bottle_name: "Barcode " + upc, model: MODEL, result: r, input_tokens: a.inTok, output_tokens: a.outTok, searches: a.searches });
      if (ie) console.error("log insert failed", ie.message);
    } catch (e: any) {
      console.error("identify failed", e?.message, e?.detail || "");
      return reply(req, 200, { upc, titles: [], source: "", error: "ai_failed" });
    }
  }
  const t = r.found && r.name ? [(r.brand && !r.name.toLowerCase().includes(r.brand.toLowerCase()) ? r.brand + " " : "") + r.name] : [];
  return reply(req, 200, { upc, titles: t, source: t.length ? "claude" : "", ai: true, confidence: r.confidence || "" });
});
