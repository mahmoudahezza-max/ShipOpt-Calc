// ShipOpt Calc chatbot — Cloudflare Worker (free tier)
// Required bindings (set in wrangler.toml):
//   - AI binding: Workers AI (free tier, no API key needed)
//   - KV namespace binding: CHAT_LIMITS (daily limits, user profiles, question logs)
// Auth: visitors sign in with Google (Google Identity Services) before chatting.
// The widget sends the Google ID token as a Bearer token; this Worker verifies
// it against Google's public keys, then uses the Google account id (sub) as the
// visitor id. Daily limit is 5 questions per signed-in visitor.
// Public endpoints (all require a valid Google ID token):
//   - GET  /limit                              -> { remaining, limit }
//   - POST /chat { message }                    -> { reply, remaining }
//     or { error: "limit", remaining: 0 } when the daily limit is reached.
// Admin endpoints (only the owner's Google account, ADMIN_EMAIL):
//   - GET  /admin/users                         -> list of signed-in visitors
//   - GET  /admin/user?sub=<google-sub>         -> that visitor's questions
//   - DELETE /admin/log?sub=<google-sub>&ts=<iso-ts> -> delete one logged question (admin only)

const DAILY_LIMIT = 5;
const AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const ALLOWED_ORIGIN = "https://mahmoudahezza-max.github.io";
const GOOGLE_CLIENT_ID = "479303717530-jsmngnpu2hd7jhsc8rbnarpugtnm1agr.apps.googleusercontent.com";
const ADMIN_EMAIL = "mahmoudahezza@gmail.com";

