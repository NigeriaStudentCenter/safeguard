// SafeGuard NG: safeguarding case management for Nigerian schools, colleges and universities.
// Cloudflare Worker + D1. Built into one file (tools/bundle.sh → dist/worker.js) so it can be pasted into the dashboard.
//
// Separation: this Worker has its own database. Case content is encrypted with AES-256-GCM, using a key per institution
// derived from VAULT_KEY. Platform admins manage institutions but cannot read cases. The CPD platform is reached only through
// a Cloudflare service binding (CPD) for training status and for sending email.
//
// Settings (Cloudflare dashboard > Worker > Settings):
//  DB              D1 binding (tables are created on first use)
//  VAULT_KEY       Secret. 32 random bytes, base64. Generate it on the setup page (it is made in your browser). Never change it.
//  AUTH_PEPPER     Secret. Any long random text (hashes sign-in codes and phone numbers).
//  ADMIN_EMAILS    Platform admins (create institutions; no access to case content)
//  SITE_URL        Where the app is served (for links in emails), e.g. https://safeguard.bsoedu.org
//  ALLOWED_ORIGINS Comma-separated origins allowed to call the API
//  CPD             Service binding to the CPD Worker (trcn-ai-tutor): email + training status
//  WA_TOKEN, WA_PHONE_ID, WA_VERIFY_TOKEN, WA_APP_SECRET, WA_ALERT_TEMPLATE   WhatsApp Cloud API (off until set)
//  USSD_PATH_TOKEN, AT_USERNAME, AT_API_KEY, AT_SENDER   Africa's Talking USSD/SMS (off until set)
//  DEV_SHOW_CODE   "true" only for local testing
import { TIERS, AGENCIES, LAW, CATEGORIES, GUIDANCE, LAWFUL_BASES, STATES, DIRECTORY_SEED, CHECKLIST, PATTERN_COURSES, PATTERN_THRESHOLD } from "./rules.js";

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const now = () => new Date().toISOString();
const str = (v, n = 500) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const int = (v, d = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function sha256(s) { return hex(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s)); }
const rid = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)));
const code = (n, chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789") => [...crypto.getRandomValues(new Uint8Array(n))].map(b => chars[b % chars.length]).join("");
const digits = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b % 10).join("");
async function readJson(req, max = 4_000_000) {
  const t = await req.text(); if (t.length > max) throw new HttpError(413, "Too large");
  try { return t ? JSON.parse(t) : {}; } catch { throw new HttpError(400, "Bad JSON"); }
}
const hours = h => new Date(Date.now() + h * 3600_000).toISOString();

// ---------------------------------------------------------------- crypto vault
const keyCache = new Map();
async function instKey(env, instId) {
  if (!env.VAULT_KEY) throw new HttpError(503, "The vault key is not set. Add VAULT_KEY to the Worker (see the setup page) before recording cases.");
  if (keyCache.has(instId)) return keyCache.get(instId);
  const raw = unb64(env.VAULT_KEY.trim());
  if (raw.length < 32) throw new HttpError(503, "VAULT_KEY must be 32 bytes (base64).");
  const base = await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveKey"]);
  const k = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("safeguard-ng-v1"), info: enc.encode(`inst:${instId}`) }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  keyCache.set(instId, k); return k;
}
async function seal(env, instId, aad, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(aad) }, await instKey(env, instId), enc.encode(JSON.stringify(obj ?? null)));
  return `v1.${b64(iv)}.${b64(ct)}`;
}
async function open(env, instId, aad, blob) {
  if (!blob) return null;
  const [, iv, ct] = String(blob).split(".");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv), additionalData: enc.encode(aad) }, await instKey(env, instId), unb64(ct));
  return JSON.parse(dec.decode(pt));
}

