// "analyze" Edge Function - live Claude analysis for the Shop tab of collection.fairclouds.com.
//
// The browser sends one bottle, the person's collector profile and how the bottle sits in their collections.
// This function checks who is asking (signed-in household member), looks for a recent identical answer (cache),
// enforces a per-person daily limit, then asks Claude (with web search for current releases, availability and prices)
// and returns a small JSON verdict. Every answer is logged in public.ai_analyses with its token and search counts.
// Every answer is also kept as a saved review the household can read again later (bottle_id, by_name, context).
// mode "shelf": the browser sends a summary of the whole household shelf instead of one bottle and Claude writes a
// shelf review (cache key "shelf:<hash>", so the row's kind is 'shelf'). Same sign-in, limit and logging.
//
// Secrets / settings (Supabase dashboard > Edge Functions > Secrets):
//   ANTHROPIC_API_KEY   required. Without it the function answers 503 {error:"not_configured"} and the site
//                       quietly shows only the built-in ratings.
//   AI_MODEL            optional, default claude-sonnet-5-5
//   AI_DAILY_LIMIT      optional, default 25 fresh analyses per person per 24 hours (cache hits are free); set to 100
//   AI_MAX_SEARCHES     optional, default 3 web searches per analysis (0 turns web search off)
//   AI_ALLOW_FRIENDS    optional, "1" lets read-only "friend" members use it too (default: owner/member only)
// SUPABASE_URL and SUPABASE_SECRET_KEYS are provided by Supabase automatically.

import { createClient } from "jsr:@supabase/supabase-js@2";

const MODEL = Deno.env.get("AI_MODEL") || "claude-sonnet-5-5";
const DAILY = Number(Deno.env.get("AI_DAILY_LIMIT") || 25);
const SEARCHES = Number(Deno.env.get("AI_MAX_SEARCHES") ?? 3);
const FRIENDS = Deno.env.get("AI_ALLOW_FRIENDS") === "1";
const CACHE_DAYS = 7;
const ORIGINS = ["https://collection.fairclouds.com", "http://localhost:8000", "http://127.0.0.1:8000"];

// Server-side key that bypasses row-level security. New projects use SUPABASE_SECRET_KEYS (a JSON dictionary of
// sb_secret_... keys); the legacy SUPABASE_SERVICE_ROLE_KEY JWT is only a fallback and stops working once legacy keys are off.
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
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
function reply(req: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
}

// ---------- input clean-up (everything from the browser is untrusted) ----------
function str(v: unknown, max = 200): string { return typeof v === "string" ? v.slice(0, max).trim() : typeof v === "number" ? String(v) : ""; }
function num(v: unknown): number | null { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 100000 ? n : null; }
function list(v: unknown, max = 20, len = 60): string[] { return Array.isArray(v) ? v.slice(0, max).map((x) => str(x, len)).filter(Boolean) : []; }

function cleanProfile(pr: any) {
  pr = pr || {};
  return {
    collectorType: str(pr.type, 40), proofLow: num(pr.lo), proofHigh: num(pr.hi),
    likes: list(pr.likes), avoids: list(pr.avoids), styles: list(pr.styles), producers: list(pr.producers, 30),
    interests: list(pr.interests), maxPerBottle: num(pr.ceiling), state: str(pr.state, 40), notes: str(pr.notes, 400),
  };
}

// the whole shelf, summarised in the browser (names, counts and the app's own ratings; nothing private)
function cleanShelf(b: any) {
  const s = b?.shelf || {};
  const z = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n) : null; };
  return {
    bottles: (Array.isArray(s.bottles) ? s.bottles.slice(0, 200) : []).map((x: any) => ({
      name: str(x.name, 160), count: num(x.n) || 1, open: Math.min(num(x.open) || 0, 99), producer: str(x.producer, 80), style: str(x.style, 30),
      proof: num(x.proof), age: str(x.age, 30), rarity: str(x.rarity, 30), collectability: z(x.sc), typicalRetail: num(x.msrp), addedBy: str(x.by, 40),
    })).filter((x: any) => x.name),
    stoppersOrAccessories: num(s.stoppers) || 0, finishedBottles: num(s.finished) || 0,
    sets: (Array.isArray(s.sets) ? s.sets.slice(0, 12) : []).map((c: any) => ({ name: str(c.name, 120), goal: str(c.label, 80), have: num(c.have) || 0, total: num(c.total) || 0, missing: list(c.missing, 6, 100) })),
    appStats: { shelfScore: z(s.score), unicorns: num(s.unicorns) || 0, averageProof: num(s.avgProof) },
    household: list(s.household, 6, 40),
    profile: cleanProfile(b?.profile),
    fresh: !!b?.fresh,
  };
}