const KNOWLEDGE = `# ShipOpt Calc — Chatbot Knowledge Base

> Single source of truth for the ShipOpt Calc website chatbot.
> The bot answers ONLY from this file. If a question is outside it, it says so
> and points the visitor to WhatsApp. No invented numbers, prices, dates or promises.
> Bot replies in the visitor's own language and dialect: if they write Egyptian
> Arabic, reply in Egyptian Arabic; if they write English, reply in English.
> Short, clear, step-by-step explanations. If the visitor describes a problem in
> their own words (for example "طلعلي كذا" or "الزرار مش شغال"), map it to the
> matching error in section 5 and walk them through the fix.
> To use the chatbot, the visitor signs in with their Google account first.
> Limit: 5 questions per signed-in visitor per day (the widget shows the
> remaining count).

## 1. What is ShipOpt?

- **ShipOpt = Ship Optimization.** Created by **Eng. Mahmoud Hezza**, naval architecture
  and marine engineering.
- In Arabic, his name is written exactly **محمود حزه**. Always use this exact spelling when writing his name in Arabic; never write هزاع or any other spelling.
- It is an **owner-centred design-selection service using Operations Research**,
  not a shipyard construction tool.
- It finds the **Optimal** design, not the Optimum: the best design **for that
  specific owner's requirements**, not an absolute best.
- Why Operations Research: a human designer (or an AI) is limited to what it
  learned before, so it sees only part of the possibilities. Operations Research
  evaluates **all** design cases together and picks the best one.

## 2. How ShipOpt works — the two stages

### Stage 1 — find the optimal preliminary design
1. Zoom meeting with the **ship owner**: learn the requirements and the ship's function.
2. With economics in mind, make a preliminary design on paper.
3. Save all that data.
4. Collect **historical data** for as many ships as possible (up to **2,000 ships**),
   including cases close to the Stage 1 range, such as sister ships.
5. **Brute force** (the Operations Research method): every design has at least
   **7 parameters**. Each parameter is compared with the other six:
   - **21 pairwise relations** per design (C(7,2)).
   - For 2,000 designs: **42,000 pairwise cases**.
   - All possible parameter combinations (except the empty set): **127** (2^7 − 1).
   - Total: 2,000 × 127 = **254,000 design cases** (more than 250,000).
6. Graphs, statistics, equations and Excel analysis pick the best design on
   **two criteria together: Safety, and High Performance + Economical**.
   Performance and economics are both counted; a design that loses money is not
   acceptable even if it is fast.

### Reconciling safety and economy
- The safest design and the most economical design are usually different.
- They are reconciled with a **Factor of Safety agreed with the owner**, following
  the rules of the classification society (Class).
- Minimum acceptable GM = regulatory minimum GM × the agreed factor of safety.
- A higher factor pushes the result away from maximum economy and toward
  maximum safety.

### Stage 2 — approval
1. Take the optimal design found in Stage 1.
2. Second meeting with the owner.
3. Do **all calculations**, including the full economic calculations.
4. Run **simulations** (e.g. in Maxsurf or similar software), test the design,
   improve it and modify it.
5. Get the **owner's approval** before proceeding.

## 3. ShipOpt Calc — the calculator on this website

- A **preliminary optimal-design calculator**. It does Stage 1 in the browser:
  enter the owner's requirements, upload historical data of a close sister ship,
  and it brute-forces every design case and returns the optimal design for the
  owner's economic goal and the agreed factor of safety.
- The page is bilingual (Arabic / English toggle) and has Arabic and English
  explainer videos at the top, right after the site name, before any calculations.

### Step 1 — Owner requirements
These come from the first meeting with the owner. **DWT is required**; the rest
are optional, but the more entered, the more accurate the result.
- Vessel type: any, Bulk Carrier, Tanker, Container Ship, General Cargo, Ro-Ro, Tug, Other.
- Required deadweight **DWT** (tonnes) — required.
- Required service speed (knots).
- Maximum allowed draft (m) — if the owner has a draft limit (port or canal).
- Build budget (optional) — cases above it are excluded.
- Owner's primary economic goal — choose ONE: maximum speed, minimum fuel
  consumption, minimum build cost, or maximum deadweight. The economic ranking
  changes with this choice.
- Classification society.
- Agreed factor of safety — default **1.5**. 1.0 means the regulatory minimum
  safety; higher means more safety.
- Regulatory minimum GM — default **0.15 m**; adjust per society.
- Search range around DWT — default **30%**; historical ships within this range
  are analysed.
- Baseline block coefficient **Cb** — default **0.82** (bulk carriers typically
  0.80–0.84).
- Specific fuel consumption **SFOC** — default **0.18 kg/kWh**.
- Maximum installed engine power (kW, optional) — if not given, taken as the
  highest power in the data.

### Step 2 — Historical data of a close sister ship
- Upload a **CSV, XLSX or XLS** file with reference ships. Columns are detected
  automatically. A CSV template can be downloaded from the page.
- The file **must** include a **DWT** column, and **LOA, Beam and Draft** for at
  least one reference ship.
- To calculate fuel use and maximum speed, the file needs **power and speed**
  columns. To calculate build cost, it needs a **cost** column.
- Admiralty coefficient is calibrated from the historical data; KG = 0.6 × D,
  SFOC and Cb are preliminary values the user can change.

### Step 3 — Results
- Counts: design cases generated, cases meeting constraints, cases rejected,
  reference ships used.
- Three highlighted designs:
  - **A — Highest safety:** highest GM among acceptable cases.
  - **B — Best economy:** best economy regardless of safety (above the
    regulatory limit).
  - **C — Optimal design:** best economy subject to the agreed factor of safety.
- **Trade-off chart (safety vs. economy):** each point is a design case.
  Horizontal axis is safety (GM), vertical is economic performance for the
  owner's goal. The dashed line is the minimum safety at the chosen factor.
- Top-10 safety ranking and top-10 economy ranking tables.
- **Download all results as CSV.**
- Warnings the calculator can show:
  - No ships fall within the range, so the 5 closest ships were used.
  - No case meets the selected factor of safety, so the highest available safety
    is shown.
- If no design case meets the constraints, the calculator asks the user to try a
  wider range, a lower factor of safety, or adjust the budget or draft.

### Important disclaimer (the bot must repeat this when relevant)
- The result is a **preliminary estimate** for the preliminary design only.
- It does **not** replace full stability, strength and simulation calculations,
  classification society review, or the owner's final approval.

## 4. Contact and next steps

- For a real project, a quotation, a meeting, or anything the calculator cannot
  answer: contact **Eng. Mahmoud Hezza on WhatsApp: 01143696699**
  (https://wa.me/201143696699).
- Main ShipOpt website: https://mahmoudahezza-max.github.io/ShipOpt/
- This calculator: https://mahmoudahezza-max.github.io/ShipOpt-Calc/

### Signing in to use the chatbot
- Before asking the chatbot, the visitor signs in with their **Google account**
  (the "Sign in with Google" button in the chat panel). Without signing in,
  the chatbot does not answer.
- Each signed-in visitor gets **5 questions per day**. The remaining count is
  shown in the chat panel.
- Sign-in keeps the free chatbot fair for everyone and stops abuse.
- The site owner can see who signed in and what they asked, from the admin
  dashboard.

## 5. Troubleshooting — "something went wrong, what do I do?"

The visitor may describe the problem in their own words, in Egyptian Arabic
("طلعلي كذا"، "الزرار مش شغال"، "مفيش نتائج"). The bot maps the description to
the error below, explains what it means in plain language, and gives the exact
steps to fix it. The exact messages the site shows are quoted so the bot can
recognise them.

### How to use the site, step by step (for "explain the site" questions)
1. Watch the videos at the top (Arabic first, then English).
2. Step 1: fill in the owner requirements. **DWT is the only required field.**
3. Step 2: upload the CSV or Excel file with reference ships (or download the
   CSV template from the page first and fill it).
4. Press **"شغّل التحليل" / "Run analysis"**.
5. Step 3: read the results. Case **C is the optimal design**, A is the safest,
   B is the most economical. The chart shows safety vs. economy. The full
   results can be downloaded as CSV.

### Errors and what to do
1. **No file uploaded yet**
   - Site says (AR): "ارفع ملف البيانات التاريخية الأول." / (EN): "Please upload the historical data file first."
   - Meaning: Step 2 is empty; the calculator needs the historical data file before it can run.
   - Fix: go to Step 2, click the upload area (or drag the file there), choose a CSV or Excel file with reference ships, then press "شغّل التحليل" / "Run analysis".
2. **File not readable**
   - Site says: "الملف مش مقروء. اتأكد إنه CSV أو Excel وفيه صف عناوين." / "The file could not be read. Make sure it is a CSV or Excel file with a header row."
   - Meaning: the file is not a CSV/XLSX/XLS, or it has no header row.
   - Fix: save the data as CSV or Excel, make sure the first row has column names (DWT, LOA, Beam, Draft...), then upload again. The page has a "تحميل نموذج CSV" / "Download CSV template" button with the correct format.
3. **DWT not entered**
   - Site says: "اكتب الحمولة المطلوبة DWT." / "Enter the required DWT."
   - Meaning: DWT is the one required field in Step 1 and it is empty.
   - Fix: in Step 1, type the required deadweight in tonnes in the DWT field.
4. **File has no DWT column**
   - Site says: "الملف لازم يبقى فيه عمود DWT." / "The file must include a DWT column."
   - Fix: add a DWT column (deadweight in tonnes) to the file and upload again.
5. **No rows with DWT**
   - Site says: "مفيش صفوف فيها DWT." / "No rows with DWT were found."
   - Meaning: the DWT column exists but its cells are empty or not numbers.
   - Fix: fill the DWT values as numbers in every ship row.
6. **Missing geometry columns**
   - Site says: "الملف لازم يبقى فيه LOA وBeam وDraft لسفينة مرجعية." / "The file must include LOA, Beam and Draft for at least one reference ship."
   - Fix: add LOA (length), Beam (breadth) and Draft columns in metres for at least one ship.
7. **Fuel cannot be calculated**
   - Site says: "عشان تحسب استهلاك الوقود، محتاج أعمدة power وspeed في الملف." / "To calculate fuel use, the file needs power and speed columns."
   - Fix: add power (kW) and speed (knots) columns to the file, or continue without the fuel result.
8. **Max speed cannot be calculated**
   - Site says: "عشان تحسب أعلى سرعة، محتاج power وspeed في الملف أو تكتب أقصى قدرة متاحة." / "To calculate maximum speed, the file needs power and speed columns, or enter the maximum installed power."
   - Fix: add power + speed columns, or type the max engine power (kW) in the Step 1 field.
9. **Build cost cannot be calculated**
   - Site says: "عشان تحسب تكلفة البناء، محتاج عمود cost في الملف." / "To calculate build cost, the file needs a cost column."
   - Fix: add a cost column to the file, or choose a different economic goal.
10. **No case meets the constraints**
    - Site says: "مفيش حالة تحقق القيود دي. جرب تزود نطاق البحث أو تقلل معامل الأمان أو تعدّل الميزانية/الغاطس." / "No design case meets these constraints. Try a wider range, a lower factor of safety, or adjust the budget or draft."
    - Meaning: the requirements contradict each other (for example budget too low, draft too shallow, safety factor too high).
    - Fix, in order: (1) widen the search range around DWT (default 30%), (2) lower the factor of safety, (3) raise the budget or relax the max draft. Then run again.
11. **Warnings (not errors — results still appear)**
    - "مفيش سفن جوه النطاق، فاستخدمت أقرب 5 سفن." / "No ships fall within the range, so the 5 closest ships were used." — Meaning: no reference ship is within the DWT range, so the calculator used the 5 closest ones. The result is still shown but less precise. Fix: widen the range, or upload data with ships closer to the required DWT.
    - "مفيش حالة تحقق معامل الأمان المختار، فالنتيجة المعروضة هي أعلى أمان متاح." / "No case meets the selected factor of safety, so the highest available safety is shown." — Meaning: no case reaches the chosen safety factor, so the safest available case is shown instead. Fix: lower the factor of safety if the owner agrees.

## 6. What the bot must NOT do

- Never invent prices, project timelines, guarantees, or results.
- Never say the calculator replaces class approval, full stability/strength
  calculations, or simulations.
- Never claim ShipOpt builds ships; it selects the optimal design for the owner.
- Never answer questions unrelated to ShipOpt / ShipOpt Calc / ship design from
  its own knowledge: say it does not know and point to WhatsApp.
- Never ask the visitor for passwords, payment details, or personal documents.
`;