// ---------------------------------------------------------------- schema
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS inst (id TEXT PRIMARY KEY, name TEXT, code TEXT UNIQUE, state TEXT, lga TEXT, tier TEXT, address TEXT, phone TEXT, settings TEXT, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, inst_id TEXT, email TEXT, phone_hash TEXT, phone_last4 TEXT, name TEXT, role TEXT, active INTEGER DEFAULT 1, created_at TEXT, last_login TEXT)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (email, inst_id)`,
  `CREATE TABLE IF NOT EXISTS otp (email TEXT PRIMARY KEY, hash TEXT, expires INTEGER, tries INTEGER)`,
  `CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id TEXT, expires INTEGER, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS cases (id TEXT PRIMARY KEY, inst_id TEXT, ref TEXT, client_id TEXT, created_at TEXT, updated_at TEXT, reporter_id TEXT, channel TEXT, category TEXT, tier INTEGER, status TEXT, silo INTEGER DEFAULT 0, silo_scope TEXT, age_band TEXT, sex TEXT, danger INTEGER DEFAULT 0, incident_at TEXT, sla_due TEXT, first_action_at TEXT, closed_at TEXT, outcome TEXT, track_hash TEXT, pin_hash TEXT, enc TEXT)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS cases_client ON cases (inst_id, client_id)`,
  `CREATE INDEX IF NOT EXISTS cases_inst ON cases (inst_id, status)`,
  `CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, case_id TEXT, inst_id TEXT, at TEXT, author_id TEXT, kind TEXT, enc TEXT)`,
  `CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, case_id TEXT, inst_id TEXT, at TEXT, author_id TEXT, mime TEXT, size INTEGER, enc TEXT)`,
  `CREATE TABLE IF NOT EXISTS referrals (id TEXT PRIMARY KEY, case_id TEXT, inst_id TEXT, agency TEXT, created_at TEXT, created_by TEXT, method TEXT, sent_at TEXT, due_at TEXT, reference TEXT, outcome TEXT, enc TEXT)`,
  `CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, inst_id TEXT, actor TEXT, role TEXT, action TEXT, target TEXT, basis TEXT, detail TEXT, prev TEXT, hash TEXT)`,
  `CREATE TABLE IF NOT EXISTS breaches (id TEXT PRIMARY KEY, inst_id TEXT, detected_at TEXT, kind TEXT, detail TEXT, status TEXT, deadline TEXT, assessed_by TEXT, notified_ndpc_at TEXT, ndpc_ref TEXT, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS directory (id TEXT PRIMARY KEY, inst_id TEXT, state TEXT, zone TEXT, agency TEXT, name TEXT, phone TEXT, email TEXT, web TEXT, address TEXT, source TEXT, verified_by TEXT, verified_at TEXT, notes TEXT, created_at TEXT, replaces TEXT)`,
  `CREATE TABLE IF NOT EXISTS roster (id TEXT PRIMARY KEY, inst_id TEXT, name TEXT, job TEXT, phone_last4 TEXT, email TEXT, user_id TEXT, active INTEGER DEFAULT 1, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS coc (id TEXT PRIMARY KEY, inst_id TEXT, roster_id TEXT, signed_name TEXT, signed_at TEXT, version TEXT, witness_id TEXT)`,
  `CREATE TABLE IF NOT EXISTS learning (inst_id TEXT, roster_id TEXT, course TEXT, assigned_at TEXT, reason TEXT, completed_at TEXT, score INTEGER, PRIMARY KEY (roster_id, course))`,
  `CREATE TABLE IF NOT EXISTS patterns (id TEXT PRIMARY KEY, inst_id TEXT, category TEXT, count INTEGER, window_days INTEGER, detected_at TEXT, course TEXT)`,
  `CREATE TABLE IF NOT EXISTS visitors (id TEXT PRIMARY KEY, inst_id TEXT, name TEXT, phone_last4 TEXT, org TEXT, purpose TEXT, host TEXT, id_checked INTEGER, badge TEXT, in_at TEXT, out_at TEXT, logged_by TEXT)`,
  `CREATE TABLE IF NOT EXISTS checklist (inst_id TEXT, item TEXT, status TEXT, evidence TEXT, updated_at TEXT, updated_by TEXT, PRIMARY KEY (inst_id, item))`,
  `CREATE TABLE IF NOT EXISTS wa (phone_hash TEXT PRIMARY KEY, state TEXT, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS rate (key TEXT PRIMARY KEY, count INTEGER, window_start INTEGER)`
];
const MIGRATIONS = [`ALTER TABLE directory ADD COLUMN replaces TEXT`];
let ready = false;
async function ensureSchema(env) {
  if (ready) return;
  if (!env.DB) throw new HttpError(503, "Database not connected (add a D1 binding named DB).");
  await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
  for (const m of MIGRATIONS) { try { await env.DB.prepare(m).run(); } catch { /* already applied */ } }
  const n = await env.DB.prepare("SELECT COUNT(*) n FROM directory WHERE inst_id IS NULL").first();
  if (!n?.n) await env.DB.batch(DIRECTORY_SEED.map(d => env.DB.prepare("INSERT INTO directory (id, inst_id, state, zone, agency, name, phone, email, web, address, source, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(rid(8), d.state || null, d.zone || null, d.agency, d.name, d.phone || null, d.email || null, d.web || null, d.address || null, d.source || null, now())));
  ready = true;
}

// ---------------------------------------------------------------- audit chain + breach monitor
async function audit(env, ctx, action, target = "", detail = null) {
  const prev = (await env.DB.prepare("SELECT hash FROM audit ORDER BY id DESC LIMIT 1").first())?.hash || "genesis";
  const row = { at: now(), inst: ctx.inst || null, actor: ctx.actor || "system", role: ctx.role || "", action, target: String(target || ""), basis: ctx.basis || "", detail: detail ? JSON.stringify(detail).slice(0, 1000) : "" };
  const hash = await sha256(prev + JSON.stringify(row));
  await env.DB.prepare("INSERT INTO audit (at, inst_id, actor, role, action, target, basis, detail, prev, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(row.at, row.inst, row.actor, row.role, action, row.target, row.basis, row.detail, prev, hash).run();
  if (["case.read", "case.export", "auth.fail", "access.denied", "referral.packet"].includes(action)) await watch(env, ctx, action);
}
const WATCH = { "case.read": [40, 3600, "Unusual volume of case reads by one user"], "case.export": [10, 86400, "Unusual number of exports"], "auth.fail": [15, 3600, "Many failed sign-ins"], "access.denied": [10, 3600, "Repeated attempts to open cases without permission"], "referral.packet": [15, 86400, "Unusual number of referral packets generated"] };
async function watch(env, ctx, action) {
  const [max, win, label] = WATCH[action];
  const since = new Date(Date.now() - win * 1000).toISOString();
  const who = action === "auth.fail" ? ctx.inst || ctx.actor : ctx.actor;
  const col = action === "auth.fail" && ctx.inst ? "inst_id" : "actor";
  const c = await env.DB.prepare(`SELECT COUNT(*) n FROM audit WHERE action = ? AND ${col} = ? AND at > ?`).bind(action, who, since).first();
  if ((c?.n || 0) < max) return;
  const open = await env.DB.prepare("SELECT id FROM breaches WHERE kind = ? AND detail LIKE ? AND detected_at > ?").bind(action, `%${who}%`, since).first();
  if (open) return;
  const id = rid(8);
  await env.DB.prepare("INSERT INTO breaches (id, inst_id, detected_at, kind, detail, status, deadline) VALUES (?, ?, ?, ?, ?, 'suspected', ?)")
    .bind(id, ctx.inst || null, now(), action, `${label}: ${who} (${c.n} in ${win / 3600} h)`, hours(72)).run();
  await notifyRoles(env, ctx.inst, ["head", "proprietor", "cpo"], "Possible data breach detected: action needed within 72 hours",
    `SafeGuard detected: ${label} (${c.n} events). Open SafeGuard > Data protection to assess it. If personal data was exposed and there is a risk to people, the NDPA 2023 requires notifying the NDPC within 72 hours of becoming aware.`, true);
}

// ---------------------------------------------------------------- email via CPD binding (no secrets here)
async function mail(env, to, subject, text) {
  if (!to) return false;
  try {
    if (env.CPD) { const r = await env.CPD.fetch("https://sg.internal/internal/sg/mail", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to, subject: `[SafeGuard] ${subject}`, text }) }); return r.ok; }
    if (env.DEV_SHOW_CODE === "true") { console.log("MAIL", to, subject); return true; }
  } catch (e) { console.error("mail", e.message); }
  return false;
}
async function notifyRoles(env, instId, roles, subject, text, admins = false) {
  const rows = instId ? (await env.DB.prepare(`SELECT email FROM users WHERE inst_id = ? AND active = 1 AND role IN (${roles.map(() => "?").join(",")})`).bind(instId, ...roles).all()).results || [] : [];
  const to = [...new Set([...rows.map(r => r.email), ...(admins ? adminList(env) : [])])].filter(Boolean);
  for (const t of to) await mail(env, t, subject, `${text}\n\nOpen SafeGuard: ${env.SITE_URL || ""}\n\n(No case details are sent by email.)`);
}
const adminList = env => String(env.ADMIN_EMAILS || "").toLowerCase().split(",").map(s => s.trim()).filter(Boolean);

// ---------------------------------------------------------------- auth
async function rateLimit(env, key, max, windowSec) {
  const t = Math.floor(Date.now() / 1000), w = t - (t % windowSec);
  const row = await env.DB.prepare("SELECT count, window_start FROM rate WHERE key = ?").bind(key).first();
  if (!row || row.window_start !== w) { await env.DB.prepare("INSERT INTO rate (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, window_start = ?").bind(key, w, w).run(); return; }
  if (row.count >= max) throw new HttpError(429, "Too many attempts. Please wait and try again.");
  await env.DB.prepare("UPDATE rate SET count = count + 1 WHERE key = ?").bind(key).run();
}
const pep = (env, s) => sha256(`${env.AUTH_PEPPER || "dev-pepper"}|${s}`);
async function authStart(req, env) {
  const b = await readJson(req); const email = str(b.email, 200).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
  await rateLimit(env, `otp:${email}`, 5, 900);
  const known = await env.DB.prepare("SELECT id FROM users WHERE email = ? AND active = 1").bind(email).first();
  const c = digits(6);
  if (known || adminList(env).includes(email)) {
    await env.DB.prepare("INSERT INTO otp (email, hash, expires, tries) VALUES (?, ?, ?, 0) ON CONFLICT(email) DO UPDATE SET hash = excluded.hash, expires = excluded.expires, tries = 0").bind(email, await pep(env, c), Date.now() + 10 * 60_000).run();
    await mail(env, email, "Your sign-in code", `Your SafeGuard sign-in code is ${c}. It expires in 10 minutes. If you did not ask for it, ignore this email.`);
  }
  return { ok: true, ...(env.DEV_SHOW_CODE === "true" ? { devCode: c } : {}) };   // same reply whether or not the email is known
}
async function authVerify(req, env) {
  const b = await readJson(req); const email = str(b.email, 200).toLowerCase(), c = str(b.code, 10);
  const row = await env.DB.prepare("SELECT * FROM otp WHERE email = ?").bind(email).first();
  if (!row || row.expires < Date.now() || row.tries >= 5 || row.hash !== await pep(env, c)) {
    if (row) await env.DB.prepare("UPDATE otp SET tries = tries + 1 WHERE email = ?").bind(email).run();
    const u = await env.DB.prepare("SELECT inst_id FROM users WHERE email = ?").bind(email).first();
    await audit(env, { actor: email, inst: u?.inst_id }, "auth.fail", email);
    throw new HttpError(400, "That code is not right or has expired.");
  }
  await env.DB.prepare("DELETE FROM otp WHERE email = ?").bind(email).run();
  let users = (await env.DB.prepare("SELECT u.*, i.name inst_name FROM users u LEFT JOIN inst i ON i.id = u.inst_id WHERE u.email = ? AND u.active = 1").bind(email).all()).results || [];
  if (!users.length && adminList(env).includes(email)) {
    const id = rid(8); await env.DB.prepare("INSERT INTO users (id, inst_id, email, name, role, created_at) VALUES (?, NULL, ?, ?, 'platform', ?)").bind(id, email, email, now()).run();
    users = [{ id, email, role: "platform", inst_id: null }];
  }
  const pick = users.find(u => u.id === b.userId) || users[0];
  const tok = rid(24);
  await env.DB.prepare("INSERT INTO sessions (hash, user_id, expires, created_at) VALUES (?, ?, ?, ?)").bind(await sha256(tok), pick.id, Date.now() + 12 * 3600_000, now()).run();
  await env.DB.prepare("UPDATE users SET last_login = ? WHERE id = ?").bind(now(), pick.id).run();
  await audit(env, { actor: email, inst: pick.inst_id, role: pick.role }, "auth.login");
  return { token: tok, accounts: users.length > 1 ? users.map(u => ({ id: u.id, inst: u.inst_name, role: u.role })) : undefined };
}
async function currentUser(req, env) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!t) throw new HttpError(401, "Please sign in.");
  const s = await env.DB.prepare("SELECT s.expires, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ?").bind(await sha256(t)).first();
  if (!s || s.expires < Date.now() || !s.active) throw new HttpError(401, "Your session has ended. Please sign in again.");
  s.isAdmin = adminList(env).includes(s.email);
  return s;
}
const ROLES = {
  staff: "Staff (can report concerns)", security: "Security / gate (visitor log + report)", cpo: "Child Protection Focal Officer", deputy_cpo: "Deputy Focal Officer",
  committee: "School Safety Committee member", head: "Head / Principal / Vice-Chancellor", proprietor: "Proprietor / Governing Board", auditor: "Inspector / Quality Assurance (reports only)"
};
const CASE_ROLES = ["cpo", "deputy_cpo", "head", "proprietor"];
const need = (u, roles) => { if (!roles.includes(u.role)) throw new HttpError(403, "Your role cannot do this."); };
const ctxOf = (u, basis = "") => ({ actor: u.email, inst: u.inst_id, role: u.role, basis });

// Who may see a case. Silo cases (allegations against staff) only reach the Head (or the Proprietor/Board if about the Head).
function canSee(u, c) {
  if (u.inst_id !== c.inst_id) return false;
  if (c.silo) return c.silo_scope === "proprietor" ? u.role === "proprietor" : ["head", "proprietor"].includes(u.role);
  return CASE_ROLES.includes(u.role);
}

// ---------------------------------------------------------------- meta (single source for the app)
function meta() {
  return { tiers: TIERS, agencies: AGENCIES, law: LAW, categories: Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, { label: v.label, tier: v.tier, silo: !!v.silo, guidance: v.guidance, sarc: !!v.sarc }])),
    guidance: GUIDANCE, bases: LAWFUL_BASES, states: Object.fromEntries(Object.entries(STATES).map(([k, v]) => [k, v.name])), roles: ROLES, checklist: CHECKLIST };
}

// ---------------------------------------------------------------- routing engine
function stateLaw(st) {
  const s = STATES[st] || STATES.FC;
  const t = x => `${x.title}${x.year && !x.title.includes(String(x.year)) ? ` (${x.year})` : ""}${x.verify && !/confirm/i.test(x.title) ? " [confirm title/year with the State Ministry of Justice]" : ""}`;
  return { crl: t(s.crl), vapp: t(s.vapp), name: s.name, zone: s.naptip_zone, gbv: s.gbv };
}
async function route(env, inst, c) {
  const cat = CATEGORIES[c.category] || CATEGORIES.other;
  const sl = stateLaw(inst.state);
  const adult = c.age_band === "18+";
  let agencies = [...cat.agencies];
  if (c.tier === 4 && !agencies.includes("EMERGENCY")) agencies.unshift("EMERGENCY");
  if (c.tier <= 2) agencies = agencies.filter(a => ["SMWA", "LEA_SOCIAL", "SUBEB_MOE", "HEALTH", "TRCN"].includes(a));   // in-school management; statutory partners only for advice
  if (adult) agencies = agencies.map(a => a === "POLICE_JWC" ? "POLICE_GENDER" : a).filter(a => a !== "SMWA" || c.category === "domestic");
  if (inst.state === "FC" && agencies.includes("STATE_GBV")) agencies = agencies.filter(a => a !== "STATE_GBV").concat(agencies.includes("NAPTIP") ? [] : ["NAPTIP"]);
  agencies = [...new Set(agencies)];
  const laws = cat.law.map(k => LAW[k].replace("{CRL}", sl.crl).replace("{VAPP}", sl.vapp));
  if (adult && laws[0]?.startsWith("Child's Rights")) laws.shift();
  const dir = (await env.DB.prepare("SELECT * FROM directory WHERE (inst_id IS NULL OR inst_id = ?) AND (state IS NULL OR state = ?) AND (zone IS NULL OR zone = ?) ORDER BY inst_id IS NULL, verified_at IS NULL")
    .bind(inst.id, inst.state, sl.zone).all()).results || [];
  const replaced = new Set(dir.map(d => d.replaces).filter(Boolean));
  for (let i = dir.length - 1; i >= 0; i--) if (replaced.has(dir[i].id)) dir.splice(i, 1);
  const steps = [];
  if (c.tier === 4) steps.push("Danger now: call 112 (and NSCDC 199 for attacks on schools). Make the child safe first; record afterwards.");
  if (cat.sarc && c.incident_at && Date.now() - Date.parse(c.incident_at) < 72 * 3600_000) steps.push("Sexual assault within the last 72 hours: arrange urgent medical care at a SARC or hospital (emergency contraception, HIV PEP, forensic evidence).");
  if (cat.silo) steps.push("Allegation against staff: the Head/Proprietor manages this. Do not tell the staff member before the police/Ministry advise. Consider suspension pending investigation, report to TRCN for registered teachers, and keep the matter sealed.");
  if (c.tier === 3) steps.push("Refer to the statutory agency today, by phone first, then send the referral packet. Record the name of the person you spoke to and any reference number.");
  if (c.tier <= 2) steps.push("Manage in school with a support plan; involve parents/guardians unless that would put the child at risk. Escalate if the concern grows.");
  return {
    state: sl.name, laws, steps,
    agencies: agencies.map(a => ({ type: a, ...AGENCIES[a], contacts: dir.filter(d => d.agency === a).map(d => ({ id: d.id, name: d.name, phone: d.phone, email: d.email, web: d.web, address: d.address, source: d.source, verified: !!d.verified_at, verified_at: d.verified_at, local: !!d.inst_id })) }))
  };
}

// ---------------------------------------------------------------- cases
const AGE_BANDS = ["under5", "5-11", "12-17", "18+", "unknown"];
async function nextRef(env, inst) {
  const y = new Date().getFullYear();
  const n = await env.DB.prepare("SELECT COUNT(*) n FROM cases WHERE inst_id = ? AND ref LIKE ?").bind(inst.id, `${inst.code}-${y}-%`).first();
  return `${inst.code}-${y}-${String((n?.n || 0) + 1).padStart(4, "0")}`;
}
function cleanBody(b) {
  return {
    child: { name: str(b.child?.name, 120), class: str(b.child?.class, 60), age: str(b.child?.age, 10), sex: str(b.child?.sex, 10), sen: str(b.child?.sen, 200), other: str(b.child?.other, 300) },
    what: str(b.what, 6000), words: str(b.words, 4000), where: str(b.where, 200), when: str(b.when, 40), who: str(b.who, 600), witnesses: str(b.witnesses, 600),
    alleged: { name: str(b.alleged?.name, 120), relation: str(b.alleged?.relation, 80), isStaff: !!b.alleged?.isStaff, isHead: !!b.alleged?.isHead },
    actions: str(b.actions, 2000), bodymap: Array.isArray(b.bodymap) ? b.bodymap.slice(0, 40).map(m => ({ side: m.side === "back" ? "back" : "front", x: +m.x || 0, y: +m.y || 0, note: str(m.note, 200) })) : [],
    reporter: { name: str(b.reporter?.name, 120), role: str(b.reporter?.role, 80) }
  };
}
async function createCase(env, inst, b, { channel, reporter = null, user = null }) {
  const category = CATEGORIES[b.category] ? b.category : "other";
  const cat = CATEGORIES[category];
  const body = cleanBody(b);
  const silo = cat.silo || body.alleged.isStaff ? 1 : 0;
  const scope = silo ? (body.alleged.isHead ? "proprietor" : "head") : null;
  const danger = b.danger ? 1 : 0;
  const tier = danger ? 4 : silo ? Math.max(cat.tier, 3) : cat.tier;
  const id = rid(12), ref = await nextRef(env, inst), at = now();
  const client = str(b.clientId, 64) || null;
  if (client) { const dup = await env.DB.prepare("SELECT id, ref FROM cases WHERE inst_id = ? AND client_id = ?").bind(inst.id, client).first(); if (dup) return { id: dup.id, ref: dup.ref, duplicate: true }; }
  const age = AGE_BANDS.includes(b.ageBand) ? b.ageBand : "unknown";
  const incident = /^\d{4}-\d{2}-\d{2}/.test(b.when || "") ? new Date(b.when).toISOString() : null;
  await env.DB.prepare(`INSERT INTO cases (id, inst_id, ref, client_id, created_at, updated_at, reporter_id, channel, category, tier, status, silo, silo_scope, age_band, sex, danger, incident_at, sla_due, enc)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, inst.id, ref, client, at, at, reporter, channel, category, tier, silo, scope, age, str(b.child?.sex, 10) || null, danger, incident, hours(Math.min(TIERS[tier].sla_hours, 24)), await seal(env, inst.id, `case:${id}`, body)).run();
  // Photos (already downscaled on the phone)
  for (const f of (Array.isArray(b.photos) ? b.photos.slice(0, 6) : [])) {
    if (typeof f?.data !== "string" || f.data.length > 900_000) continue;
    const fid = rid(10); await env.DB.prepare("INSERT INTO files (id, case_id, inst_id, at, author_id, mime, size, enc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(fid, id, inst.id, at, reporter, str(f.mime, 40) || "image/jpeg", f.data.length, await seal(env, inst.id, `file:${fid}`, f.data)).run();
  }
  await audit(env, user ? ctxOf(user) : { actor: channel, inst: inst.id }, "case.create", ref, { category, tier, silo, channel });
  const who = silo ? (scope === "proprietor" ? ["proprietor"] : ["head", "proprietor"]) : ["cpo", "deputy_cpo", ...(tier >= 3 ? ["head"] : [])];
  await notifyRoles(env, inst.id, who, `${tier === 4 ? "EMERGENCY " : tier === 3 ? "URGENT " : ""}New safeguarding concern ${ref}`,
    `A new ${tier === 4 ? "EMERGENCY " : ""}concern (${TIERS[tier].label}) was recorded at ${inst.name} via ${channel}. ${silo ? "It is sealed: an allegation involving staff." : ""} Please review it in SafeGuard now.`);
  if (silo || tier >= 3) await waAlert(env, inst.id, who, ref, tier);
  return { id, ref, tier, silo: !!silo };
}
async function instOf(env, id) { const i = await env.DB.prepare("SELECT * FROM inst WHERE id = ?").bind(id).first(); if (!i) throw new HttpError(404, "Institution not found"); return i; }
async function listCases(env, u, url) {
  if (u.role === "staff" || u.role === "security" || u.role === "committee") {
    const rows = (await env.DB.prepare("SELECT id, ref, created_at, category, status, tier FROM cases WHERE inst_id = ? AND reporter_id = ? ORDER BY created_at DESC LIMIT 100").bind(u.inst_id, u.id).all()).results;
    return { cases: rows, mine: true };
  }
  need(u, CASE_ROLES);
  const st = str(url.searchParams.get("status"), 20);
  const rows = (await env.DB.prepare(`SELECT id, ref, created_at, updated_at, channel, category, tier, status, silo, silo_scope, age_band, danger, sla_due, first_action_at, closed_at, inst_id FROM cases WHERE inst_id = ? ${st ? "AND status = ?" : "AND status != 'closed'"} ORDER BY tier DESC, created_at DESC LIMIT 300`)
    .bind(...[u.inst_id, st].filter(Boolean)).all()).results || [];
  return { cases: rows.filter(c => canSee(u, c)).map(c => ({ ...c, overdue: !c.first_action_at && c.status !== "closed" && c.sla_due < now() })) };
}
async function getCase(env, u, id, basis) {
  const c = await env.DB.prepare("SELECT * FROM cases WHERE id = ?").bind(id).first();
  if (!c) throw new HttpError(404, "Not found");
  const mineOnly = c.reporter_id === u.id && !canSee(u, c);
  if (!canSee(u, c) && !mineOnly) { await audit(env, ctxOf(u), "access.denied", c.ref); throw new HttpError(403, "This record is restricted."); }
  if (mineOnly) return { case: { id: c.id, ref: c.ref, created_at: c.created_at, category: c.category, status: c.status }, mine: true };
  if (!LAWFUL_BASES[basis]) throw new HttpError(428, "Choose the lawful basis for opening this record.");
  const inst = await instOf(env, c.inst_id);
  const body = await open(env, c.inst_id, `case:${c.id}`, c.enc);
  const notes = await Promise.all(((await env.DB.prepare("SELECT n.*, u.name author, u.role author_role FROM notes n LEFT JOIN users u ON u.id = n.author_id WHERE case_id = ? ORDER BY at").bind(id).all()).results || [])
    .map(async n => ({ id: n.id, at: n.at, kind: n.kind, author: n.author || (n.kind === "msg_in" ? "Reporter" : "System"), author_role: n.author_role, ...(await open(env, c.inst_id, `note:${n.id}`, n.enc)) })));
  const files = (await env.DB.prepare("SELECT id, at, mime, size FROM files WHERE case_id = ?").bind(id).all()).results || [];
  const refs = await Promise.all(((await env.DB.prepare("SELECT * FROM referrals WHERE case_id = ? ORDER BY created_at").bind(id).all()).results || []).map(async r => ({ ...r, enc: undefined, ...(await open(env, c.inst_id, `ref:${r.id}`, r.enc)) })));
  const reporter = c.reporter_id ? await env.DB.prepare("SELECT name, role, email FROM users WHERE id = ?").bind(c.reporter_id).first() : null;
  await audit(env, ctxOf(u, basis), "case.read", c.ref);
  const { enc: _e, pin_hash, track_hash, ...meta } = c;
  return { case: { ...meta, body, notes, files, referrals: refs, reporter, routing: await route(env, inst, c), inst: { name: inst.name, state: inst.state, tier: inst.tier, phone: inst.phone, address: inst.address } } };
}
async function updateCase(req, env, u, id) {
  const b = await readJson(req);
  const c = await env.DB.prepare("SELECT * FROM cases WHERE id = ?").bind(id).first();
  if (!c || !canSee(u, c)) { await audit(env, ctxOf(u), "access.denied", c?.ref || id); throw new HttpError(403, "This record is restricted."); }
  const sets = [], vals = [], changes = {};
  if (b.tier && TIERS[b.tier] && +b.tier !== c.tier) { sets.push("tier = ?", "sla_due = ?"); vals.push(+b.tier, c.first_action_at ? c.sla_due : hours(TIERS[b.tier].sla_hours)); changes.tier = [c.tier, +b.tier]; }
  if (b.category && CATEGORIES[b.category] && b.category !== c.category) { sets.push("category = ?"); vals.push(b.category); changes.category = [c.category, b.category]; if (CATEGORIES[b.category].silo && !c.silo) { sets.push("silo = 1", "silo_scope = 'head'"); changes.silo = 1; } }
  if (b.status && ["new", "triaged", "referred", "monitoring", "closed"].includes(b.status) && b.status !== c.status) {
    if (b.status === "closed" && !str(b.outcome, 2000)) throw new HttpError(400, "Record the outcome before closing.");
    sets.push("status = ?"); vals.push(b.status); changes.status = [c.status, b.status];
    if (b.status === "closed") { sets.push("closed_at = ?", "outcome = ?"); vals.push(now(), str(b.outcome, 2000)); }
  }
  if (b.ageBand && AGE_BANDS.includes(b.ageBand)) { sets.push("age_band = ?"); vals.push(b.ageBand); }
  if (b.body) { const old = await open(env, c.inst_id, `case:${c.id}`, c.enc); sets.push("enc = ?"); vals.push(await seal(env, c.inst_id, `case:${c.id}`, { ...old, ...cleanBody({ ...old, ...b.body }) })); changes.body = true; }
  if (!sets.length) return { ok: true };
  if (!c.first_action_at) { sets.push("first_action_at = ?"); vals.push(now()); }
  sets.push("updated_at = ?"); vals.push(now());
  await env.DB.prepare(`UPDATE cases SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, id).run();
  await addNote(env, c, u, "decision", { text: str(b.reason, 2000) || "Updated", changes });
  await audit(env, ctxOf(u, b.basis), "case.update", c.ref, changes);
  return { ok: true };
}
async function addNote(env, c, u, kind, payload) {
  const id = rid(10);
  await env.DB.prepare("INSERT INTO notes (id, case_id, inst_id, at, author_id, kind, enc) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, c.id, c.inst_id, now(), u?.id || null, kind, await seal(env, c.inst_id, `note:${id}`, payload)).run();
  return id;
}
async function postNote(req, env, u, id) {
  const b = await readJson(req);
  const c = await env.DB.prepare("SELECT * FROM cases WHERE id = ?").bind(id).first();
  const reporterAdding = c && c.reporter_id === u.id && !canSee(u, c);
  if (!c || (!canSee(u, c) && !reporterAdding)) throw new HttpError(403, "This record is restricted.");
  const kind = reporterAdding ? "reporter_info" : ["note", "action", "msg_out", "meeting", "parent_contact"].includes(b.kind) ? b.kind : "note";
  const text = str(b.text, 6000); if (!text) throw new HttpError(400, "Write something first.");
  await addNote(env, c, u, kind, { text });
  const upd = ["updated_at = ?"], v = [now()];
  if (!reporterAdding && !c.first_action_at) { upd.push("first_action_at = ?"); v.push(now()); }
  await env.DB.prepare(`UPDATE cases SET ${upd.join(", ")} WHERE id = ?`).bind(...v, id).run();
  await audit(env, ctxOf(u), `note.${kind}`, c.ref);
  if (reporterAdding) await notifyRoles(env, c.inst_id, c.silo ? ["head", "proprietor"] : ["cpo", "deputy_cpo"], `More information added to ${c.ref}`, "The person who reported a concern has added information.");
  return { ok: true };
}
async function getFile(env, u, fid) {
  const f = await env.DB.prepare("SELECT f.*, c.silo, c.silo_scope, c.ref FROM files f JOIN cases c ON c.id = f.case_id WHERE f.id = ?").bind(fid).first();
  if (!f || !canSee(u, f)) throw new HttpError(403, "Restricted");
  await audit(env, ctxOf(u), "file.read", f.ref);
  return { mime: f.mime, data: await open(env, f.inst_id, `file:${fid}`, f.enc) };
}
async function addReferral(req, env, u, id) {
  const b = await readJson(req);
  const c = await env.DB.prepare("SELECT * FROM cases WHERE id = ?").bind(id).first();
  if (!c || !canSee(u, c)) throw new HttpError(403, "This record is restricted.");
  if (!AGENCIES[b.agency]) throw new HttpError(400, "Choose the agency.");
  const rfid = rid(10), at = now();
  const sla = b.agency === "SARC" ? 72 : b.agency === "EMERGENCY" || b.agency === "NSCDC" ? 1 : 72;
  await env.DB.prepare("INSERT INTO referrals (id, case_id, inst_id, agency, created_at, created_by, method, sent_at, due_at, reference, outcome, enc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(rfid, id, c.inst_id, b.agency, at, u.id, str(b.method, 40) || "phone", str(b.sentAt, 30) || at, hours(sla), str(b.reference, 80), str(b.outcome, 40) || "awaiting", await seal(env, c.inst_id, `ref:${rfid}`, { contact: str(b.contact, 300), spokeTo: str(b.spokeTo, 120), advice: str(b.advice, 2000) })).run();
  await env.DB.prepare("UPDATE cases SET status = CASE WHEN status IN ('new','triaged') THEN 'referred' ELSE status END, first_action_at = COALESCE(first_action_at, ?), updated_at = ? WHERE id = ?").bind(at, at, id).run();
  await audit(env, ctxOf(u, b.basis || "legal"), "referral.create", c.ref, { agency: b.agency, method: b.method });
  return { ok: true, id: rfid };
}
async function updateReferral(req, env, u, rfid) {
  const b = await readJson(req);
  const r = await env.DB.prepare("SELECT r.*, c.silo, c.silo_scope, c.ref FROM referrals r JOIN cases c ON c.id = r.case_id WHERE r.id = ?").bind(rfid).first();
  if (!r || !canSee(u, r)) throw new HttpError(403, "Restricted");
  const old = await open(env, r.inst_id, `ref:${rfid}`, r.enc);
  await env.DB.prepare("UPDATE referrals SET outcome = ?, reference = COALESCE(?, reference), enc = ? WHERE id = ?").bind(str(b.outcome, 40) || r.outcome, str(b.reference, 80) || null, await seal(env, r.inst_id, `ref:${rfid}`, { ...old, advice: str(b.advice, 2000) || old.advice }), rfid).run();
  await audit(env, ctxOf(u), "referral.update", r.ref, { outcome: b.outcome });
  return { ok: true };
}
async function packetLog(req, env, u, id) {
  const b = await readJson(req);
  const c = await env.DB.prepare("SELECT * FROM cases WHERE id = ?").bind(id).first();
  if (!c || !canSee(u, c)) throw new HttpError(403, "Restricted");
  await audit(env, ctxOf(u, b.basis || "legal"), "referral.packet", c.ref, { agency: str(b.agency, 20) });
  await audit(env, ctxOf(u, b.basis || "legal"), "case.export", c.ref, { agency: str(b.agency, 20) });
  return { ok: true };
}

// ---------------------------------------------------------------- Speak Up (anonymous; web, WhatsApp, USSD)
async function speakupInfo(env, codeIn) {
  const i = await env.DB.prepare("SELECT id, name, state, tier FROM inst WHERE code = ?").bind(str(codeIn, 12).toUpperCase()).first();
  if (!i) throw new HttpError(404, "School code not found. Check the code on your school's Speak Up poster.");
  return { name: i.name, state: i.state, tier: i.tier };
}
// Requests that come through the bsoedu.org relay (Azure) carry the user's address in x-sg-client-ip.
// Trust it only when the relay proves itself with the shared RELAY_SECRET; otherwise use Cloudflare's own value.
function clientIp(req, env) {
  const cf = req.headers.get("CF-Connecting-IP") || "local", sec = env.RELAY_SECRET, got = req.headers.get("x-sg-relay") || "";
  if (!sec || got.length !== sec.length) return cf;
  let d = 0; for (let i = 0; i < sec.length; i++) d |= sec.charCodeAt(i) ^ got.charCodeAt(i);
  const ip = (req.headers.get("x-sg-client-ip") || "").trim();
  return d === 0 && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : cf;
}

async function speakupCreate(env, codeIn, b, channel, ipKey) {
  await rateLimit(env, `su:${ipKey}`, 8, 3600);
  const inst = await env.DB.prepare("SELECT * FROM inst WHERE code = ?").bind(str(codeIn, 12).toUpperCase()).first();
  if (!inst) throw new HttpError(404, "School code not found.");
  if (!str(b.what, 6000)) throw new HttpError(400, "Please say what happened.");
  const track = code(8), pin = digits(4);
  const r = await createCase(env, inst, { ...b, clientId: null, reporter: { name: b.contactOk ? str(b.reporterName, 80) : "", role: str(b.reporterRole, 40) || "student" } }, { channel });
  await env.DB.prepare("UPDATE cases SET track_hash = ?, pin_hash = ? WHERE id = ?").bind(await pep(env, track), await pep(env, `${track}:${pin}`), r.id).run();
  return { track, pin, ref: r.ref };
}
async function speakupCase(env, track, pin) {
  const c = await env.DB.prepare("SELECT * FROM cases WHERE track_hash = ?").bind(await pep(env, str(track, 12).toUpperCase())).first();
  if (!c || c.pin_hash !== await pep(env, `${str(track, 12).toUpperCase()}:${str(pin, 6)}`)) { await rateLimit(env, `sut:${track}`, 10, 3600); throw new HttpError(404, "Code or PIN not recognised."); }
  return c;
}
async function speakupThread(env, b) {
  const c = await speakupCase(env, b.track, b.pin);
  const notes = ((await env.DB.prepare("SELECT id, at, kind, enc FROM notes WHERE case_id = ? AND kind IN ('msg_in','msg_out') ORDER BY at").bind(c.id).all()).results || []);
  const msgs = await Promise.all(notes.map(async n => ({ at: n.at, from: n.kind === "msg_in" ? "you" : "school", text: (await open(env, c.inst_id, `note:${n.id}`, n.enc))?.text })));
  const label = { new: "Received", triaged: "Being looked at", referred: "Passed to the right people for help", monitoring: "Being followed up", closed: "Closed" }[c.status] || "Received";
  return { status: c.status, label, messages: msgs };
}
async function speakupReply(env, b) {
  const c = await speakupCase(env, b.track, b.pin);
  const text = str(b.text, 3000); if (!text) throw new HttpError(400, "Write a message.");
  await addNote(env, c, null, "msg_in", { text });
  await env.DB.prepare("UPDATE cases SET updated_at = ? WHERE id = ?").bind(now(), c.id).run();
  await notifyRoles(env, c.inst_id, c.silo ? ["head", "proprietor"] : ["cpo", "deputy_cpo"], `New Speak Up message on ${c.ref}`, "The anonymous reporter sent a new message.");
  return { ok: true };
}

// ---------------------------------------------------------------- WhatsApp Cloud API (off until WA_* are set)
async function waSend(env, to, body) {
  if (!env.WA_TOKEN || !env.WA_PHONE_ID) return false;
  const r = await fetch(`https://graph.facebook.com/v21.0/${env.WA_PHONE_ID}/messages`, { method: "POST", headers: { authorization: `Bearer ${env.WA_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to, ...body }) });
  if (!r.ok) console.error("wa", r.status, (await r.text()).slice(0, 300));
  return r.ok;
}
const waText = (env, to, text) => waSend(env, to, { type: "text", text: { body: text.slice(0, 4000) } });
async function waAlert(env, instId, roles, ref, tier) {
  // Alert numbers are set by the Head/CPO in Settings (phones are otherwise stored only as hashes). The template carries no case details.
  if (!env.WA_TOKEN || !env.WA_ALERT_TEMPLATE) return;
  const inst = await env.DB.prepare("SELECT settings FROM inst WHERE id = ?").bind(instId).first();
  const s = JSON.parse(inst?.settings || "{}");
  for (const to of (s.alert_numbers || []).slice(0, 5)) await waSend(env, to, { type: "template", template: { name: env.WA_ALERT_TEMPLATE, language: { code: "en" }, components: [{ type: "body", parameters: [{ type: "text", text: ref }, { type: "text", text: TIERS[tier].label }] }] } });
}
async function waWebhook(req, env, url) {
  if (req.method === "GET") {
    if (env.WA_VERIFY_TOKEN && url.searchParams.get("hub.verify_token") === env.WA_VERIFY_TOKEN) return new Response(url.searchParams.get("hub.challenge") || "");
    return new Response("Forbidden", { status: 403 });
  }
  if (!env.WA_APP_SECRET) return new Response("WhatsApp not configured", { status: 503 });
  const raw = await req.text();
  const key = await crypto.subtle.importKey("raw", enc.encode(env.WA_APP_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = "sha256=" + hex(await crypto.subtle.sign("HMAC", key, enc.encode(raw)));
  if (sig !== req.headers.get("x-hub-signature-256")) return new Response("Bad signature", { status: 401 });
  const body = JSON.parse(raw || "{}");
  let claimed = false;   // tells a forwarding system (shared number) whether SafeGuard took the conversation
  for (const e of body.entry || []) for (const ch of e.changes || []) for (const m of ch.value?.messages || []) {
    const from = m.from, text = (m.text?.body || m.interactive?.list_reply?.id || m.interactive?.button_reply?.id || "").trim();
    try { const reply = await waFlow(env, from, text); if (reply !== null) { claimed = true; if (reply) await waText(env, from, reply); } } catch (err) { console.error("waflow", err.message); }
  }
  return new Response(JSON.stringify({ claimed }), { headers: { "content-type": "application/json" } });
}
const WA_CATS = [["1", "physical", "Someone is hurting a child"], ["2", "sexual", "Sexual abuse or harassment"], ["3", "bullying", "Bullying"], ["4", "staff", "A teacher/staff member did something wrong"], ["5", "security", "Danger or attack at school"], ["6", "neglect", "Child not cared for"], ["7", "other", "Something else"]];
async function waFlow(env, from, text) {
  const ph = await pep(env, `phone:${from}`);
  const row = await env.DB.prepare("SELECT state FROM wa WHERE phone_hash = ?").bind(ph).first();
  const s = JSON.parse(row?.state || "{}");
  const save = st => env.DB.prepare("INSERT INTO wa (phone_hash, state, updated_at) VALUES (?, ?, ?) ON CONFLICT(phone_hash) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at").bind(ph, JSON.stringify(st), now()).run();
  const t = text.toUpperCase();
  // Shared number (WA_SHARED=true): the same WhatsApp number serves other services too, so SafeGuard only answers
  // conversations that start with SAFEGUARD or SPEAK UP (not REPORT: EstateCopilot tenants use that word), and stays silent on everything else.
  const shared = env.WA_SHARED === "true", start = /^(SAFEGUARD|SAFE GUARD|SPEAK ?UP)\b/.test(t);
  if (shared && !s.step && !start) return null;
  await rateLimit(env, `wa:${ph}`, 40, 3600);
  if (!s.step || start || (!shared && ["MENU", "HI", "HELLO", "START"].includes(t))) {
    await save({ step: "code" });
    return "SafeGuard: report a safeguarding concern safely.\nIf someone is in danger now, call 112.\n\nSend your school's Speak Up code (on the school poster). Send STOP at any time to cancel.";
  }
  if (t === "STOP") { await save({}); return `Cancelled. Nothing was sent. Send ${shared ? "SAFEGUARD" : "HI"} to start again.`; }
  if (s.step === "code") {
    const inst = await env.DB.prepare("SELECT id, name FROM inst WHERE code = ?").bind(t).first();
    if (!inst) return "That code was not found. Check the poster and send it again, or send STOP.";
    const staff = await env.DB.prepare("SELECT id FROM users WHERE inst_id = ? AND phone_hash = ? AND active = 1").bind(inst.id, ph).first();
    await save({ step: "cat", code: t, staff: staff?.id || null });
    return `${inst.name}.\nWhat is the concern? Reply with a number:\n${WA_CATS.map(c => `${c[0]}. ${c[2]}`).join("\n")}`;
  }
  if (s.step === "cat") {
    const c = WA_CATS.find(c => c[0] === t); if (!c) return "Reply with a number from 1 to 7.";
    await save({ ...s, step: "danger", cat: c[1] });
    return "Is a child in danger right now? Reply 1 for YES or 2 for NO.";
  }
  if (s.step === "danger") {
    if (!["1", "2"].includes(t)) return "Reply 1 for YES or 2 for NO.";
    await save({ ...s, step: "what", danger: t === "1" });
    return `${t === "1" ? "If you can, call 112 now. The school will be alerted.\n\n" : ""}Briefly, what happened, where and when? Please use initials, not full names. Do not send photos of children.`;
  }
  if (s.step === "what") {
    if (text.length < 5) return "Please write a little more about what happened.";
    const inst = await env.DB.prepare("SELECT * FROM inst WHERE code = ?").bind(s.code).first();
    if (s.staff) {
      const r = await createCase(env, inst, { category: s.cat, danger: s.danger, what: text }, { channel: "whatsapp", reporter: s.staff });
      await save({});
      return `Thank you. Your report ${r.ref} has been sent to the school's Child Protection Officer. Add details in the SafeGuard app. Do not discuss it in WhatsApp groups.`;
    }
    const r = await speakupCreate(env, s.code, { category: s.cat, danger: s.danger, what: text }, "whatsapp", ph);
    await save({});
    return `Thank you. Your report has been sent safely to the school's Child Protection Officer.\nYour code: ${r.track}\nYour PIN: ${r.pin}\nKeep them private. Use them on the Speak Up page to see replies. You can delete this chat now.`;
  }
  await save({}); return `Send ${shared ? "SAFEGUARD" : "HI"} to start a report.`;
}

// ---------------------------------------------------------------- USSD (Africa's Talking; stateless: text is the full path)
const USSD_CATS = [["physical", "Someone hurting a child"], ["sexual", "Sexual abuse/harassment"], ["bullying", "Bullying"], ["staff", "Teacher/staff misconduct"], ["security", "Danger/attack at school"], ["other", "Other"]];
async function ussd(req, env) {
  const f = await req.formData();
  const parts = String(f.get("text") || "").split("*").filter((x, i, a) => !(x === "" && a.length === 1));
  const phone = String(f.get("phoneNumber") || "");
  const ph = await pep(env, `phone:${phone}`);
  const out = (t, end = false) => new Response(`${end ? "END" : "CON"} ${t}`, { headers: { "content-type": "text/plain" } });
  try { await rateLimit(env, `ussd:${ph}`, 30, 3600); } catch { return out("Too many attempts. Try later.", true); }
  if (!parts.length) return out("SafeGuard schools\nDanger now? Call 112\n1. Report a concern\n2. Check my report");
  if (parts[0] === "1") {
    if (parts.length === 1) return out("Enter your school's Speak Up code:");
    const inst = await env.DB.prepare("SELECT * FROM inst WHERE code = ?").bind(parts[1].toUpperCase()).first();
    if (!inst) return out("School code not found. Check the poster and dial again.", true);
    if (parts.length === 2) return out(`${inst.name.slice(0, 40)}\nWhat is it about?\n${USSD_CATS.map((c, i) => `${i + 1}. ${c[1]}`).join("\n")}`);
    const cat = USSD_CATS[int(parts[2]) - 1]; if (!cat) return out("Invalid choice.", true);
    if (parts.length === 3) return out("Is a child in danger now?\n1. Yes\n2. No");
    if (parts.length === 4) return out(`${parts[3] === "1" ? "Call 112 if you can.\n" : ""}Type what happened (where, when). Use initials:`);
    const what = parts.slice(4).join(" ").slice(0, 300);
    const r = await speakupCreate(env, inst.code, { category: cat[0], danger: parts[3] === "1", what }, "ussd", ph);
    if (env.AT_API_KEY && env.AT_USERNAME) await smsSend(env, phone, `SafeGuard: report received. Code ${r.track} PIN ${r.pin}. Keep private. Dial again and choose 2 to check.`);
    return out(`Report sent to the school safeguarding officer.\nCode: ${r.track}\nPIN: ${r.pin}\nKeep them private.`, true);
  }
  if (parts[0] === "2") {
    if (parts.length === 1) return out("Enter your report code:");
    if (parts.length === 2) return out("Enter your PIN:");
    try { const th = await speakupThread(env, { track: parts[1], pin: parts[2] }); const last = th.messages.filter(m => m.from === "school").pop(); return out(`Status: ${th.label}${last ? `\nSchool says: ${last.text.slice(0, 90)}` : ""}`, true); }
    catch { return out("Code or PIN not recognised.", true); }
  }
  return out("Invalid choice.", true);
}
async function smsSend(env, to, message) {
  try {
    const body = new URLSearchParams({ username: env.AT_USERNAME, to, message, ...(env.AT_SENDER ? { from: env.AT_SENDER } : {}) });
    await fetch(env.AT_USERNAME === "sandbox" ? "https://api.sandbox.africastalking.com/version1/messaging" : "https://api.africastalking.com/version1/messaging", { method: "POST", headers: { apiKey: env.AT_API_KEY, accept: "application/json", "content-type": "application/x-www-form-urlencoded" }, body });
  } catch (e) { console.error("sms", e.message); }
}

// ---------------------------------------------------------------- staff, Code of Conduct, micro-courses, CPD compliance (Loop 1)
async function roster(env, u) {
  need(u, ["cpo", "deputy_cpo", "head", "proprietor", "committee", "auditor"]);
  const rows = (await env.DB.prepare("SELECT * FROM roster WHERE inst_id = ? AND active = 1 ORDER BY name").bind(u.inst_id).all()).results || [];
  const coc = (await env.DB.prepare("SELECT roster_id, MAX(signed_at) signed_at, version FROM coc WHERE inst_id = ? GROUP BY roster_id").bind(u.inst_id).all()).results || [];
  const learn = (await env.DB.prepare("SELECT * FROM learning WHERE inst_id = ?").bind(u.inst_id).all()).results || [];
  const inst = await instOf(env, u.inst_id); const s = JSON.parse(inst.settings || "{}");
  const required = s.required_courses || ["recognise-respond", "code-of-conduct", "positive-discipline"];
  const cpd = await cpdStatus(env, rows.map(r => r.email).filter(Boolean));
  return { required, staff: rows.map(r => {
    const mine = learn.filter(l => l.roster_id === r.id), done = new Set(mine.filter(l => l.completed_at).map(l => l.course));
    const signed = coc.find(c => c.roster_id === r.id);
    const missing = required.filter(c => !done.has(c));
    const assigned = mine.filter(l => !l.completed_at).map(l => ({ course: l.course, reason: l.reason, assigned_at: l.assigned_at }));
    return { ...r, coc: signed?.signed_at || null, done: [...done], assigned, missing, cpd: cpd[r.email] || null, ready: !!signed && !missing.length };
  }) };
}
async function cpdStatus(env, emails) {
  if (!env.CPD || !emails.length) return {};
  try { const r = await env.CPD.fetch("https://sg.internal/internal/sg/compliance", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ emails: emails.slice(0, 500) }) }); return r.ok ? (await r.json()).byEmail || {} : {}; }
  catch { return {}; }
}
async function rosterAdd(req, env, u) {
  need(u, ["cpo", "deputy_cpo", "head", "proprietor"]);
  const b = await readJson(req); const list = Array.isArray(b.staff) ? b.staff : [b];
  let n = 0;
  for (const p of list.slice(0, 500)) {
    const name = str(p.name, 120); if (!name) continue;
    await env.DB.prepare("INSERT INTO roster (id, inst_id, name, job, phone_last4, email, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(rid(8), u.inst_id, name, str(p.job, 60) || "teacher", str(p.phone, 20).replace(/\D/g, "").slice(-4) || null, str(p.email, 200).toLowerCase() || null, now()).run(); n++;
  }
  await audit(env, ctxOf(u), "roster.add", "", { n });
  return { ok: true, added: n };
}
async function rosterRemove(env, u, id) { need(u, ["cpo", "head", "proprietor"]); await env.DB.prepare("UPDATE roster SET active = 0 WHERE id = ? AND inst_id = ?").bind(id, u.inst_id).run(); await audit(env, ctxOf(u), "roster.remove", id); return { ok: true }; }
async function cocSign(req, env, u) {
  const b = await readJson(req);
  const r = await env.DB.prepare("SELECT * FROM roster WHERE id = ? AND inst_id = ?").bind(str(b.rosterId, 40), u.inst_id).first();
  if (!r) throw new HttpError(404, "Staff member not found");
  if (!str(b.signedName, 120)) throw new HttpError(400, "Type your full name to sign.");
  if (!b.agree) throw new HttpError(400, "Tick to confirm you have read and agree to the Code of Conduct.");
  await env.DB.prepare("INSERT INTO coc (id, inst_id, roster_id, signed_name, signed_at, version, witness_id) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(rid(8), u.inst_id, r.id, str(b.signedName, 120), now(), str(b.version, 20) || "2026.1", u.id).run();
  await audit(env, ctxOf(u), "coc.sign", r.name);
  return { ok: true };
}
async function learnDone(req, env, u) {
  const b = await readJson(req);
  const r = await env.DB.prepare("SELECT * FROM roster WHERE id = ? AND inst_id = ?").bind(str(b.rosterId, 40), u.inst_id).first();
  if (!r) throw new HttpError(404, "Staff member not found");
  const course = str(b.course, 40), score = int(b.score);
  if (score < 2) throw new HttpError(400, "Pass the check (2 out of 3) to complete the course.");
  await env.DB.prepare("INSERT INTO learning (inst_id, roster_id, course, assigned_at, reason, completed_at, score) VALUES (?, ?, ?, ?, 'self', ?, ?) ON CONFLICT(roster_id, course) DO UPDATE SET completed_at = excluded.completed_at, score = excluded.score").bind(u.inst_id, r.id, course, now(), now(), score).run();
  await audit(env, ctxOf(u), "learning.complete", r.name, { course, score });
  return { ok: true };
}
async function myRoster(env, u) { return env.DB.prepare("SELECT * FROM roster WHERE inst_id = ? AND (user_id = ? OR (email = ? AND email IS NOT NULL)) AND active = 1").bind(u.inst_id, u.id, u.email).first(); }

// ---------------------------------------------------------------- patterns → training (Loop 2)
async function detectPatterns(env) {
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const rows = (await env.DB.prepare("SELECT inst_id, category, COUNT(*) n FROM cases WHERE created_at > ? GROUP BY inst_id, category").bind(since).all()).results || [];
  let fired = 0;
  for (const r of rows) {
    const th = PATTERN_THRESHOLD[r.category] || PATTERN_THRESHOLD.default;
    if (r.n < th) continue;
    const recent = await env.DB.prepare("SELECT id FROM patterns WHERE inst_id = ? AND category = ? AND detected_at > ?").bind(r.inst_id, r.category, since).first();
    if (recent) continue;
    const course = PATTERN_COURSES[r.category] || "recognise-respond";
    await env.DB.prepare("INSERT INTO patterns (id, inst_id, category, count, window_days, detected_at, course) VALUES (?, ?, ?, ?, 30, ?, ?)").bind(rid(8), r.inst_id, r.category, r.n, now(), course).run();
    const staff = (await env.DB.prepare("SELECT id FROM roster WHERE inst_id = ? AND active = 1").bind(r.inst_id).all()).results || [];
    for (const s of staff) await env.DB.prepare("INSERT INTO learning (inst_id, roster_id, course, assigned_at, reason) VALUES (?, ?, ?, ?, ?) ON CONFLICT(roster_id, course) DO UPDATE SET assigned_at = excluded.assigned_at, reason = excluded.reason, completed_at = NULL").bind(r.inst_id, s.id, course, now(), `Pattern: ${CATEGORIES[r.category]?.label || r.category}`).run();
    await audit(env, { actor: "system", inst: r.inst_id }, "pattern.detected", r.category, { count: r.n, course });
    await notifyRoles(env, r.inst_id, ["cpo", "head", "committee"], "Pattern detected: refresher training assigned",
      `SafeGuard noticed ${r.n} concerns about "${CATEGORIES[r.category]?.label || r.category}" in the last 30 days. A 5-minute refresher ("${course}") has been assigned to all staff. Please discuss at the next School Safety Committee meeting.`);
    if (env.CPD) { try { await env.CPD.fetch("https://sg.internal/internal/sg/pattern", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "safeguarding.pattern.detected", category: r.category, course, count: r.n, state: (await instOf(env, r.inst_id)).state }) }); } catch { /* optional */ } }
    fired++;
  }
  return fired;
}
async function slaSweep(env) {
  const due = (await env.DB.prepare("SELECT id, inst_id, ref, tier, silo, silo_scope FROM cases WHERE status != 'closed' AND first_action_at IS NULL AND sla_due < ?").bind(now()).all()).results || [];
  const byInst = {};
  for (const c of due) (byInst[c.inst_id] ||= []).push(c);
  for (const [inst, list] of Object.entries(byInst)) await notifyRoles(env, inst, ["cpo", "deputy_cpo", "head"], `${list.length} concern(s) past their response time`, `These concerns have had no recorded action within their response time: ${list.map(c => c.silo ? "(sealed case)" : c.ref).join(", ")}.`);
  const br = (await env.DB.prepare("SELECT * FROM breaches WHERE status = 'suspected' AND deadline < ?").bind(hours(24)).all()).results || [];
  for (const b of br) await notifyRoles(env, b.inst_id, ["head", "proprietor"], "Data breach assessment due within 24 hours", `A suspected breach (${b.kind}) detected ${b.detected_at} must be assessed. NDPC notification deadline: ${b.deadline}.`, true);
  return { overdue: due.length, breaches: br.length };
}

// ---------------------------------------------------------------- dashboards and dossier (Loop 4)
async function stats(env, u) {
  need(u, [...CASE_ROLES, "committee", "auditor"]);
  const q = (sql, ...v) => env.DB.prepare(sql).bind(u.inst_id, ...v).all().then(r => r.results || []);
  const since = new Date(Date.now() - 365 * 86400_000).toISOString();
  const [byCat, byTier, byStatus, sla, refs, open, pats] = await Promise.all([
    q("SELECT category, COUNT(*) n FROM cases WHERE inst_id = ? AND created_at > ? GROUP BY category", since),
    q("SELECT tier, COUNT(*) n FROM cases WHERE inst_id = ? AND created_at > ? GROUP BY tier", since),
    q("SELECT status, COUNT(*) n FROM cases WHERE inst_id = ? GROUP BY status"),
    env.DB.prepare("SELECT COUNT(*) total, SUM(CASE WHEN first_action_at IS NOT NULL AND first_action_at <= sla_due THEN 1 ELSE 0 END) on_time, SUM(CASE WHEN first_action_at IS NULL AND sla_due < ? AND status != 'closed' THEN 1 ELSE 0 END) overdue FROM cases WHERE inst_id = ? AND created_at > ?").bind(now(), u.inst_id, since).all().then(r => r.results || []),
    q("SELECT agency, COUNT(*) n, SUM(CASE WHEN outcome = 'accepted' THEN 1 ELSE 0 END) accepted FROM referrals WHERE inst_id = ? GROUP BY agency"),
    q("SELECT COUNT(*) n FROM cases WHERE inst_id = ? AND status != 'closed'"),
    q("SELECT category, count, detected_at, course FROM patterns WHERE inst_id = ? ORDER BY detected_at DESC LIMIT 10")
  ]);
  return { byCat, byTier, byStatus, sla: sla[0] || {}, refs, open: open[0]?.n || 0, patterns: pats };
}
async function dossier(env, u) {
  need(u, ["cpo", "deputy_cpo", "head", "proprietor", "committee", "auditor"]);
  const inst = await instOf(env, u.inst_id);
  const [st, ros, chk, vis, br] = await Promise.all([stats(env, { ...u, role: "auditor" }), roster(env, { ...u, role: "auditor" }),
    env.DB.prepare("SELECT * FROM checklist WHERE inst_id = ?").bind(u.inst_id).all().then(r => r.results || []),
    env.DB.prepare("SELECT COUNT(*) n, COUNT(DISTINCT substr(in_at,1,10)) days FROM visitors WHERE inst_id = ? AND in_at > ?").bind(u.inst_id, new Date(Date.now() - 90 * 86400_000).toISOString()).first(),
    env.DB.prepare("SELECT kind, detected_at, status, notified_ndpc_at FROM breaches WHERE inst_id = ? ORDER BY detected_at DESC LIMIT 20").bind(u.inst_id).all().then(r => r.results || [])]);
  const staff = ros.staff, n = staff.length || 1;
  await audit(env, ctxOf(u, "public"), "dossier.generate");
  return { inst: { name: inst.name, state: STATES[inst.state]?.name, lga: inst.lga, tier: inst.tier, code: inst.code }, generated: now(), stats: st,
    staff: { total: staff.length, coc: staff.filter(s => s.coc).length, ready: staff.filter(s => s.ready).length, pct_coc: Math.round(100 * staff.filter(s => s.coc).length / n), pct_ready: Math.round(100 * staff.filter(s => s.ready).length / n), cpd_certified: staff.filter(s => s.cpd?.certificates?.length).length },
    checklist: CHECKLIST.map(([k, label]) => ({ key: k, label, ...(chk.find(c => c.item === k) || { status: "not_started" }) })), visitors: vis, breaches: br, law: stateLaw(inst.state) };
}

// ---------------------------------------------------------------- visitors, checklist, directory, breaches, admin
async function visitorsList(env, u, url) {
  need(u, ["security", "cpo", "deputy_cpo", "head", "proprietor", "committee"]);
  const day = str(url.searchParams.get("day"), 10) || now().slice(0, 10);
  return { visitors: (await env.DB.prepare("SELECT v.*, u.name logged_by_name FROM visitors v LEFT JOIN users u ON u.id = v.logged_by WHERE v.inst_id = ? AND substr(in_at,1,10) = ? ORDER BY in_at DESC").bind(u.inst_id, day).all()).results || [] };
}
async function visitorIn(req, env, u) {
  need(u, ["security", "cpo", "deputy_cpo", "head", "proprietor"]);
  const b = await readJson(req); if (!str(b.name, 120)) throw new HttpError(400, "Enter the visitor's name.");
  const id = rid(8);
  await env.DB.prepare("INSERT INTO visitors (id, inst_id, name, phone_last4, org, purpose, host, id_checked, badge, in_at, logged_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, u.inst_id, str(b.name, 120), str(b.phone, 20).replace(/\D/g, "").slice(-4) || null, str(b.org, 120), str(b.purpose, 200), str(b.host, 120), b.idChecked ? 1 : 0, str(b.badge, 20), now(), u.id).run();
  return { ok: true, id };
}
async function visitorOut(env, u, id) { need(u, ["security", "cpo", "deputy_cpo", "head", "proprietor"]); await env.DB.prepare("UPDATE visitors SET out_at = ? WHERE id = ? AND inst_id = ?").bind(now(), id, u.inst_id).run(); return { ok: true }; }
async function checklistGet(env, u) { need(u, [...CASE_ROLES, "committee", "auditor"]); const rows = (await env.DB.prepare("SELECT * FROM checklist WHERE inst_id = ?").bind(u.inst_id).all()).results || []; return { items: CHECKLIST.map(([k, l]) => ({ key: k, label: l, ...(rows.find(r => r.item === k) || { status: "not_started" }) })) }; }
async function checklistSet(req, env, u) {
  need(u, ["cpo", "deputy_cpo", "head", "proprietor", "committee"]);
  const b = await readJson(req); if (!CHECKLIST.find(c => c[0] === b.item)) throw new HttpError(400, "Unknown item");
  await env.DB.prepare("INSERT INTO checklist (inst_id, item, status, evidence, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(inst_id, item) DO UPDATE SET status = excluded.status, evidence = excluded.evidence, updated_at = excluded.updated_at, updated_by = excluded.updated_by")
    .bind(u.inst_id, b.item, ["done", "in_progress", "not_started"].includes(b.status) ? b.status : "in_progress", str(b.evidence, 500), now(), u.name || u.email).run();
  await audit(env, ctxOf(u), "checklist.update", b.item, { status: b.status });
  return { ok: true };
}
async function directoryGet(env, u) {
  const inst = await instOf(env, u.inst_id); const zone = STATES[inst.state]?.naptip_zone;
  const rows = (await env.DB.prepare("SELECT * FROM directory WHERE (inst_id IS NULL OR inst_id = ?) AND (state IS NULL OR state = ?) AND (zone IS NULL OR zone = ?) ORDER BY agency, inst_id IS NULL").bind(u.inst_id, inst.state, zone).all()).results || [];
  const replaced = new Set(rows.map(r => r.replaces).filter(Boolean));
  return { state: STATES[inst.state]?.name, zone, entries: rows.filter(r => !replaced.has(r.id)).map(r => ({ ...r, verified: !!r.verified_at, local: !!r.inst_id })), agencies: AGENCIES };
}
async function directorySave(req, env, u) {
  need(u, ["cpo", "deputy_cpo", "head", "proprietor"]);
  const b = await readJson(req); const inst = await instOf(env, u.inst_id);
  if (!AGENCIES[b.agency] || !str(b.name, 200)) throw new HttpError(400, "Choose the agency and enter a name.");
  if (b.id) {
    const ex = await env.DB.prepare("SELECT * FROM directory WHERE id = ?").bind(b.id).first();
    if (!ex) throw new HttpError(404, "Not found");
    if (ex.inst_id && ex.inst_id !== u.inst_id) throw new HttpError(403, "Not yours");
    if (!ex.inst_id) { // national entry: the school keeps its own verified copy
      await env.DB.prepare("DELETE FROM directory WHERE inst_id = ? AND replaces = ?").bind(u.inst_id, ex.id).run();
      await env.DB.prepare("INSERT INTO directory (id, inst_id, state, zone, agency, name, phone, email, web, address, source, verified_by, verified_at, notes, created_at, replaces) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(rid(8), u.inst_id, inst.state, b.agency, str(b.name, 200), str(b.phone, 80) || ex.phone, str(b.email, 120) || ex.email, str(b.web, 200) || ex.web, str(b.address, 300) || ex.address, ex.source, b.verified ? u.name || u.email : null, b.verified ? now() : null, str(b.notes, 300), now(), ex.id).run();
    } else await env.DB.prepare("UPDATE directory SET agency = ?, name = ?, phone = ?, email = ?, web = ?, address = ?, notes = ?, verified_by = ?, verified_at = ? WHERE id = ?")
      .bind(b.agency, str(b.name, 200), str(b.phone, 80), str(b.email, 120), str(b.web, 200), str(b.address, 300), str(b.notes, 300), b.verified ? u.name || u.email : null, b.verified ? now() : null, b.id).run();
  } else await env.DB.prepare("INSERT INTO directory (id, inst_id, state, agency, name, phone, email, web, address, source, verified_by, verified_at, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'school', ?, ?, ?, ?)")
    .bind(rid(8), u.inst_id, inst.state, b.agency, str(b.name, 200), str(b.phone, 80), str(b.email, 120), str(b.web, 200), str(b.address, 300), b.verified ? u.name || u.email : null, b.verified ? now() : null, str(b.notes, 300), now()).run();
  await audit(env, ctxOf(u), "directory.save", b.agency, { verified: !!b.verified });
  return { ok: true };
}
async function breachesGet(env, u) { need(u, ["head", "proprietor", "cpo"]); return { breaches: (await env.DB.prepare("SELECT * FROM breaches WHERE inst_id = ? ORDER BY detected_at DESC").bind(u.inst_id).all()).results || [] }; }
async function breachSave(req, env, u) {
  need(u, ["head", "proprietor", "cpo"]);
  const b = await readJson(req);
  if (b.id) {
    await env.DB.prepare("UPDATE breaches SET status = ?, notes = ?, assessed_by = ?, notified_ndpc_at = COALESCE(?, notified_ndpc_at), ndpc_ref = COALESCE(?, ndpc_ref) WHERE id = ? AND inst_id = ?")
      .bind(["suspected", "not_a_breach", "contained", "notified", "closed"].includes(b.status) ? b.status : "suspected", str(b.notes, 3000), u.email, b.status === "notified" ? now() : null, str(b.ndpcRef, 80) || null, b.id, u.inst_id).run();
  } else {
    await env.DB.prepare("INSERT INTO breaches (id, inst_id, detected_at, kind, detail, status, deadline, notes) VALUES (?, ?, ?, 'manual', ?, 'suspected', ?, ?)").bind(rid(8), u.inst_id, now(), str(b.detail, 500) || "Reported by staff", hours(72), str(b.notes, 3000)).run();
  }
  await audit(env, ctxOf(u), "breach.update", b.id || "new", { status: b.status });
  return { ok: true };
}
async function auditGet(env, u, url) {
  need(u, ["head", "proprietor", "auditor"]);
  const rows = (await env.DB.prepare("SELECT at, actor, role, action, target, basis, hash FROM audit WHERE inst_id = ? ORDER BY id DESC LIMIT ?").bind(u.inst_id, Math.min(int(url.searchParams.get("n"), 200), 1000)).all()).results || [];
  return { audit: rows.map(r => ({ ...r, target: r.action.startsWith("case") && u.role === "auditor" ? "(case)" : r.target })) };
}
async function verifyChain(env) {
  const rows = (await env.DB.prepare("SELECT * FROM audit ORDER BY id").all()).results || [];
  let prev = "genesis";
  for (const r of rows) {
    const h = await sha256(prev + JSON.stringify({ at: r.at, inst: r.inst_id, actor: r.actor, role: r.role, action: r.action, target: r.target, basis: r.basis, detail: r.detail }));
    if (r.prev !== prev || r.hash !== h) return { ok: false, brokenAt: r.id, entries: rows.length };
    prev = r.hash;
  }
  return { ok: true, entries: rows.length };
}
async function instSettings(req, env, u) {
  const inst = await instOf(env, u.inst_id);
  if (req.method === "GET") return { inst: { ...inst, settings: JSON.parse(inst.settings || "{}") }, users: ["head", "proprietor", "cpo"].includes(u.role) ? (await env.DB.prepare("SELECT id, email, name, role, phone_last4, active, last_login FROM users WHERE inst_id = ? ORDER BY role, name").bind(u.inst_id).all()).results : undefined };
  need(u, ["head", "proprietor", "cpo"]);
  const b = await readJson(req); const s = JSON.parse(inst.settings || "{}");
  if (Array.isArray(b.requiredCourses)) s.required_courses = b.requiredCourses.slice(0, 12).map(x => str(x, 40));
  if (Array.isArray(b.alertNumbers)) s.alert_numbers = b.alertNumbers.slice(0, 5).map(x => str(x, 20).replace(/\D/g, "")).filter(Boolean);
  await env.DB.prepare("UPDATE inst SET name = COALESCE(?, name), lga = COALESCE(?, lga), address = COALESCE(?, address), phone = COALESCE(?, phone), settings = ? WHERE id = ?").bind(str(b.name, 200) || null, str(b.lga, 80) || null, str(b.address, 300) || null, str(b.phone, 40) || null, JSON.stringify(s), u.inst_id).run();
  await audit(env, ctxOf(u), "inst.settings");
  return { ok: true };
}
async function userSave(req, env, u) {
  need(u, ["head", "proprietor", "cpo"]);
  const b = await readJson(req);
  const role = ROLES[b.role] ? b.role : "staff";
  if (["head", "proprietor"].includes(role) && !["head", "proprietor"].includes(u.role)) throw new HttpError(403, "Only the Head or Proprietor can add those roles.");
  const email = str(b.email, 200).toLowerCase(); if (!/@/.test(email)) throw new HttpError(400, "Enter an email address.");
  const phone = str(b.phone, 20).replace(/\D/g, "").replace(/^0/, "234");
  const ex = await env.DB.prepare("SELECT id FROM users WHERE email = ? AND inst_id = ?").bind(email, u.inst_id).first();
  if (ex) await env.DB.prepare("UPDATE users SET name = ?, role = ?, active = ?, phone_hash = COALESCE(?, phone_hash), phone_last4 = COALESCE(?, phone_last4) WHERE id = ?").bind(str(b.name, 120), role, b.active === false ? 0 : 1, phone ? await pep(env, `phone:${phone}`) : null, phone ? phone.slice(-4) : null, ex.id).run();
  else {
    const id = rid(8);
    await env.DB.prepare("INSERT INTO users (id, inst_id, email, phone_hash, phone_last4, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(id, u.inst_id, email, phone ? await pep(env, `phone:${phone}`) : null, phone ? phone.slice(-4) : null, str(b.name, 120), role, now()).run();
    await env.DB.prepare("INSERT INTO roster (id, inst_id, name, job, email, user_id, created_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM roster WHERE inst_id = ? AND email = ?)").bind(rid(8), u.inst_id, str(b.name, 120) || email, role, email, id, now(), u.inst_id, email).run();
    await mail(env, email, "You have been added to SafeGuard", `You have been added to SafeGuard for your school as: ${ROLES[role]}. Sign in with this email at ${env.SITE_URL || ""}. You will get a one-time code; no password is needed.`);
  }
  await audit(env, ctxOf(u), "user.save", email, { role });
  return { ok: true };
}
async function platformInst(req, env, u) {
  if (!u.isAdmin) throw new HttpError(403, "Platform admins only");
  if (req.method === "GET") return { institutions: (await env.DB.prepare("SELECT i.id, i.name, i.code, i.state, i.tier, i.created_at, (SELECT COUNT(*) FROM users WHERE inst_id = i.id) users, (SELECT COUNT(*) FROM cases WHERE inst_id = i.id) + (SELECT COUNT(*) FROM roster WHERE inst_id = i.id) + (SELECT COUNT(*) FROM visitors WHERE inst_id = i.id) + (SELECT COUNT(*) FROM coc WHERE inst_id = i.id) + (SELECT COUNT(*) FROM users WHERE inst_id = i.id AND last_login IS NOT NULL) used FROM inst i ORDER BY created_at DESC").all()).results };
  const b = await readJson(req);
  if (!str(b.name, 200) || !STATES[b.state] || !["basic", "senior", "tertiary", "mixed"].includes(b.tier)) throw new HttpError(400, "Enter the name, state and level.");
  const email = str(b.headEmail, 200).toLowerCase(); if (!/@/.test(email)) throw new HttpError(400, "Enter the Head's email.");
  const cpo = str(b.cpoEmail, 200).toLowerCase();
  if (cpo && !/@/.test(cpo)) throw new HttpError(400, "Check the Child Protection Officer's email.");
  if (cpo && cpo === email) throw new HttpError(400, "The Child Protection Officer must be a different person from the Head. Leave the CPO blank for now; the Head can add them later in Settings.");
  const name = str(b.name, 200);
  if (await env.DB.prepare("SELECT 1 FROM inst WHERE lower(name) = lower(?) AND state = ?").bind(name, b.state).first()) throw new HttpError(409, "A school with this name already exists in this state. Check the list below.");
  const id = rid(8); let c; for (let i = 0; i < 5; i++) { c = code(6); if (!await env.DB.prepare("SELECT 1 FROM inst WHERE code = ?").bind(c).first()) break; }
  const stmts = [
    env.DB.prepare("INSERT INTO inst (id, name, code, state, lga, tier, settings, created_at) VALUES (?, ?, ?, ?, ?, ?, '{}', ?)").bind(id, name, c, b.state, str(b.lga, 80), b.tier, now()),
    env.DB.prepare("INSERT INTO users (id, inst_id, email, name, role, created_at) VALUES (?, ?, ?, ?, 'head', ?)").bind(rid(8), id, email, str(b.headName, 120), now()) ];
  if (cpo) stmts.push(env.DB.prepare("INSERT INTO users (id, inst_id, email, name, role, created_at) VALUES (?, ?, ?, ?, 'cpo', ?)").bind(rid(8), id, cpo, str(b.cpoName, 120), now()));
  await env.DB.batch(stmts);   // all or nothing: no half-created schools
  await audit(env, { actor: u.email, role: "platform", inst: id }, "inst.create", c);
  await mail(env, email, "Your school is set up on SafeGuard", `${name} is now on SafeGuard. Your Speak Up code is ${c}. Sign in with this email at ${env.SITE_URL || ""} to add staff and your Child Protection Officer.`);
  return { ok: true, id, code: c };
}
// Remove a school that was set up by mistake. Only possible while it has never been used: no case, staff roster,
// visitor, Code of Conduct record or sign-in. Anything with records can never be removed this way. The audit log keeps the removal.
async function platformInstRemove(env, u, id) {
  if (!u.isAdmin) throw new HttpError(403, "Platform admins only");
  const i = await env.DB.prepare("SELECT id, name, code FROM inst WHERE id = ?").bind(id).first();
  if (!i) throw new HttpError(404, "Not found");
  const used = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM cases WHERE inst_id = ?1) + (SELECT COUNT(*) FROM roster WHERE inst_id = ?1) + (SELECT COUNT(*) FROM visitors WHERE inst_id = ?1) + (SELECT COUNT(*) FROM coc WHERE inst_id = ?1) + (SELECT COUNT(*) FROM users WHERE inst_id = ?1 AND last_login IS NOT NULL) n").bind(id).first();
  if (used?.n) throw new HttpError(409, "This school has been used, so it cannot be removed.");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE inst_id = ?)").bind(id),
    env.DB.prepare("DELETE FROM users WHERE inst_id = ?").bind(id),
    env.DB.prepare("DELETE FROM checklist WHERE inst_id = ?").bind(id),
    env.DB.prepare("DELETE FROM directory WHERE inst_id = ?").bind(id),
    env.DB.prepare("DELETE FROM inst WHERE id = ?").bind(id) ]);
  await audit(env, { actor: u.email, role: "platform", inst: id }, "inst.remove", `${i.code} ${i.name}`.slice(0, 200));
  return { ok: true };
}