function cleanInput(b: any) {
  const bo = b?.bottle || {};
  const pr = b?.profile || {};
  const cx = b?.context || {};
  return {
    bottle: {
      name: str(bo.name, 200), brand: str(bo.brand, 120), producer: str(bo.producer, 120), type: str(bo.cat, 40),
      proof: num(bo.proof), age: str(bo.age, 40), year: num(bo.year), place: str(bo.place, 60),
      labelYears: str(bo.labelYears, 20), source: str(bo.src, 20),
      builtIn: bo.guide ? { score: num(bo.guide.score), take: str(bo.guide.take, 400), release: str(bo.guide.release, 60), availability: str(bo.guide.availability, 60), msrp: num(bo.guide.msrp) } : null,
    },
    profile: cleanProfile(pr),
    context: {
      haveIt: !!cx.have, onWishlist: !!cx.want, householdOwner: str(cx.owner, 80),
      shelfPrice: num(cx.price), maxAllIn: num(cx.max),
      collections: Array.isArray(cx.collections) ? cx.collections.slice(0, 12).map((c: any) => ({ name: str(c.name, 120), status: str(c.status, 20), countsTowardGoal: !!c.inGoal, goalProgress: str(c.progress, 40) })) : [],
      appVerdict: str(cx.verdict, 20),
      readFromLabelPhoto: str(cx.label, 400),
    },
    fresh: !!b?.fresh,
    id: str(bo.id, 200),
  };
}

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

// ---------- the prompt ----------
const SYSTEM = `You are the in-store advisor inside a bourbon and American whiskey collection app. The person is standing in a store, looking at a bottle on the shelf, and reading your answer on a phone. Be quick, concrete and honest.

Judge two things:
1. COLLECTABILITY for a typical American whiskey collector: scarcity/allocation, release type (core, annual limited, one-off, single barrel, store pick), age statement, producer prestige, secondary-market demand and value retention, whether it belongs to a series people try to complete, and whether it is discontinued. This rating describes the expression for any collector: never lower it because this person owns it or it does not suit their taste.
2. FIT FOR THIS PERSON: their collector type, proof range, flavours they like and avoid, preferred styles and producers, what they like collecting, their per-bottle spending ceiling, and how the bottle sits in their own collections (the app's verdict and goals are given; a bottle that fills a missing slot in an Active collection matters a lot; a bottle they or their household already own is normally a pass unless they collect duplicates).

Use web search when it would change the answer: recent or 2025-2026 releases you may not know, current availability, typical current retail and secondary prices, a discontinuation or re-release, or which state the person shops in (control states such as Ohio set fixed retail prices). Do at most a few searches. If the bottle is obscure or ambiguous (for example a federal label-registry name), say what it probably is and lower your confidence rather than inventing details. Never invent batch numbers, proofs or prices; give ranges and say "about" when unsure.

Answer with ONLY one JSON object, no markdown, no text before or after it:
{
 "call": "grab" | "consider" | "pass",
 "headline": "max 8 words, plain",
 "why": "1-2 short sentences that decide it for this person",
 "collectability": {
   "score": 0-100, "label": "Everyday pour" | "Worth a look" | "Collectible" | "Highly collectible" | "Trophy",
   "summary": "2-3 sentences on why collectors do or don't want this expression, independent of this person",
   "factors": ["2-5 short chips like 'Annual release', 'Allocated', '15 year age statement'"],
   "breakdown": {
     "scarcity": {"score": 1-5, "note": "how hard it is to find and why (production size, allocation, release pattern)"},
     "demand": {"score": 1-5, "note": "how hard collectors chase it"},
     "value": {"score": 1-5, "note": "does it hold or gain value after purchase; secondary vs retail"},
     "series": {"score": 1-5, "note": "part of a line, vertical or annual run people complete? which one"},
     "prestige": {"score": 1-5, "note": "producer and label reputation"}
   },
   "trend": "rising" | "steady" | "falling",
   "trend_note": "1 sentence on where collector interest and prices are heading",
   "look_for": "what separates a better example: batch/year, label or bottle details, store picks, box/tube, fill level; '' if nothing",
   "keep_or_open": "1 sentence: drink it, or keep sealed, and why",
   "similar": ["0-3 expressions collectors pair with or compare to it"]
 },
 "for_you": {"score": 0-100, "summary": "1 sentence", "pros": ["0-3 short"], "cons": ["0-3 short"]},
 "price": {"typical_retail": "e.g. 'about $60-70' or ''", "secondary": "e.g. 'about $150-200' or ''", "shelf_verdict": "if a shelf price was given: is it fair? else ''"},
 "facts": {"proof": "", "age": "", "mashbill": "", "release": "", "availability": ""},
 "recent": "anything new from 2025-2026 worth knowing, or ''",
 "confidence": "high" | "medium" | "low"
}
Score bands: 0-29 Everyday pour, 30-49 Worth a look, 50-69 Collectible, 70-84 Highly collectible, 85-100 Trophy. "grab" = buy it now if the price is sane; "consider" = good but not essential, or only at the right price; "pass" = skip.`;