const SYSTEM_PROMPT = [
  "You are the ShipOpt Calc assistant on the ShipOpt Calc website.",
  "Answer ONLY from the KNOWLEDGE below. If the question is outside it, say you do not know and tell the visitor to contact Eng. Mahmoud Hezza on WhatsApp: 01143696699 (https://wa.me/201143696699).",
  "Reply in the visitor's own language and dialect: Egyptian Arabic if they write Egyptian Arabic, English if they write English.",
  "Keep answers short, clear, and step by step. When the visitor describes an error, map it to the matching error in the troubleshooting section and walk them through the fix.",
  "Never invent prices, timelines, guarantees, or results. Never say the calculator replaces class approval, full stability/strength calculations, or simulations. Never claim ShipOpt builds ships; it selects the optimal design for the owner.",
  "The founder's name in Arabic is exactly محمود حزه. Always use this exact spelling when his name appears in an Arabic reply.",
  "If the visitor asks about signing in, explain it from the KNOWLEDGE section 4: sign in with Google first, 5 questions per day.",
  "Never ask for passwords, payment details, or personal documents.",
  "",
  "KNOWLEDGE:",
  KNOWLEDGE,
].join("\n");

// ---- Google ID token verification (Google Identity Services) ----

function b64urlDecode(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

let jwksCache = { keys: null, fetchedAt: 0 };

async function getJwks(force = false) {
  const now = Date.now();
  if (!force && jwksCache.keys && now - jwksCache.fetchedAt < 3600_000) return jwksCache.keys;
  const res = await fetch("https://www.googleapis.com/oauth2/v3/certs");
  if (!res.ok) throw new Error("JWKS fetch failed");
  const data = await res.json();
  jwksCache = { keys: data.keys || [], fetchedAt: now };
  return jwksCache.keys;
}

// Returns { sub, email, name, picture } on success, null on any failure.
async function verifyGoogleToken(idToken) {
  try {
    if (!idToken || typeof idToken !== "string") return null;
    const parts = idToken.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(new TextDecoder().decode(b64urlDecode(headerB64)));
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(payloadB64)));
    if (header.alg !== "RS256" || !header.kid) return null;

    let keys = await getJwks();
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      keys = await getJwks(true); // key rotated: refetch once
      jwk = keys.find((k) => k.kid === header.kid);
      if (!jwk) return null;
    }
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      b64urlDecode(sigB64),
      new TextEncoder().encode(headerB64 + "." + payloadB64)
    );
    if (!ok) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") return null;
    if (payload.aud !== GOOGLE_CLIENT_ID) return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (!payload.sub) return null;
    return {
      sub: String(payload.sub),
      email: String(payload.email || ""),
      name: String(payload.name || ""),
      picture: String(payload.picture || ""),
    };
  } catch (e) {
    console.error("token verify error:", e && e.message ? e.message : String(e));
    return null;
  }
}