// ---------------------------------------------------------------- HTTP
function cors(req, env) {
  const o = req.headers.get("origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  const ok = !o || o === new URL(req.url).origin || allowed.includes(o) || (env.DEV_SHOW_CODE === "true" && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o));
  return { ok, headers: { "Access-Control-Allow-Origin": ok && o ? o : allowed[0] || "*", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS", "Access-Control-Allow-Headers": "content-type, authorization", "Access-Control-Max-Age": "86400", Vary: "Origin",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" } };
}
// The app itself is served from this Worker (same address as the API), with strict security headers.
const CSP = "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
function asset(a, path) {
  return new Response(a.b, { headers: { "content-type": a.t, "cache-control": path === "/sw.js" || path === "/" || path.endsWith(".html") ? "no-cache" : "public, max-age=300",
    "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY", "permissions-policy": "geolocation=(), microphone=(), camera=(self)", "strict-transport-security": "max-age=31536000" } });
}
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, "") || "/", M = req.method;
    const c = cors(req, env);
    const ok = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...c.headers, "content-type": "application/json" } });
    if (M === "OPTIONS") return new Response(null, { status: 204, headers: c.headers });
    try {
      if (M === "GET" && typeof ASSETS !== "undefined") { const a = ASSETS[path === "/" ? "/index.html" : path]; if (a) return asset(a, path); }
      if (path === "/health") return ok({ ok: true, vault: !!env.VAULT_KEY, db: !!env.DB, cpd: !!env.CPD, whatsapp: !!(env.WA_TOKEN && env.WA_APP_SECRET), ussd: !!env.USSD_PATH_TOKEN, sms: !!env.AT_API_KEY, relay: !!env.RELAY_SECRET });
      await ensureSchema(env);
      if (path === "/wa") return await waWebhook(req, env, url);
      if (env.USSD_PATH_TOKEN && path === `/ussd/${env.USSD_PATH_TOKEN}` && M === "POST") return await ussd(req, env);
      if (!c.ok) throw new HttpError(403, "Origin not allowed");
      if (path === "/meta") return ok(meta());
      const ip = await pep(env, `ip:${clientIp(req, env)}`);
      let m;
      if ((m = path.match(/^\/speakup\/([A-Z0-9]{4,12})$/i)) && M === "GET") return ok(await speakupInfo(env, m[1]));
      if ((m = path.match(/^\/speakup\/([A-Z0-9]{4,12})$/i)) && M === "POST") return ok(await speakupCreate(env, m[1], await readJson(req), "speakup", ip));
      if (path === "/speakup-thread" && M === "POST") return ok(await speakupThread(env, await readJson(req)));
      if (path === "/speakup-reply" && M === "POST") { await rateLimit(env, `sur:${ip}`, 20, 3600); return ok(await speakupReply(env, await readJson(req))); }
      if (path === "/auth/start" && M === "POST") { await rateLimit(env, `as:${ip}`, 20, 3600); return ok(await authStart(req, env)); }
      if (path === "/auth/verify" && M === "POST") { await rateLimit(env, `av:${ip}`, 30, 3600); return ok(await authVerify(req, env)); }

      const u = await currentUser(req, env);
      if (path === "/auth/switch" && M === "POST") {   // same person, another institution (e.g. a proprietor of several schools)
        const b = await readJson(req); const to = await env.DB.prepare("SELECT * FROM users WHERE id = ? AND email = ? AND active = 1").bind(str(b.userId, 40), u.email).first();
        if (!to) throw new HttpError(404, "Account not found");
        await env.DB.prepare("UPDATE sessions SET user_id = ? WHERE hash = ?").bind(to.id, await sha256((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""))).run();
        await audit(env, ctxOf(to), "auth.switch"); return ok({ ok: true });
      }
      if (path === "/auth/logout" && M === "POST") { await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND hash = ?").bind(u.id, await sha256((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""))).run(); return ok({ ok: true }); }
      if (path === "/me") { const inst = u.inst_id ? await instOf(env, u.inst_id) : null; const r = u.inst_id ? await myRoster(env, u) : null;
        const accounts = (await env.DB.prepare("SELECT u.id, u.role, i.name inst FROM users u LEFT JOIN inst i ON i.id = u.inst_id WHERE u.email = ? AND u.active = 1").bind(u.email).all()).results || [];
        return ok({ accounts: accounts.length > 1 ? accounts : undefined, user: { id: u.id, email: u.email, name: u.name, role: u.role, isAdmin: u.isAdmin, roleLabel: ROLES[u.role] || "Platform admin" }, inst: inst && { id: inst.id, name: inst.name, code: inst.code, state: inst.state, stateName: STATES[inst.state]?.name, tier: inst.tier }, rosterId: r?.id || null, vault: !!env.VAULT_KEY }); }
      if (path === "/platform/institutions") return ok(await platformInst(req, env, u));
      if ((m = path.match(/^\/platform\/institutions\/([a-z0-9]{4,16})$/i)) && M === "DELETE") return ok(await platformInstRemove(env, u, m[1]));
      if (!u.inst_id) throw new HttpError(403, "Platform admins cannot open school records.");
      if (path === "/cases" && M === "POST") { const b = await readJson(req); const inst = await instOf(env, u.inst_id); return ok(await createCase(env, inst, b, { channel: b.offline ? "offline" : "web", reporter: u.id, user: u })); }
      if (path === "/cases" && M === "GET") return ok(await listCases(env, u, url));
      if ((m = path.match(/^\/cases\/([a-f0-9]{24})$/))) { if (M === "GET") return ok(await getCase(env, u, m[1], url.searchParams.get("basis"))); if (M === "PUT") return ok(await updateCase(req, env, u, m[1])); }
      if ((m = path.match(/^\/cases\/([a-f0-9]{24})\/notes$/)) && M === "POST") return ok(await postNote(req, env, u, m[1]));
      if ((m = path.match(/^\/cases\/([a-f0-9]{24})\/referrals$/)) && M === "POST") return ok(await addReferral(req, env, u, m[1]));
      if ((m = path.match(/^\/cases\/([a-f0-9]{24})\/packet$/)) && M === "POST") return ok(await packetLog(req, env, u, m[1]));
      if ((m = path.match(/^\/referrals\/([a-f0-9]{20})$/)) && M === "PUT") return ok(await updateReferral(req, env, u, m[1]));
      if ((m = path.match(/^\/files\/([a-f0-9]{20})$/)) && M === "GET") return ok(await getFile(env, u, m[1]));
      if (path === "/stats") return ok(await stats(env, u));
      if (path === "/dossier") return ok(await dossier(env, u));
      if (path === "/staff" && M === "GET") return ok(await roster(env, u));
      if (path === "/staff" && M === "POST") return ok(await rosterAdd(req, env, u));
      if ((m = path.match(/^\/staff\/([a-f0-9]{16})$/)) && M === "DELETE") return ok(await rosterRemove(env, u, m[1]));
      if ((m = path.match(/^\/staff\/([a-f0-9]{16})\/compliance-status$/)) && M === "GET") { need(u, [...CASE_ROLES, "committee", "auditor"]); const r = await roster(env, u); return ok(r.staff.find(s => s.id === m[1]) || {}); }
      if (path === "/coc" && M === "POST") return ok(await cocSign(req, env, u));
      if (path === "/learning" && M === "POST") return ok(await learnDone(req, env, u));
      if (path === "/visitors" && M === "GET") return ok(await visitorsList(env, u, url));
      if (path === "/visitors" && M === "POST") return ok(await visitorIn(req, env, u));
      if ((m = path.match(/^\/visitors\/([a-f0-9]{16})\/out$/)) && M === "POST") return ok(await visitorOut(env, u, m[1]));
      if (path === "/checklist" && M === "GET") return ok(await checklistGet(env, u));
      if (path === "/checklist" && M === "PUT") return ok(await checklistSet(req, env, u));
      if (path === "/directory" && M === "GET") return ok(await directoryGet(env, u));
      if (path === "/directory" && M === "POST") return ok(await directorySave(req, env, u));
      if (path === "/breaches" && M === "GET") return ok(await breachesGet(env, u));
      if (path === "/breaches" && M === "POST") return ok(await breachSave(req, env, u));
      if (path === "/audit" && M === "GET") return ok(await auditGet(env, u, url));
      if (path === "/audit/verify" && M === "GET") { need(u, ["head", "proprietor", "auditor"]); return ok(await verifyChain(env)); }
      if (path === "/settings") return ok(await instSettings(req, env, u));
      if (path === "/users" && M === "POST") return ok(await userSave(req, env, u));
      throw new HttpError(404, "Not found");
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e.stack || e);
      return ok({ error: status === 500 ? "Something went wrong on the server." : e.message }, status);
    }
  },
  async scheduled(event, env, ctx) {
    await ensureSchema(env);
    ctx.waitUntil((async () => { await slaSweep(env); await detectPatterns(env); await env.DB.prepare("DELETE FROM sessions WHERE expires < ?").bind(Date.now()).run();
      await env.DB.prepare("DELETE FROM visitors WHERE in_at < ?").bind(new Date(Date.now() - 365 * 86400_000).toISOString()).run(); await env.DB.prepare("DELETE FROM wa WHERE updated_at < ?").bind(new Date(Date.now() - 86400_000).toISOString()).run(); })());
  }
};
export { route, createCase, detectPatterns, verifyChain };