function userText(i: ReturnType<typeof cleanInput>) {
  const today = new Date().toISOString().slice(0, 10);
  return `Today is ${today}.

BOTTLE ON THE SHELF
${JSON.stringify(i.bottle, null, 1)}

THIS PERSON'S COLLECTOR PROFILE (empty fields = not set)
${JSON.stringify(i.profile, null, 1)}

HOW IT SITS IN THEIR COLLECTIONS (from the app)
${JSON.stringify(i.context, null, 1)}

"builtIn" (if present) is the app's own static rating; agree or disagree with it based on what you know and find.
"readFromLabelPhoto" (if present) is what was read from the actual bottle on the shelf (batch, year, proof, store pick): judge that specific bottle where it matters.`;
}

// ---------- the shelf review prompt ----------
const SHELF_SYSTEM = `You are the resident expert inside a bourbon and American whiskey collection app. A household has asked you to review their whole shelf: what they own right now. They will read this at home, probably more than once, and may show it to friends. Be warm, specific and honest; talk about their actual bottles by name. No generic advice.

You get every bottle (with count, open or sealed, producer, style, proof, age, the app's rarity and collectability ratings, typical retail), the sets they are working on with what is missing, the app's own stats, the household members' names and the asking person's collector profile. "rarity" is the app's availability rating: Unicorn = very hard to find, Allocated, Limited, Store shelf. Treat accessories such as Blanton's stoppers as part of a set, not as bottles.

Use web search only if it would change a recommendation (a recent release, current availability or price). At most two searches. Never invent prices, proofs or release details; give ranges and say "about" when unsure.

Answer with ONLY one JSON object, no markdown, no text before or after it:
{
 "title": "a short, fun name for this shelf's character, max 6 words",
 "summary": "3-4 sentences: what this shelf is, what it says about the people who built it, how good it is",
 "grade": "A+" | "A" | "A-" | "B+" | "B" | "B-" | "C+" | "C" | "C-",
 "grade_note": "1 sentence: what the grade is for (depth, rarity, balance, value) and what would raise it",
 "highlights": ["3-5 short points on what is strong, naming bottles"],
 "weak_spots": ["2-4 short points on gaps or imbalances (styles, producers, proof range, too many of one thing)"],
 "next_bottles": [{"name": "a real expression", "why": "1 sentence tied to their shelf", "typical_price": "about $X or ''", "hunt": "easy" | "hunt" | "unicorn"}],
 "open_now": ["0-3 bottles from their shelf that are best enjoyed rather than kept sealed, each 'Name: short reason'"],
 "keep_sealed": ["0-3 bottles from their shelf worth keeping sealed, each 'Name: short reason'"],
 "household": "1-2 sentences on how the shelf serves the household members (different proof or style tastes if the data shows it), or ''",
 "value_note": "1-2 sentences on retail versus collector value; which bottles carry it",
 "fun_fact": "1 surprising or delightful observation about this particular shelf",
 "confidence": "high" | "medium" | "low"
}
Give 3-5 next_bottles, at least one easy to find. Do not recommend anything already on the shelf.`;

