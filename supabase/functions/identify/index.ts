// "identify" Edge Function - turns a scanned barcode (UPC/EAN) into a bottle for the Bottles tab of collection.fairclouds.com.
//
// action "lookup" {upc}: 1) barcodes people already confirmed (public.upc_map) -> {known}
//                        2) free product databases (UPCitemdb trial, Open Food Facts) -> {titles}
//                        3) only if those know nothing: Claude with web search -> {titles, ai:true}
//                           (logged in public.ai_analyses as "upc:<code>", reused for 30 days, counts toward the daily limit)
// action "save"   {upc, bottle_id, name, brand, title}: remembers which bottle a barcode is, for every user of the site.
// action "label"  {images: [data:image/jpeg;base64,...] (1-3 photos of one bottle: front, side, back), or the older {image}}:
//                 Claude reads them together (brand, producer, expression, proof, age, batch, bottle number, year, store pick) and says
//                 whether part of the label is out of view ("more"). Logged in public.ai_analyses, counts toward the daily limit once.
// action "pick"   {label: {...what "label" read}, cands: [{id, name, brand, place, years, rated}] (up to 30)}: Claude picks which
//                 catalog entry is the bottle on the label -> {pick: {id, confidence, why}}. Text only, small model, not counted
//                 toward the daily limit (it follows a "label" read that already was).
// Signed-in household members only; "friend" members can look up but not save.
// Secrets: ANTHROPIC_API_KEY (optional here: without it step 3 is skipped), AI_MODEL, AI_DAILY_LIMIT, as for "analyze".

import { createClient } from "jsr:@supabase/supabase-js@2";

const MODEL = Deno.env.get("AI_MODEL") || "claude-sonnet-5-5";
const PICK_MODEL = Deno.env.get("AI_PICK_MODEL") || "claude-haiku-5-5";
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

const LABEL_PROMPT = `These are phone photos of ONE whiskey bottle, usually taken in a store or at home: the front label first, then possibly a side or the back. Labels often wrap around the bottle, so read every photo together and combine what they show.
Answer with ONLY one JSON object:
{"found": true|false, "brand": "brand as printed, e.g. 'Murray Hill Club'", "producer": "company or distillery as printed, e.g. 'Jos. A. Magnus & Co.', or ''",
 "place": "city and state of the producer if printed, e.g. 'Holland, MI', or ''", "name": "expression name only, without the brand and without taglines or descriptions, e.g. 'Special Release', '12 Year', 'Antique 107', or ''",
 "full_name": "brand + expression as a shopper would say it, no taglines (e.g. 'W.L. Weller 12 Year', not 'Weller 12 Year The Original Wheated Bourbon')",
 "proof": "number as printed, or '' (convert ABV x2 if only ABV is shown; proof is often printed sideways along the label edge)", "age": "e.g. '12 Year' or ''",
 "batch": "batch code or number as printed (handwritten counts), or ''", "bottle_no": "individual bottle number as printed (e.g. 'Bottle No 4171'), or ''",
 "year": "release or vintage year if printed, or ''", "single_barrel": true|false, "barrel": "barrel number if printed, or ''",
 "store_pick": "store, club or private selection name if the label or a sticker shows one, or ''", "size": "", "other": "other notable label text (taglines, bottled-in-bond, finish, warehouse), or ''",
 "more": true|false, "confidence": "high"|"medium"|"low"}
"more" is true when the label clearly continues out of view in every photo (text or a field such as 'Batch No.' or 'Bottle No.' is cut off at an edge, or the label wraps around the bottle and the hidden part likely holds batch, bottle number, proof or age). It is false when the photos cover the label well enough.
If it is not a whiskey label, or the text can't be read, set found false and say why in "other". Never guess text you can't see.`;

async function readLabel(key: string, imgs: { media: string; data: string }[]) {
  const content: any[] = imgs.map((im) => ({ type: "image", source: { type: "base64", media_type: im.media, data: im.data } }));
  content.push({ type: "text", text: LABEL_PROMPT + (imgs.length > 1 ? `\n(${imgs.length} photos of the same bottle.)` : "") });
  const body = { model: MODEL, max_tokens: 800, messages: [{ role: "user", content }] };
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
  const f = (k: string, m = 120) => str(r[k] == null ? "" : String(r[k]), m);
  return {
    r: { found: !!r.found, brand: f("brand"), producer: f("producer"), place: f("place", 80), name: f("name", 200), full_name: f("full_name", 200), proof: f("proof", 20), age: f("age", 40),
      batch: f("batch", 60), bottle_no: f("bottle_no", 40), year: f("year", 20), more: !!r.more, photos: imgs.length,
      single_barrel: !!r.single_barrel, barrel: f("barrel", 40), store_pick: f("store_pick"), size: f("size", 30), other: f("other", 300),
      confidence: ["high", "medium", "low"].includes(r.confidence) ? r.confidence : "low" },
    inTok: j.usage?.input_tokens || 0, outTok: j.usage?.output_tokens || 0,
  };
}