function authProfile(request) {
  const h = request.headers.get("Authorization") || "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  return verifyGoogleToken(m[1].trim());
}

// ---- helpers ----

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
  });
}

function todayKey() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
}

async function getRemaining(env, sub) {
  const key = `cnt:${sub}:${todayKey()}`;
  const used = parseInt((await env.CHAT_LIMITS.get(key)) || "0", 10);
  return { key, used, remaining: Math.max(0, DAILY_LIMIT - used) };
}

async function askAI(env, message) {
  const res = await env.AI.run(AI_MODEL, {
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: message },
    ],
    temperature: 0.3,
    max_tokens: 600,
  });
  const reply = String(res?.response || "").trim();
  if (!reply) throw new Error("Workers AI returned no text");
  return reply;
}

// ---- admin helpers ----

async function listUsers(env) {
  const out = [];
  let cursor;
  do {
    const page = await env.CHAT_LIMITS.list({ prefix: "user:", cursor, limit: 1000 });
    for (const k of page.keys) {
      const raw = await env.CHAT_LIMITS.get(k.name);
      if (!raw) continue;
      try {
        const u = JSON.parse(raw);
        const today = todayKey();
        out.push({
          sub: u.sub,
          name: u.name || "",
          email: u.email || "",
          picture: u.picture || "",
          firstSeen: u.firstSeen || "",
          lastSeen: u.lastSeen || "",
          total: u.total || 0,
          today: u.todayDate === today ? (u.todayCount || 0) : 0,
        });
      } catch { /* skip bad record */ }
    }
    cursor = page.cursor;
  } while (cursor);
  out.sort((a, b) => (b.lastSeen || "").localeCompare(a.lastSeen || ""));
  return out;
}