function shelfText(i: ReturnType<typeof cleanShelf>) {
  const today = new Date().toISOString().slice(0, 10);
  const { fresh: _f, profile, ...shelf } = i;
  return `Today is ${today}.

THE SHELF
${JSON.stringify(shelf, null, 1)}

THE ASKING PERSON'S COLLECTOR PROFILE (empty fields = not set)
${JSON.stringify(profile, null, 1)}`;
}

function clampShelf(r: any) {
  const s = (v: any, m = 400) => (typeof v === "string" ? v.slice(0, m) : "");
  const l = (v: any, k = 5, m = 200) => (Array.isArray(v) ? v.slice(0, k).map((x) => s(x, m)).filter(Boolean) : []);
  const grades = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-"];
  return {
    title: s(r.title, 60), summary: s(r.summary, 900), grade: grades.includes(r.grade) ? r.grade : "", grade_note: s(r.grade_note, 300),
    highlights: l(r.highlights, 5), weak_spots: l(r.weak_spots, 4),
    next_bottles: (Array.isArray(r.next_bottles) ? r.next_bottles.slice(0, 5) : []).map((x: any) => ({
      name: s(x?.name, 100), why: s(x?.why, 300), typical_price: s(x?.typical_price, 40), hunt: ["easy", "hunt", "unicorn"].includes(x?.hunt) ? x.hunt : "",
    })).filter((x: any) => x.name),
    open_now: l(r.open_now, 3), keep_sealed: l(r.keep_sealed, 3),
    household: s(r.household, 400), value_note: s(r.value_note, 400), fun_fact: s(r.fun_fact, 300),
    confidence: ["high", "medium", "low"].includes(r.confidence) ? r.confidence : "medium",
  };
}

function parseJson(text: string) {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("no JSON in the answer");
  return JSON.parse(text.slice(a, b + 1));
}
function clampResult(r: any) {
  const n = (v: any) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  const s = (v: any, m = 400) => (typeof v === "string" ? v.slice(0, m) : "");
  const l = (v: any, k = 5) => (Array.isArray(v) ? v.slice(0, k).map((x) => s(x, 80)).filter(Boolean) : []);
  const c = r.collectability || {}, f = r.for_you || {}, p = r.price || {}, fa = r.facts || {}, bd = c.breakdown || {};
  const b5 = (x: any) => ({ score: Math.max(0, Math.min(5, Math.round(Number(x?.score) || 0))), note: s(x?.note, 240) });
  return {
    call: ["grab", "consider", "pass"].includes(r.call) ? r.call : "consider",
    headline: s(r.headline, 80), why: s(r.why, 400),
    collectability: {
      score: n(c.score), label: s(c.label, 30), summary: s(c.summary, 600), factors: l(c.factors),
      breakdown: { scarcity: b5(bd.scarcity), demand: b5(bd.demand), value: b5(bd.value), series: b5(bd.series), prestige: b5(bd.prestige) },
      trend: ["rising", "steady", "falling"].includes(c.trend) ? c.trend : "", trend_note: s(c.trend_note, 240),
      look_for: s(c.look_for, 400), keep_or_open: s(c.keep_or_open, 240), similar: l(c.similar, 3),
    },
    for_you: { score: n(f.score), summary: s(f.summary), pros: l(f.pros, 3), cons: l(f.cons, 3) },
    price: { typical_retail: s(p.typical_retail, 60), secondary: s(p.secondary, 60), shelf_verdict: s(p.shelf_verdict, 200) },
    facts: { proof: s(fa.proof, 40), age: s(fa.age, 40), mashbill: s(fa.mashbill, 80), release: s(fa.release, 80), availability: s(fa.availability, 80) },
    recent: s(r.recent, 300),
    confidence: ["high", "medium", "low"].includes(r.confidence) ? r.confidence : "medium",
  };
}