const PICK_PROMPT = `A whiskey label was read from phone photos (JSON below, "label"). Below it is a numbered shortlist of catalog entries ("cands").
Entries marked rated:true are curated bottles. The rest come from the US federal label-approval registry: their names are often messy
(filing notes, "750ml", "02", "crop", taglines, the brand repeated), and one product can appear several times.
Pick the ONE entry that is the same product as the label: same brand and same expression. Age statements and named
expressions (e.g. "12 Year", "Special Release", "Rare Breed", "Tribute Series") must agree; batch numbers, bottle numbers and years
of a recurring release do not make it a different product. When a rated entry and a registry entry are the same product, pick the rated one.
When the label shows only the brand's flagship (no expression name), pick the entry that is the plain brand product.
If no entry is that product, answer with id "".
Answer with ONLY a JSON object: {"id": "<id from the list or empty>", "confidence": "high"|"medium"|"low", "why": "one short sentence"}`;

async function pickBottle(key: string, label: Record<string, unknown>, cands: Record<string, unknown>[]) {
  const text = PICK_PROMPT + "\n\nlabel: " + JSON.stringify(label) + "\n\ncands:\n" + cands.map((c, i) => (i + 1) + ". " + JSON.stringify(c)).join("\n");
  const body = { model: PICK_MODEL, max_tokens: 200, messages: [{ role: "user", content: text }] };
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 30_000);
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: ctl.signal, headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify(body) });
  } finally { clearTimeout(t); }
  if (!res.ok) throw Object.assign(new Error("Claude API " + res.status), { status: res.status, detail: (await res.text()).slice(0, 300) });
  const j = await res.json();
  let out = "";
  for (const b of j.content || []) if (b.type === "text") out += b.text;
  const a = out.indexOf("{"), z = out.lastIndexOf("}");
  const r = a >= 0 && z > a ? JSON.parse(out.slice(a, z + 1)) : {};
  const id = str(r.id, 200);
  return { id: cands.some((c) => c.id === id) ? id : "", confidence: ["high", "medium", "low"].includes(r.confidence) ? r.confidence : "low", why: str(r.why, 200) };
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
  if (body?.action === "pick") {
    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return reply(req, 503, { error: "not_configured" });
    const Lr = body.label && typeof body.label === "object" ? body.label : null;
    const raw = Array.isArray(body.cands) ? body.cands.slice(0, 30) : [];
    if (!Lr || !raw.length) return reply(req, 400, { error: "pick" });
    const label: Record<string, string> = {};
    for (const k of ["brand", "producer", "place", "name", "full_name", "proof", "age", "year", "store_pick", "other"]) { const v = str(Lr[k] == null ? "" : String(Lr[k]), 300); if (v) label[k] = v; }
    const cands = raw.map((c: any) => ({ id: str(c?.id, 200), name: str(c?.name, 200), brand: str(c?.brand, 120), place: str(c?.place, 60), years: str(c?.years, 20), rated: !!c?.rated })).filter((c: any) => c.id && c.name);
    if (!cands.length) return reply(req, 400, { error: "pick" });
    try {
      return reply(req, 200, { pick: await pickBottle(apiKey, label, cands) });
    } catch (e: any) {
      console.error("pick failed", e?.message, e?.detail || "");
      return reply(req, 502, { error: e?.status === 429 || e?.status === 529 ? "busy" : "failed" });
    }
  }
  if (body?.action === "label") {
    const raw: unknown[] = Array.isArray(body.images) ? body.images : [body.image];
    if (!raw.length || raw.length > 3) return reply(req, 400, { error: "bad_image" });
    const imgs: { media: string; data: string }[] = [];
    let total = 0;
    for (const x of raw) {
      const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(typeof x === "string" ? x : "");
      if (!m || m[2].length > 3_000_000) return reply(req, 400, { error: "bad_image" });
      total += m[2].length; imgs.push({ media: m[1], data: m[2] });
    }
    if (total > 7_000_000) return reply(req, 400, { error: "bad_image" });
    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return reply(req, 503, { error: "not_configured" });
    const { count } = await admin.from("ai_analyses").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("cached", false).gte("created_at", new Date(Date.now() - 864e5).toISOString());
    if ((count || 0) >= DAILY) return reply(req, 429, { error: "limit", limit: DAILY });
    try {
      const a = await readLabel(apiKey, imgs);
      const { error: ie } = await admin.from("ai_analyses").insert({ user_id: uid, household_id: hid, cache_key: "label:" + crypto.randomUUID(), bottle_name: "Label photo: " + (a.r.full_name || a.r.name || "unreadable").slice(0, 250), model: MODEL, result: a.r, input_tokens: a.inTok, output_tokens: a.outTok, searches: 0 });
      if (ie) console.error("log insert failed", ie.message);
      return reply(req, 200, { label: a.r });
    } catch (e: any) {
      console.error("label read failed", e?.message, e?.detail || "");
      const st = e?.status;
      return reply(req, 502, { error: st === 401 ? "bad_key" : st === 429 || st === 529 ? "busy" : "failed" });
    }
  }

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