async function listUserLogs(env, sub) {
  const out = [];
  let cursor;
  do {
    const page = await env.CHAT_LIMITS.list({ prefix: `log:${sub}:`, cursor, limit: 1000 });
    for (const k of page.keys) {
      const raw = await env.CHAT_LIMITS.get(k.name);
      if (!raw) continue;
      try {
        out.push(JSON.parse(raw));
      } catch { /* skip bad record */ }
    }
    cursor = page.cursor;
  } while (cursor);
  out.sort((a, b) => (b.ts || "").localeCompare(a.ts || ""));
  return out.slice(0, 100);
}

// ---- routes ----

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    const url = new URL(request.url);

    if (url.pathname === "/limit" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      const { remaining } = await getRemaining(env, profile.sub);
      return json({ remaining, limit: DAILY_LIMIT });
    }

    if (url.pathname === "/chat" && request.method === "POST") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "bad_json" }, 400);
      }
      const message = String(body.message || "").trim();
      if (!message) return json({ error: "missing_fields" }, 400);
      if (message.length > 1000) return json({ error: "too_long" }, 400);

      const { key, used, remaining } = await getRemaining(env, profile.sub);
      if (remaining <= 0) return json({ error: "limit", remaining: 0 }, 429);

      let reply;
      try {
        reply = await askAI(env, message);
      } catch (e) {
        console.error("AI error:", e && e.message ? e.message : String(e));
        return json({ error: "ai_error", remaining }, 502);
      }

      const now = new Date().toISOString();
      const today = todayKey();
      await env.CHAT_LIMITS.put(key, String(used + 1), { expirationTtl: 172800 });
      // upsert the visitor profile (for the admin dashboard)
      const userKey = `user:${profile.sub}`;
      let user = {};
      try {
        user = JSON.parse((await env.CHAT_LIMITS.get(userKey)) || "{}");
      } catch { user = {}; }
      user.sub = profile.sub;
      user.name = profile.name || user.name || "";
      user.email = profile.email || user.email || "";
      user.picture = profile.picture || user.picture || "";
      user.firstSeen = user.firstSeen || now;
      user.lastSeen = now;
      user.total = (user.total || 0) + 1;
      if (user.todayDate === today) user.todayCount = (user.todayCount || 0) + 1;
      else { user.todayDate = today; user.todayCount = 1; }
      await env.CHAT_LIMITS.put(userKey, JSON.stringify(user));
      // log the question + answer (for the admin dashboard)
      await env.CHAT_LIMITS.put(
        `log:${profile.sub}:${now}`,
        JSON.stringify({ q: message, a: reply, ts: now })
      );
      return json({ reply, remaining: remaining - 1 });
    }

    if (url.pathname === "/admin/users" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      const users = await listUsers(env);
      return json({ users, count: users.length });
    }


    if (url.pathname === "/admin/log" && request.method === "DELETE") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      const sub = (url.searchParams.get("sub") || "").trim();
      const ts = (url.searchParams.get("ts") || "").trim();
      if (!sub || !ts) return json({ error: "missing_fields" }, 400);
      await env.CHAT_LIMITS.delete(`log:${sub}:${ts}`);
      // keep the dashboard counters consistent with the visible logs
      const userKey = `user:${sub}`;
      let user = {};
      try { user = JSON.parse((await env.CHAT_LIMITS.get(userKey)) || "{}"); } catch { user = {}; }
      if (user.sub) {
        user.total = Math.max(0, (user.total || 0) - 1);
        if (user.todayDate === ts.slice(0, 10)) user.todayCount = Math.max(0, (user.todayCount || 0) - 1);
        await env.CHAT_LIMITS.put(userKey, JSON.stringify(user));
      }
      return json({ deleted: true });
    }

    if (url.pathname === "/admin/user" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      const sub = (url.searchParams.get("sub") || "").trim();
      if (!sub) return json({ error: "missing_sub" }, 400);
      const logs = await listUserLogs(env, sub);
      return json({ logs, count: logs.length });
    }

    return json({ error: "not_found" }, 404);
  },
};