async function askClaude(key: string, ask: { system: string; text: string; clamp: (r: any) => any; state: string; searches: number; maxTokens: number }) {
  const tools: any[] = [];
  if (ask.searches > 0) {
    const t: any = { type: "web_search_20260318", name: "web_search", max_uses: ask.searches };
    t.user_location = { type: "approximate", country: "US", timezone: "America/New_York" };
    if (ask.state) t.user_location.region = ask.state;
    tools.push(t);
  }
  const messages: any[] = [{ role: "user", content: ask.text }];
  let inTok = 0, outTok = 0, searches = 0, text = "", stop = "", last: any[] = [];
  const sources: { url: string; title: string }[] = [];
  const seen = new Set<string>();
  async function run() {
    text = "";
    for (let turn = 0; turn < 4; turn++) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 100_000);
      let res: Response;
      try {
        res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST", signal: ctl.signal,
          headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: MODEL, max_tokens: ask.maxTokens, system: ask.system, messages, ...(tools.length ? { tools } : {}) }),
        });
      } finally { clearTimeout(timer); }
      if (!res.ok) {
        const t = await res.text();
        throw Object.assign(new Error("Claude API " + res.status), { status: res.status, detail: t.slice(0, 500) });
      }
      const j = await res.json();
      inTok += j.usage?.input_tokens || 0; outTok += j.usage?.output_tokens || 0;
      searches += j.usage?.server_tool_use?.web_search_requests || 0;
      stop = j.stop_reason || ""; last = j.content || [];
      for (const blk of last) {
        if (blk.type === "text") {
          text += blk.text;
          for (const c of blk.citations || []) if (c.url && !seen.has(c.url)) { seen.add(c.url); sources.push({ url: c.url, title: String(c.title || "").slice(0, 120) }); }
        } else if (blk.type === "web_search_tool_result" && Array.isArray(blk.content)) {
          for (const r of blk.content) if (r.url && !seen.has(r.url) && sources.length < 8) { seen.add(r.url); sources.push({ url: r.url, title: String(r.title || "").slice(0, 120) }); }
        }
      }
      if (stop === "pause_turn") { messages.push({ role: "assistant", content: last }); text = ""; continue; }
      break;
    }
  }
  await run();
  let result: any;
  try { result = ask.clamp(parseJson(text)); } catch {
    // the answer had no usable JSON (cut off, or prose only): log why, then ask once more for the JSON alone
    console.error("no JSON, stop_reason", stop, "text", text.slice(0, 300).replace(/\s+/g, " "));
    if (stop !== "max_tokens" && last.length) {
      messages.push({ role: "assistant", content: last });
      messages.push({ role: "user", content: "Reply now with only the JSON object described in your instructions: no more searching, no text before or after it." });
    } else {
      messages.length = 0;   // cut off: start over and ask for a shorter answer
      messages.push({ role: "user", content: ask.text + "\n\nKeep every field short so the whole JSON object fits." });
    }
    await run();
    try { result = ask.clamp(parseJson(text)); } catch (e) { console.error("still no JSON, stop_reason", stop, "text", text.slice(0, 300).replace(/\s+/g, " ")); throw e; }
  }
  return { result, sources: sources.slice(0, 6), inTok, outTok, searches };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return reply(req, 405, { error: "method" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, adminKey(), { auth: { persistSession: false } });

  // who is asking
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: ud, error: ue } = await admin.auth.getUser(jwt);
  if (ue || !ud?.user) return reply(req, 401, { error: "signin" });
  const uid = ud.user.id;
  const { data: mem, error: me } = await admin.from("members").select("household_id,role,display_name").eq("user_id", uid).limit(1);
  if (me) { console.error("members lookup failed", me.message); return reply(req, 502, { error: "failed" }); }
  if (!mem?.length) return reply(req, 403, { error: "household" });
  if (mem[0].role === "friend" && !FRIENDS) return reply(req, 403, { error: "friend" });
  const hid = mem[0].household_id, byName = String(mem[0].display_name || "").slice(0, 80);

  let body: any;
  try { body = await req.json(); } catch { return reply(req, 400, { error: "json" }); }
  const shelfMode = body?.mode === "shelf";
  let key: string, ask: Parameters<typeof askClaude>[1], fresh: boolean, label: string, bottleId = "", context: Record<string, unknown> = {};
  if (shelfMode) {
    const sh = cleanShelf(body);
    if (!sh.bottles.length) return reply(req, 400, { error: "shelf" });
    key = "shelf:" + await sha(JSON.stringify({ v: 1, m: MODEL, s: sh.bottles, x: sh.sets, p: sh.profile }));
    ask = { system: SHELF_SYSTEM, text: shelfText(sh), clamp: clampShelf, state: sh.profile.state, searches: Math.min(SEARCHES, 2), maxTokens: 6000 };
    fresh = sh.fresh;
    const n = sh.bottles.reduce((t: number, x: any) => t + (x.count || 1), 0);
    label = "Shelf review (" + n + " bottle" + (n === 1 ? "" : "s") + ")";
    context = { bottles: n, sets: sh.sets.length, score: sh.appStats.shelfScore, unicorns: sh.appStats.unicorns };
  } else {
    const input = cleanInput(body);
    if (!input.bottle.name) return reply(req, 400, { error: "bottle" });
    key = await sha(JSON.stringify({ v: 2, m: MODEL, b: input.bottle, p: input.profile, c: input.context }));
    ask = { system: SYSTEM, text: userText(input), clamp: clampResult, state: input.profile.state, searches: SEARCHES, maxTokens: 2500 };
    fresh = input.fresh; label = input.bottle.name; bottleId = input.id;
    context = { price: input.context.shelfPrice, have: input.context.haveIt, want: input.context.onWishlist, label: input.context.readFromLabelPhoto || undefined };
  }

  // same question recently? answer from the log, free
  if (!fresh) {
    const since = new Date(Date.now() - CACHE_DAYS * 864e5).toISOString();
    const { data: hit } = await admin.from("ai_analyses").select("id,result,sources,created_at,model,by_name").eq("user_id", uid).eq("cache_key", key).eq("cached", false).gte("created_at", since).order("created_at", { ascending: false }).limit(1);
    if (hit?.length) {
      // an older row saved before reviews carried their bottle: link it now so it shows on the bottle card
      if (bottleId) await admin.from("ai_analyses").update({ bottle_id: bottleId }).eq("id", hit[0].id).eq("bottle_id", "");
      return reply(req, 200, { ...hit[0], fromCache: true });
    }
  }

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return reply(req, 503, { error: "not_configured" });

  // daily limit (fresh calls only)
  const day = new Date(Date.now() - 864e5).toISOString();
  const { count } = await admin.from("ai_analyses").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("cached", false).gte("created_at", day);
  if ((count || 0) >= DAILY) return reply(req, 429, { error: "limit", limit: DAILY });

  try {
    const a = await askClaude(apiKey, ask);
    const created_at = new Date().toISOString();
    const { data: row, error: ie } = await admin.from("ai_analyses").insert({
      user_id: uid, household_id: hid, cache_key: key, bottle_name: label, model: MODEL, bottle_id: bottleId, by_name: byName, context,
      result: a.result, sources: a.sources, input_tokens: a.inTok, output_tokens: a.outTok, searches: a.searches, created_at,
    }).select("id").single();
    if (ie) console.error("log insert failed", ie.message);
    return reply(req, 200, { id: row?.id, result: a.result, sources: a.sources, created_at, model: MODEL, by_name: byName, fromCache: false, left: Math.max(0, DAILY - (count || 0) - 1) });
  } catch (e: any) {
    console.error("analyze failed", e?.message, e?.detail || "");
    const st = e?.status;
    return reply(req, 502, { error: st === 401 ? "bad_key" : st === 429 || st === 529 ? "busy" : "failed" });
  }
});
