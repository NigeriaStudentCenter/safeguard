// SafeGuard NG app: offline-first, mobile-first. No framework; one router; every screen is a function.
import { T, LANGS, SU_CATS } from "./i18n.js";
import { CODE_OF_CONDUCT, COC_VERSION, COURSES } from "./courses.js";
import * as outbox from "./offline.js";

const CFG = window.SG_CONFIG || {};
const API = () => (CFG.api || "").replace(/\/$/, "");
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// The sign-in token lasts 12 hours (enforced by the server) and is kept so staff can report offline. Sign out on shared phones.
const tok = () => { try { return localStorage.getItem("sg-token") || ""; } catch { return ""; } };
const setTok = t => { try { if (t) localStorage.setItem("sg-token", t); else { localStorage.removeItem("sg-token"); localStorage.removeItem("sg-me"); } } catch {} };
const lang = () => { try { return localStorage.getItem("sg-lang") || "en"; } catch { return "en"; } };
const t = k => (T[lang()] || T.en)[k] || T.en[k] || k;
const fmt = d => d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
const day = d => d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
let ME = null, META = null, BASIS = null;

async function api(method, path, body) {
  const r = await fetch(API() + path, { method, headers: { "content-type": "application/json", ...(tok() ? { authorization: `Bearer ${tok()}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || `Error ${r.status}`); e.status = r.status; if (r.status === 401 && tok()) { setTok(""); ME = null; } throw e; }
  return j;
}
const meta = async () => META || (META = await api("GET", "/meta").catch(() => null));
const toast = (msg, kind = "") => { const d = document.createElement("div"); d.className = `toast ${kind}`; d.textContent = msg; document.body.append(d); setTimeout(() => d.remove(), 4200); };
const busy = (b, on, label) => { if (!b) return; b.disabled = on; if (label) b.textContent = label; };
const fail = (el, e) => { el.innerHTML = `<p class="err">${esc(e.message || e)}</p>`; };
const view = () => $("#view");
const can = (...roles) => ME && roles.includes(ME.user.role);
const CASE_ROLES = ["cpo", "deputy_cpo", "head", "proprietor"];
const TIER_CLS = { 1: "t1", 2: "t2", 3: "t3", 4: "t4" };
const STATUS = { new: "New", triaged: "Triaged", referred: "Referred", monitoring: "Monitoring", closed: "Closed" };

// ---------------------------------------------------------------- shell
function nav() {
  const n = $("#nav"); if (!n) return;
  if (!ME) { n.innerHTML = `<a href="#/speakup">Speak Up</a><a href="#/track">Check a report</a><a href="#/signin" class="btn btn-sm">Staff sign in</a>`; return; }
  const r = ME.user.role, items = [["#/", "Home"], ["#/report", "Report a concern"]];
  if (CASE_ROLES.includes(r)) items.push(["#/cases", "Cases"]);
  if (["security", ...CASE_ROLES, "committee"].includes(r)) items.push(["#/visitors", "Visitors"]);
  if ([...CASE_ROLES, "committee", "auditor"].includes(r)) items.push(["#/staff", "Staff & training"], ["#/safety", "Safety checklist"], ["#/dossier", "Inspection dossier"]);
  if (CASE_ROLES.includes(r)) items.push(["#/directory", "Referral directory"]);
  if (["head", "proprietor", "cpo", "auditor"].includes(r)) items.push(["#/data", "Data protection"]);
  if (["head", "proprietor", "cpo"].includes(r)) items.push(["#/settings", "Settings"]);
  if (ME.user.isAdmin) items.push(["#/platform", "Institutions"]);
  items.push(["#/learn", "Learn"]);
  n.innerHTML = items.map(([h, l]) => `<a href="${h}">${l}</a>`).join("") + `<button class="btn btn-sm ghost" id="signout">Sign out</button>`;
  $("#signout").onclick = async () => { await api("POST", "/auth/logout").catch(() => {}); setTok(""); ME = null; BASIS = null; location.hash = "#/"; route(); };
}
async function loadMe() {
  if (!tok()) { ME = null; return; }
  try { ME = await api("GET", "/me"); try { localStorage.setItem("sg-me", JSON.stringify(ME)); } catch {} }
  catch (e) { ME = e.status === 401 ? null : (() => { try { return JSON.parse(localStorage.getItem("sg-me") || "null"); } catch { return null; } })(); }   // offline: use the cached profile
}
function netPill() {
  const p = $("#net"); if (!p) return;
  const upd = async () => { const n = (await outbox.pending().catch(() => [])).length; p.className = `net ${navigator.onLine ? "on" : "off"}`; p.textContent = navigator.onLine ? (n ? `Online · sending ${n}` : "Online") : `Offline${n ? ` · ${n} waiting` : ""}`; };
  addEventListener("online", async () => { await sync(); upd(); }); addEventListener("offline", upd); upd(); setInterval(upd, 15000);
}
async function sync() {
  if (!navigator.onLine) return 0;
  const n = await outbox.flush((path, body) => api("POST", path, body)).catch(() => 0);
  if (n) toast(`${n} saved report${n > 1 ? "s" : ""} sent.`, "good");
  return n;
}

// ---------------------------------------------------------------- router
async function route() {
  const h = location.hash.replace(/^#\/?/, ""), [a, b, c] = h.split("/");
  window.scrollTo(0, 0); nav();
  const el = view(); el.innerHTML = `<p class="muted">Loading…</p>`;
  try {
    if (a === "speakup") return await speakup(el, b);
    if (a === "track") return await track(el);
    if (a === "setup") return setup(el);
    if (a === "signin") return signin(el);
    if (!ME) return landing(el);
    if (!ME.inst && a !== "platform") return platform(el);
    switch (a || "") {
      case "": return home(el);
      case "report": return report(el);
      case "cases": return cases(el);
      case "case": return caseView(el, b);
      case "staff": return staff(el);
      case "coc": return coc(el, b);
      case "learn": return learn(el, b, c);
      case "visitors": return visitors(el);
      case "safety": return safety(el);
      case "directory": return directory(el);
      case "dossier": return dossier(el);
      case "data": return dataProtection(el);
      case "settings": return settings(el);
      case "platform": return platform(el);
      default: el.innerHTML = `<p>Page not found. <a href="#/">Home</a></p>`;
    }
  } catch (e) { fail(el, e); }
}

// ---------------------------------------------------------------- public screens
function landing(el) {
  el.innerHTML = `
  <section class="hero"><h1>Keeping every learner safe</h1>
    <p>SafeGuard helps Nigerian schools, colleges and universities record, triage and refer safeguarding concerns, in line with the Child's Rights Act and State Child Rights Laws, the VAPP Act, the National Policy on Safety, Security and Violence-Free Schools, and the Nigeria Data Protection Act 2023.</p>
    <div class="row"><a class="btn btn-primary" href="#/speakup">Speak Up: report safely</a><a class="btn" href="#/signin">Staff sign in</a></div>
    <p class="danger-line">Someone in danger now? Call <a href="tel:112">112</a>. Attack on a school: NSCDC <a href="tel:199">199</a>.</p></section>
  <div class="grid3">
    <div class="card"><h3>Works without signal</h3><p>Record a concern on your phone with no connection. It is encrypted on the phone and sent automatically when you are back online.</p></div>
    <div class="card"><h3>Sealed staff allegations</h3><p>Allegations about staff go only to the Head or Proprietor (or the Board if about the Head), never to colleagues.</p></div>
    <div class="card"><h3>The right agency, every time</h3><p>Referral packets for the State Ministry of Women Affairs, NAPTIP, Police JWC, SARCs and NSCDC, with your state's law cited.</p></div>
  </div>`;
}
function signin(el) {
  el.innerHTML = `<div class="card narrow"><h2>Staff sign in</h2><p class="muted small">Use the email your school registered. We send a one-time code; there is no password to remember.</p>
    <form id="f1"><label>Email<input type="email" name="email" required autocomplete="email"></label><button class="btn btn-primary">Send code</button><span id="m1" class="small"></span></form>
    <form id="f2" hidden><label>6-digit code<input name="code" inputmode="numeric" maxlength="6" required autocomplete="one-time-code"></label><button class="btn btn-primary">Sign in</button><span id="m2" class="small"></span></form></div>`;
  let email = "";
  $("#f1").onsubmit = async e => { e.preventDefault(); email = e.target.email.value.trim(); const b = e.target.querySelector("button"); busy(b, true);
    try { const r = await api("POST", "/auth/start", { email }); $("#f2").hidden = false; $("#m1").textContent = "If this email is registered, a code is on its way."; if (r.devCode) $("#f2").code.value = r.devCode; } catch (err) { $("#m1").textContent = err.message; } busy(b, false); };
  $("#f2").onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector("button"); busy(b, true);
    try { const r = await api("POST", "/auth/verify", { email, code: e.target.code.value.trim() }); setTok(r.token); await loadMe(); await sync(); location.hash = "#/"; route(); } catch (err) { $("#m2").textContent = err.message; busy(b, false); } };
}
function langSwitch() { return `<label class="lang">${t("lang")} <select id="langSel">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}" ${k === lang() ? "selected" : ""}>${v}</option>`).join("")}</select></label>`; }
function bindLang(rerender) { const s = $("#langSel"); if (s) s.onchange = () => { try { localStorage.setItem("sg-lang", s.value); } catch {} rerender(); }; }
async function speakup(el, codeIn) {
  const draw = async () => {
    if (!codeIn) {
      el.innerHTML = `<div class="card narrow">${langSwitch()}<h2>${t("su_title")}</h2><p>${t("su_intro")}</p><p class="danger-line">${t("su_danger")}</p>
        <form id="cf"><label>${t("su_code")}<input name="code" required maxlength="12" autocapitalize="characters" style="text-transform:uppercase"></label><button class="btn btn-primary">${t("su_find")}</button><span id="cm" class="small"></span></form>
        <p><a href="#/track">${t("su_check")}</a></p></div>`;
      bindLang(draw);
      $("#cf").onsubmit = e => { e.preventDefault(); location.hash = `#/speakup/${e.target.code.value.trim().toUpperCase()}`; };
      return;
    }
    let info; try { info = await api("GET", `/speakup/${codeIn}`); } catch (e) { el.innerHTML = `<div class="card narrow"><p class="err">${esc(e.message)}</p><a href="#/speakup">←</a></div>`; return; }
    el.innerHTML = `<div class="card narrow">${langSwitch()}<h2>${t("su_title")}: ${esc(info.name)}</h2><p>${t("su_intro")}</p><p class="danger-line">${t("su_danger")}</p>
      <form id="sf">
        <fieldset><legend>${t("su_what_about")}</legend>${SU_CATS.map(c => `<label class="choice"><input type="radio" name="category" value="${c}" required> ${t("c_" + c)}</label>`).join("")}</fieldset>
        <fieldset><legend>${t("su_is_danger")}</legend><label class="choice"><input type="radio" name="danger" value="1"> ${t("yes")}</label><label class="choice"><input type="radio" name="danger" value="0" checked> ${t("no")}</label></fieldset>
        <label>${t("su_what")}<textarea name="what" rows="6" required maxlength="6000" placeholder="${esc(t("su_what_hint"))}"></textarea></label>
        <label>${t("su_age")}<select name="ageBand"><option value="unknown">${t("age_u")}</option><option value="under5">0–4</option><option value="5-11">5–11</option><option value="12-17">12–17</option><option value="18+">18+</option></select></label>
        <label>${t("su_you")}<select name="reporterRole"><option value="student">${t("student")}</option><option value="parent">${t("parent")}</option><option value="staff">${t("staff")}</option><option value="other">${t("other")}</option></select></label>
        <label class="choice"><input type="checkbox" name="contactOk"> ${t("su_name_ok")}</label><label id="nm" hidden>${t("su_name")}<input name="reporterName" maxlength="80"></label>
        <p class="muted small">${t("su_safe_note")}</p>
        <button class="btn btn-primary">${t("su_send")}</button> <span id="sm" class="small"></span></form></div>`;
    bindLang(draw);
    $("#sf").contactOk.onchange = e => { $("#nm").hidden = !e.target.checked; };
    $("#sf").onsubmit = async e => {
      e.preventDefault(); const f = new FormData(e.target), b = e.target.querySelector("button"); busy(b, true);
      const body = { category: f.get("category"), danger: f.get("danger") === "1", what: f.get("what"), ageBand: f.get("ageBand"), reporterRole: f.get("reporterRole"), contactOk: !!f.get("contactOk"), reporterName: f.get("reporterName") || "" };
      try { const r = await api("POST", `/speakup/${codeIn}`, body);
        el.innerHTML = `<div class="card narrow"><h2>✓</h2><p>${t("su_sent")}</p><p>${t("su_keep")}</p><div class="codebox"><div>${t("su_code_l")}<b>${esc(r.track)}</b></div><div>${t("su_pin")}<b>${esc(r.pin)}</b></div></div>${body.danger ? `<p class="danger-line">${t("su_danger")}</p>` : ""}<p><a class="btn" href="#/track">${t("su_check")}</a></p></div>`;
      } catch (err) { $("#sm").textContent = navigator.onLine ? err.message : t("offline_saved"); busy(b, false); }
    };
  };
  await draw();
}
async function track(el) {
  const draw = () => {
    el.innerHTML = `<div class="card narrow">${langSwitch()}<h2>${t("su_check")}</h2><form id="tf"><label>${t("su_code_l")}<input name="track" required maxlength="12" style="text-transform:uppercase"></label><label>${t("su_pin")}<input name="pin" required maxlength="6" inputmode="numeric"></label><button class="btn btn-primary">${t("su_check_btn")}</button> <span id="tm" class="small"></span></form><div id="thread"></div></div>`;
    bindLang(draw);
    $("#tf").onsubmit = async e => {
      e.preventDefault(); const creds = { track: e.target.track.value.trim().toUpperCase(), pin: e.target.pin.value.trim() };
      const show = async () => {
        const r = await api("POST", "/speakup-thread", creds);
        $("#thread").innerHTML = `<p><b>${t("su_status")}:</b> ${esc(r.label)}</p><div class="msgs">${r.messages.map(m => `<div class="msg ${m.from}"><span class="muted small">${fmt(m.at)}</span><p>${esc(m.text)}</p></div>`).join("")}</div>
          <form id="rf"><label>${t("su_reply")}<textarea name="text" rows="3" maxlength="3000" required></textarea></label><button class="btn">${t("su_reply")}</button></form>`;
        $("#rf").onsubmit = async ev => { ev.preventDefault(); await api("POST", "/speakup-reply", { ...creds, text: ev.target.text.value }); await show(); };
      };
      try { await show(); $("#tm").textContent = ""; } catch (err) { $("#tm").textContent = err.message; }
    };
  };
  draw();
}

// ---------------------------------------------------------------- home dashboards
async function home(el) {
  const r = ME.user.role, inst = ME.inst;
  const pend = await outbox.pending().catch(() => []);
  let body = "";
  if (CASE_ROLES.includes(r) || r === "committee" || r === "auditor") {
    const s = await api("GET", "/stats").catch(() => null);
    const tierN = k => s?.byTier?.find(x => x.tier === k)?.n || 0;
    body = s ? `<div class="kpis"><div class="kpi"><b>${s.open}</b><span>Open concerns</span></div><div class="kpi warn"><b>${s.sla.overdue || 0}</b><span>Past response time</span></div>
      <div class="kpi"><b>${s.sla.total ? Math.round(100 * (s.sla.on_time || 0) / s.sla.total) : 0}%</b><span>Actioned on time (12 months)</span></div><div class="kpi"><b>${tierN(3) + tierN(4)}</b><span>Urgent/emergency (12 months)</span></div></div>
      ${s.patterns?.length ? `<div class="card notice"><h3>Patterns detected</h3>${s.patterns.map(p => `<p>${esc(META?.categories[p.category]?.label || p.category)}: ${p.count} in 30 days (${day(p.detected_at)}). Refresher "${esc(COURSES[p.course]?.title || p.course)}" assigned to all staff.</p>`).join("")}</div>` : ""}` : "";
    if (CASE_ROLES.includes(r)) body += `<p class="row"><a class="btn btn-primary" href="#/cases">Open cases</a><a class="btn" href="#/report">Record a concern</a></p>`;
  }
  const mine = r === "staff" || r === "security" || r === "committee" ? await api("GET", "/cases").catch(() => ({ cases: [] })) : null;
  el.innerHTML = `<h1>${esc(inst.name)}</h1><p class="muted">${esc(ME.user.roleLabel)} · ${esc(inst.stateName)} · Speak Up code <b>${esc(inst.code)}</b></p>
    ${ME.accounts ? `<p class="small">Switch to: ${ME.accounts.filter(a => a.id !== ME.user.id).map(a => `<button class="btn btn-sm" data-switch="${a.id}">${esc(a.inst || "Platform")} (${esc(a.role)})</button>`).join(" ")}</p>` : ""}
    ${ME.vault ? "" : `<div class="card notice err">The vault key is not set yet, so concerns cannot be recorded. The platform administrator must add VAULT_KEY (see <a href="#/setup">setup</a>).</div>`}
    ${pend.length ? `<div class="card notice"><b>${pend.length} report(s) saved on this phone</b> will be sent when you are online.${pend.filter(p => p.error).map(p => `<p class="err small">${esc(p.label)}: ${esc(p.error)} <button class="btn btn-sm" data-retry>Try again</button></p>`).join("")}</div>` : ""}
    <div class="card big-cta"><a class="btn btn-primary btn-lg" href="#/report">⚑ Report a safeguarding concern</a><p class="small muted">Works without signal. Danger now? Call <a href="tel:112">112</a>.</p></div>
    ${body}
    ${mine ? `<div class="card"><h3>Concerns you reported</h3>${mine.cases.length ? `<table class="tbl"><tr><th>Ref</th><th>Date</th><th>Status</th></tr>${mine.cases.map(c => `<tr><td>${esc(c.ref)}</td><td>${day(c.created_at)}</td><td>${STATUS[c.status]}</td></tr>`).join("")}</table><p class="small muted">You can see the status only. The Child Protection Officer will contact you if they need more.</p>` : `<p class="muted">None.</p>`}</div>` : ""}
    ${ME.rosterId ? `<div class="card"><h3>Your training</h3><p><a href="#/learn">5-minute courses</a> · <a href="#/coc/${ME.rosterId}">Code of Conduct</a></p></div>` : ""}`;
  $$("[data-retry]").forEach(b => b.onclick = async () => { await sync(); route(); });
  $$("[data-switch]").forEach(b => b.onclick = async () => { await api("POST", "/auth/switch", { userId: b.dataset.switch }); BASIS = null; await loadMe(); route(); });
}

// ---------------------------------------------------------------- report form (offline-capable)
const BODY_SVG = side => `<svg viewBox="0 0 100 220" class="body-svg" data-side="${side}" role="img" aria-label="Body map ${side}">
  <circle cx="50" cy="18" r="13"/><rect x="44" y="30" width="12" height="8"/><path d="M30 40 Q50 34 70 40 L74 110 L26 110 Z"/><path d="M30 42 L14 100 L20 102 L34 60"/><path d="M70 42 L86 100 L80 102 L66 60"/>
  <path d="M28 110 L36 205 L46 205 L50 125 L54 205 L64 205 L72 110 Z"/><text x="50" y="217" text-anchor="middle">${side === "front" ? "Front" : "Back"}</text></svg>`;
async function report(el) {
  const M = await meta(); if (!M) throw new Error("Cannot load the form. Connect once to download it, then it works offline.");
  try { localStorage.setItem("sg-meta", JSON.stringify(M)); } catch {}
  const cats = Object.entries(M.categories);
  const photos = [], marks = [];
  el.innerHTML = `<h1>Report a safeguarding concern</h1>
  <p class="danger-line">If a child is in immediate danger, call <a href="tel:112">112</a> first. Attack on a school: NSCDC <a href="tel:199">199</a>.</p>
  <form id="rf" class="card">
    <label>What is the concern?<select name="category" required><option value="">Choose…</option>${cats.map(([k, c]) => `<option value="${k}">${esc(c.label)}</option>`).join("")}</select></label>
    <div id="guide" class="guide" hidden></div>
    <fieldset><legend>Is a child or student in immediate danger?</legend><label class="choice"><input type="radio" name="danger" value="1"> Yes</label><label class="choice"><input type="radio" name="danger" value="0" checked> No</label></fieldset>
    <div id="dangerBox" class="card err" hidden><b>Call 112 now</b> (and NSCDC 199 for an attack). Make the child safe. Then finish this report: the Child Protection Officer and Head are alerted the moment it is sent.</div>
    <h3>The child or student</h3>
    <div class="grid2"><label>Name<input name="cname" maxlength="120"></label><label>Class / level<input name="cclass" maxlength="60"></label>
      <label>Age band<select name="ageBand"><option value="unknown">Not sure</option><option value="under5">Under 5</option><option value="5-11">5–11</option><option value="12-17">12–17</option><option value="18+">18 or over</option></select></label>
      <label>Sex<select name="csex"><option value="">–</option><option>Female</option><option>Male</option></select></label></div>
    <label>Any disability or special need (optional)<input name="csen" maxlength="200"></label>
    <h3>What happened</h3>
    <label>What you saw, heard or were told<textarea name="what" rows="6" required maxlength="6000"></textarea></label>
    <label>The child's exact words, if they told you something (write them as said, in their language)<textarea name="words" rows="3" maxlength="4000"></textarea></label>
    <div class="grid2"><label>When did it happen?<input type="date" name="when"></label><label>Where?<input name="where" maxlength="200"></label></div>
    <label>Who else was there / witnesses<input name="witnesses" maxlength="600"></label>
    <h3>The person causing concern (if known)</h3>
    <div class="grid2"><label>Name or description<input name="aname" maxlength="120"></label><label>Relationship to the child<input name="arel" maxlength="80" placeholder="e.g. uncle, classmate, teacher"></label></div>
    <label class="choice"><input type="checkbox" name="isStaff"> This person works at or for the school (teacher, lecturer, guard, driver, vendor…)</label>
    <label class="choice" id="headBox" hidden><input type="checkbox" name="isHead"> The concern is about the Head / Principal / Vice-Chancellor</label>
    <div id="siloNote" class="card notice small" hidden>🔒 This report will be <b>sealed</b>. Only the Head and Proprietor (or only the Proprietor/Board if it is about the Head) can read it. Do not discuss it with colleagues or the staff member.</div>
    <h3>Injuries (optional)</h3><p class="small muted">Tap the body map where you saw marks. Do not undress or examine a child; record only what you saw.</p>
    <div class="bodymap">${BODY_SVG("front")}${BODY_SVG("back")}</div><ul id="marks" class="small"></ul>
    <label>Photos of the scene or injuries already visible (optional; never photograph intimate areas)<input type="file" accept="image/*" capture="environment" id="ph" multiple></label><div id="thumbs" class="thumbs"></div>
    <label>What have you done so far?<textarea name="actions" rows="2" maxlength="2000"></textarea></label>
    <button class="btn btn-primary btn-lg">Submit report</button> <span id="rm" class="small"></span>
  </form>`;
  const f = $("#rf");
  f.category.onchange = () => { const c = M.categories[f.category.value]; const g = c && M.guidance[c.guidance]; $("#guide").hidden = !g; if (g) $("#guide").innerHTML = `<b>Before you write:</b><ul>${g.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`; if (c?.silo) { f.isStaff.checked = true; siloUpd(); } };
  $$("input[name=danger]", f).forEach(r => r.onchange = () => { $("#dangerBox").hidden = f.danger.value !== "1"; });
  const siloUpd = () => { $("#headBox").hidden = !f.isStaff.checked; $("#siloNote").hidden = !f.isStaff.checked; };
  f.isStaff.onchange = siloUpd;
  $$(".body-svg", f).forEach(svg => svg.onclick = e => {
    const r = svg.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * 100), y = Math.round((e.clientY - r.top) / r.height * 220);
    const note = prompt("What did you see here? (e.g. bruise 3 cm, burn, cut)"); if (note === null) return;
    marks.push({ side: svg.dataset.side, x, y, note }); const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("cx", x); dot.setAttribute("cy", y); dot.setAttribute("r", 3.5); dot.setAttribute("class", "mark"); svg.append(dot);
    $("#marks").innerHTML = marks.map((m, i) => `<li>${i + 1}. ${m.side}: ${esc(m.note)}</li>`).join("");
  });
  $("#ph").onchange = async e => { for (const file of [...e.target.files].slice(0, 6 - photos.length)) { const d = await shrink(file); photos.push({ mime: "image/jpeg", data: d }); $("#thumbs").insertAdjacentHTML("beforeend", `<img src="${d}" alt="">`); } e.target.value = ""; };
  f.onsubmit = async e => {
    e.preventDefault(); const b = f.querySelector("button[class*=btn-primary]"); busy(b, true, "Sending…");
    const body = { clientId: crypto.randomUUID(), category: f.category.value, danger: f.danger.value === "1", ageBand: f.ageBand.value,
      child: { name: f.cname.value, class: f.cclass.value, sex: f.csex.value, sen: f.csen.value }, what: f.what.value, words: f.words.value, when: f.when.value, where: f.where.value, witnesses: f.witnesses.value,
      alleged: { name: f.aname.value, relation: f.arel.value, isStaff: f.isStaff.checked, isHead: f.isHead.checked }, actions: f.actions.value, bodymap: marks, photos, reporter: { name: ME.user.name, role: ME.user.role } };
    const done = (msg, ref) => { el.innerHTML = `<div class="card narrow"><h2>✓ ${esc(msg)}</h2>${ref ? `<p>Reference <b>${esc(ref)}</b></p>` : ""}<p>Thank you. Do not discuss this with others. The Child Protection Officer${body.alleged.isStaff ? " / Head" : ""} will act on it.</p><p><a class="btn" href="#/">Home</a> <a class="btn" href="#/report">Report another</a></p></div>`; };
    if (!navigator.onLine) { await outbox.queue({ path: "/cases", body: { ...body, offline: true }, label: META.categories[body.category]?.label }); return done("Saved on this phone; it will be sent automatically when you are online"); }
    try { const r = await api("POST", "/cases", body); done("Report sent", r.ref); }
    catch (err) { if (err.status && err.status < 500) { $("#rm").textContent = err.message; busy(b, false, "Submit report"); } else { await outbox.queue({ path: "/cases", body: { ...body, offline: true }, label: META.categories[body.category]?.label }); done("Saved on this phone; it will be sent when the connection is better"); } }
  };
}
function shrink(file, max = 1280) {
  return new Promise(res => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = img.width * s; c.height = img.height * s; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); res(c.toDataURL("image/jpeg", 0.7)); }; img.src = URL.createObjectURL(file); });
}

// ---------------------------------------------------------------- cases
async function cases(el) {
  const M = await meta(); const st = new URLSearchParams(location.hash.split("?")[1] || "").get("status") || "";
  const r = await api("GET", `/cases${st ? `?status=${st}` : ""}`);
  el.innerHTML = `<h1>Cases</h1><p class="row small">${[["", "Open"], ["new", "New"], ["triaged", "Triaged"], ["referred", "Referred"], ["monitoring", "Monitoring"], ["closed", "Closed"]].map(([k, l]) => `<a class="pill ${k === st ? "on" : ""}" href="#/cases${k ? `?status=${k}` : ""}">${l}</a>`).join("")}</p>
  ${r.cases.length ? `<table class="tbl cases"><tr><th>Ref</th><th>Concern</th><th>Level</th><th>Status</th><th>Opened</th><th>Response due</th></tr>${r.cases.map(c => `<tr data-id="${c.id}" class="${c.overdue ? "overdue" : ""}">
    <td><a href="#/case/${c.id}">${esc(c.ref)}</a>${c.silo ? ' <span class="badge seal">🔒 sealed</span>' : ""}${c.danger ? ' <span class="badge t4">danger</span>' : ""}</td><td>${esc(M.categories[c.category]?.label || c.category)}<br><span class="muted small">${esc(c.channel)} · ${esc(c.age_band)}</span></td>
    <td><span class="badge ${TIER_CLS[c.tier]}">${c.tier} · ${esc(M.tiers[c.tier].label)}</span></td><td>${STATUS[c.status]}</td><td>${fmt(c.created_at)}</td><td>${c.first_action_at ? "✓ actioned" : `${c.overdue ? "⚠ " : ""}${fmt(c.sla_due)}`}</td></tr>`).join("")}</table>` : `<p class="muted">No cases here.</p>`}`;
}
async function askBasis() {
  const M = await meta();
  if (BASIS) return BASIS;
  return new Promise(res => {
    const d = document.createElement("dialog"); d.innerHTML = `<form method="dialog"><h3>Why are you opening this record?</h3><p class="small muted">Required by the Nigeria Data Protection Act 2023. Your choice is written to the audit log.</p>
      ${Object.entries(M.bases).map(([k, v], i) => `<label class="choice"><input type="radio" name="b" value="${k}" ${i === 1 ? "checked" : ""}> ${esc(v)}</label>`).join("")}
      <label class="choice small"><input type="checkbox" name="keep" checked> Use this for the rest of this session</label><menu><button value="cancel" class="btn">Cancel</button><button value="ok" class="btn btn-primary">Open</button></menu></form>`;
    document.body.append(d); d.showModal();
    d.onclose = () => { const f = d.querySelector("form"); const v = d.returnValue === "ok" ? f.b.value : null; if (v && f.keep.checked) BASIS = v; d.remove(); res(v); };
  });
}
async function caseView(el, id) {
  const M = await meta(); const basis = await askBasis(); if (!basis) { location.hash = "#/cases"; return; }
  const { case: c } = await api("GET", `/cases/${id}?basis=${basis}`);
  const b = c.body || {}, R = c.routing;
  el.innerHTML = `<p><a href="#/cases">← Cases</a></p>
  <h1>${esc(c.ref)} ${c.silo ? '<span class="badge seal">🔒 sealed: allegation involving staff</span>' : ""}</h1>
  <p class="muted">${esc(M.categories[c.category]?.label)} · via ${esc(c.channel)} · opened ${fmt(c.created_at)} · ${esc(c.inst.name)}</p>
  ${c.danger ? `<div class="card err"><b>Reported as immediate danger.</b> Confirm 112/police/NSCDC were called and the child is safe.</div>` : ""}
  <div class="cols"><div>
    <div class="card"><h3>Triage</h3><form id="tri" class="grid2">
      <label>Category<select name="category">${Object.entries(M.categories).map(([k, x]) => `<option value="${k}" ${k === c.category ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select></label>
      <label>Level<select name="tier">${Object.entries(M.tiers).map(([k, x]) => `<option value="${k}" ${+k === c.tier ? "selected" : ""}>${k}: ${esc(x.label)}</option>`).join("")}</select></label>
      <label>Status<select name="status">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${k === c.status ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>Age band<select name="ageBand">${["under5", "5-11", "12-17", "18+", "unknown"].map(a => `<option ${a === c.age_band ? "selected" : ""}>${a}</option>`).join("")}</select></label>
      <label class="span2">Reason for decision (recorded)<input name="reason" maxlength="2000" required></label>
      <label class="span2" id="oc" hidden>Outcome (required to close)<textarea name="outcome" rows="2"></textarea></label>
      <button class="btn btn-primary">Save decision</button><span id="tm" class="small"></span></form>
      <p class="small muted">${esc(M.tiers[c.tier].desc)}</p></div>
    <div class="card"><h3>What was reported</h3>
      <dl class="dl"><dt>Child</dt><dd>${esc(b.child?.name || "–")} ${b.child?.class ? `· ${esc(b.child.class)}` : ""} ${b.child?.sex ? `· ${esc(b.child.sex)}` : ""} ${b.child?.sen ? `· ${esc(b.child.sen)}` : ""}</dd>
      <dt>What happened</dt><dd class="pre">${esc(b.what)}</dd>${b.words ? `<dt>Exact words</dt><dd class="pre quote">“${esc(b.words)}”</dd>` : ""}
      <dt>When / where</dt><dd>${esc(b.when || "–")} · ${esc(b.where || "–")}</dd>${b.witnesses ? `<dt>Witnesses</dt><dd>${esc(b.witnesses)}</dd>` : ""}
      ${b.alleged?.name || b.alleged?.relation ? `<dt>Person causing concern</dt><dd>${esc(b.alleged.name)} ${b.alleged.relation ? `(${esc(b.alleged.relation)})` : ""} ${b.alleged.isStaff ? "· staff" : ""}</dd>` : ""}
      ${b.actions ? `<dt>Action already taken</dt><dd>${esc(b.actions)}</dd>` : ""}
      <dt>Reported by</dt><dd>${c.reporter ? `${esc(c.reporter.name || c.reporter.email)} (${esc(c.reporter.role)})` : c.channel === "speakup" || c.channel === "ussd" || c.channel === "whatsapp" ? `Anonymous (${esc(c.channel)})${b.reporter?.name ? ` · gave name: ${esc(b.reporter.name)}` : ""} · ${esc(b.reporter?.role || "")}` : "–"}</dd></dl>
      ${b.bodymap?.length ? `<div class="bodymap small">${["front", "back"].map(s => BODY_SVG(s).replace("</svg>", b.bodymap.filter(m => m.side === s).map(m => `<circle class="mark" cx="${m.x}" cy="${m.y}" r="3.5"/>`).join("") + "</svg>")).join("")}</div><ul class="small">${b.bodymap.map((m, i) => `<li>${i + 1}. ${esc(m.side)}: ${esc(m.note)}</li>`).join("")}</ul>` : ""}
      ${c.files.length ? `<p>${c.files.map(f => `<button class="btn btn-sm" data-file="${f.id}">View photo</button>`).join(" ")}</p><div id="photo"></div>` : ""}</div>
    <div class="card"><h3>Chronology</h3><div class="timeline">${c.notes.map(n => `<div class="tl ${n.kind}"><span class="muted small">${fmt(n.at)} · ${esc(n.author)} · ${esc({ msg_in: "message from reporter", msg_out: "message to reporter", reporter_info: "added by reporter", parent_contact: "parent/guardian contact" }[n.kind] || n.kind)}</span><p class="pre">${esc(n.text)}</p>${n.changes ? `<p class="small muted">${esc(JSON.stringify(n.changes))}</p>` : ""}</div>`).join("") || '<p class="muted">Nothing yet.</p>'}</div>
      <form id="nf"><label>Add to the record<textarea name="text" rows="3" required></textarea></label><div class="row"><select name="kind"><option value="note">Note</option><option value="action">Action taken</option><option value="parent_contact">Parent/guardian contact</option><option value="meeting">Meeting / case conference</option>${["speakup", "ussd", "whatsapp"].includes(c.channel) && !c.reporter ? '<option value="msg_out">Message to the anonymous reporter</option>' : ""}</select><button class="btn">Add</button></div></form></div>
  </div><div>
    <div class="card route"><h3>Where to refer (${esc(R.state)})</h3>
      ${R.steps.map(s => `<p class="step">${esc(s)}</p>`).join("")}
      <h4>Law that applies</h4><ul class="small">${R.laws.map(l => `<li>${esc(l)}</li>`).join("")}</ul>
      ${R.agencies.map(a => `<div class="agency"><b>${esc(a.name)}</b><p class="small muted">${esc(a.role)}</p>${a.contacts.length ? a.contacts.map(x => `<p class="small">${x.verified ? "✅" : "⚠️ unverified"} ${esc(x.name)} ${x.phone ? `· <a href="tel:${esc(x.phone.split("·")[0].replace(/[^\d+]/g, ""))}">${esc(x.phone)}</a>` : ""} ${x.email ? `· ${esc(x.email)}` : ""}</p>`).join("") : `<p class="small err">No local contact yet. <a href="#/directory">Add one</a>.</p>`}
        <button class="btn btn-sm" data-ref="${a.type}">Record referral</button> <button class="btn btn-sm" data-packet="${a.type}">Referral packet</button></div>`).join("")}
      <p class="small">Always: emergency <a href="tel:112">112</a> · NAPTIP 627 · NSCDC 199</p></div>
    <div class="card"><h3>Referrals made</h3>${c.referrals.length ? c.referrals.map(r => `<div class="ref"><b>${esc(M.agencies[r.agency]?.name || r.agency)}</b><p class="small">${fmt(r.sent_at)} by ${esc(r.method)}${r.spokeTo ? ` · spoke to ${esc(r.spokeTo)}` : ""}${r.reference ? ` · ref ${esc(r.reference)}` : ""}</p>${r.advice ? `<p class="small pre">${esc(r.advice)}</p>` : ""}
      <label class="small">Outcome <select data-rout="${r.id}">${["awaiting", "accepted", "advice_only", "declined", "closed"].map(o => `<option ${o === r.outcome ? "selected" : ""}>${o}</option>`).join("")}</select></label></div>`).join("") : '<p class="muted small">None yet.</p>'}</div>
  </div></div>`;
  const tri = $("#tri");
  tri.status.onchange = () => { $("#oc").hidden = tri.status.value !== "closed"; };
  tri.onsubmit = async e => { e.preventDefault(); try { await api("PUT", `/cases/${id}`, { category: tri.category.value, tier: +tri.tier.value, status: tri.status.value, ageBand: tri.ageBand.value, reason: tri.reason.value, outcome: tri.outcome.value, basis }); toast("Saved", "good"); caseView(el, id); } catch (err) { $("#tm").textContent = err.message; } };
  $("#nf").onsubmit = async e => { e.preventDefault(); await api("POST", `/cases/${id}/notes`, { kind: e.target.kind.value, text: e.target.text.value }); caseView(el, id); };
  $$("[data-file]").forEach(btn => btn.onclick = async () => { const f = await api("GET", `/files/${btn.dataset.file}`); $("#photo").innerHTML = `<img src="${esc(f.data)}" class="evidence" alt="evidence">`; });
  $$("[data-rout]").forEach(s => s.onchange = async () => { await api("PUT", `/referrals/${s.dataset.rout}`, { outcome: s.value }); toast("Updated", "good"); });
  $$("[data-ref]").forEach(btn => btn.onclick = () => referralForm(c, btn.dataset.ref, () => caseView(el, id)));
  $$("[data-packet]").forEach(btn => btn.onclick = () => packet(c, btn.dataset.packet, basis));
}
function referralForm(c, agency, done) {
  const d = document.createElement("dialog");
  d.innerHTML = `<form><h3>Record referral: ${esc(META.agencies[agency].name)}</h3>
    <label>How<select name="method"><option value="phone">Phone</option><option value="in_person">In person</option><option value="email">Email</option><option value="letter">Letter / packet delivered</option><option value="whatsapp">Official WhatsApp line</option></select></label>
    <label>Date and time<input type="datetime-local" name="sentAt" required value="${new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)}"></label>
    <label>Contact used (number/office)<input name="contact"></label><label>Name of person you spoke to<input name="spokeTo"></label><label>Their reference number<input name="reference"></label>
    <label>Advice or agreed action<textarea name="advice" rows="3"></textarea></label><menu><button type="button" class="btn" value="x">Cancel</button><button class="btn btn-primary">Save</button></menu></form>`;
  document.body.append(d); d.showModal();
  d.querySelector("[value=x]").onclick = () => { d.close(); d.remove(); };
  d.querySelector("form").onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); await api("POST", `/cases/${c.id}/referrals`, { agency, ...Object.fromEntries(f), sentAt: new Date(f.get("sentAt")).toISOString() }); d.close(); d.remove(); toast("Referral recorded", "good"); done(); };
}
async function packet(c, agency, basis) {
  await api("POST", `/cases/${c.id}/packet`, { agency, basis });
  const M = await meta(), b = c.body || {}, A = M.agencies[agency], R = c.routing;
  const w = open("", "_blank");
  if (!w) return toast("Allow pop-ups to open the referral packet.", "err");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Referral ${esc(c.ref)}</title><style>body{font:12pt/1.45 Georgia,serif;max-width:720px;margin:2rem auto;padding:0 1rem;color:#111}h1{font-size:16pt}h2{font-size:12.5pt;border-bottom:1px solid #999;margin-top:1.3em}.mark{border:2px solid #b00;color:#b00;padding:.3em .6em;font:bold 10pt sans-serif;display:inline-block}table{border-collapse:collapse;width:100%}td{border:1px solid #bbb;padding:.35em .5em;vertical-align:top}td:first-child{width:32%;background:#f4f4f4}.pre{white-space:pre-wrap}@media print{.np{display:none}}</style></head><body>
    <p class="mark">CONFIDENTIAL · SAFEGUARDING REFERRAL · DO NOT FORWARD OR COPY</p>
    <h1>Safeguarding referral to: ${esc(A.name)}</h1>
    <p>From <b>${esc(c.inst.name)}</b>, ${esc(R.state)}${c.inst.address ? `, ${esc(c.inst.address)}` : ""}${c.inst.phone ? ` · ${esc(c.inst.phone)}` : ""}<br>Referral by: ${esc(ME.user.name || ME.user.email)} (${esc(ME.user.roleLabel)}) · Date: ${day(new Date())} · School reference: ${esc(c.ref)}</p>
    <h2>1. Child / young person</h2><table><tr><td>Name</td><td>${esc(b.child?.name || "Not given")}</td></tr><tr><td>Class / level</td><td>${esc(b.child?.class || "")}</td></tr><tr><td>Age band · sex</td><td>${esc(c.age_band)} · ${esc(b.child?.sex || "")}</td></tr><tr><td>Disability / needs</td><td>${esc(b.child?.sen || "None recorded")}</td></tr></table>
    <h2>2. Concern</h2><table><tr><td>Type</td><td>${esc(M.categories[c.category].label)}</td></tr><tr><td>Level</td><td>${c.tier}: ${esc(M.tiers[c.tier].label)}</td></tr><tr><td>When / where</td><td>${esc(b.when || "")} · ${esc(b.where || "")}</td></tr><tr><td>What happened</td><td class="pre">${esc(b.what)}</td></tr>${b.words ? `<tr><td>Child's exact words</td><td class="pre">“${esc(b.words)}”</td></tr>` : ""}${b.bodymap?.length ? `<tr><td>Injuries seen</td><td>${b.bodymap.map(m => `${esc(m.side)}: ${esc(m.note)}`).join("<br>")}</td></tr>` : ""}</table>
    <h2>3. Person causing concern</h2><table><tr><td>Name / description</td><td>${esc(b.alleged?.name || "Unknown")}</td></tr><tr><td>Relationship</td><td>${esc(b.alleged?.relation || "")}${b.alleged?.isStaff ? " (member of staff)" : ""}</td></tr></table>
    <h2>4. Action taken by the school</h2><p class="pre">${esc(b.actions || "")}</p>${c.notes.filter(n => ["action", "parent_contact", "meeting"].includes(n.kind)).map(n => `<p>${day(n.at)}: ${esc(n.text)}</p>`).join("")}
    <h2>5. Legal basis</h2><ul>${R.laws.map(l => `<li>${esc(l)}</li>`).join("")}</ul><p>Personal data is shared under the Nigeria Data Protection Act 2023 on the basis of: ${esc(M.bases[basis] || M.bases.legal)}. Share it only with people directly involved in protecting this child.</p>
    <h2>6. Request</h2><p>Please acknowledge receipt, give a reference number, and advise the school of the next steps. School safeguarding contact: ${esc(ME.user.name || "")} · ${esc(ME.user.email)}</p>
    <p style="margin-top:2.5em">Signed: ____________________ &nbsp; Name: ${esc(ME.user.name || "")} &nbsp; Date: ${day(new Date())}</p>
    <p class="np"><button id="pp">Print / save as PDF</button></p></body></html>`);
  w.document.close();
  w.document.getElementById("pp").addEventListener("click", () => w.print());
}

// ---------------------------------------------------------------- staff, CoC, learning
async function staff(el) {
  const r = await api("GET", "/staff");
  const n = r.staff.length || 1, coc = r.staff.filter(s => s.coc).length, ready = r.staff.filter(s => s.ready).length;
  const manage = can("cpo", "deputy_cpo", "head", "proprietor");
  el.innerHTML = `<h1>Staff &amp; training</h1>
  <div class="kpis"><div class="kpi"><b>${r.staff.length}</b><span>Personnel</span></div><div class="kpi"><b>${Math.round(100 * coc / n)}%</b><span>Signed Code of Conduct</span></div><div class="kpi"><b>${Math.round(100 * ready / n)}%</b><span>Fully compliant</span></div><div class="kpi"><b>${r.staff.filter(s => s.cpd?.certificates?.length).length}</b><span>CPD certified (teachercpd.bsoedu.org)</span></div></div>
  <p class="small muted">Required for everyone: Code of Conduct + ${r.required.map(c => esc(COURSES[c]?.title || c)).join(", ")}. Staff without a phone or email can sign and learn on your device (kiosk).</p>
  ${manage ? `<details class="card"><summary><b>Add personnel</b> (teachers, guards, drivers, cooks, matrons, vendors, volunteers)</summary><form id="af"><p class="small muted">One per line: Name, job, email (optional)</p><textarea name="list" rows="5" placeholder="Musa Ibrahim, security&#10;Grace Okon, teacher, grace@school.ng"></textarea><button class="btn">Add</button></form></details>` : ""}
  <table class="tbl"><tr><th>Name</th><th>Job</th><th>Code of Conduct</th><th>Required courses</th><th>Assigned refreshers</th><th>CPD</th>${manage ? "<th></th>" : ""}</tr>
  ${r.staff.map(s => `<tr class="${s.ready ? "" : "todo"}"><td>${esc(s.name)}</td><td>${esc(s.job)}</td><td>${s.coc ? `✓ ${day(s.coc)}` : manage ? `<a class="btn btn-sm" href="#/coc/${s.id}">Sign now</a>` : "–"}</td>
    <td>${s.missing.length ? s.missing.map(c => manage ? `<a class="pill" href="#/learn/${c}/${s.id}">${esc(COURSES[c]?.title || c)}</a>` : esc(COURSES[c]?.title || c)).join(" ") : "✓ all done"}</td>
    <td class="small">${s.assigned.filter(a => !s.missing.includes(a.course)).map(a => manage ? `<a class="pill warn" href="#/learn/${a.course}/${s.id}">${esc(COURSES[a.course]?.title || a.course)}</a>` : esc(a.course)).join(" ")}</td>
    <td class="small">${s.cpd?.certificates?.length ? s.cpd.certificates.map(x => esc(x.title || x.programmeId)).join(", ") : "–"}</td>${manage ? `<td><button class="btn btn-sm ghost" data-del="${s.id}">Remove</button></td>` : ""}</tr>`).join("")}</table>`;
  const af = $("#af"); if (af) af.onsubmit = async e => { e.preventDefault(); const staffL = e.target.list.value.split("\n").map(l => l.split(",").map(x => x.trim())).filter(x => x[0]).map(([name, job, email]) => ({ name, job, email })); await api("POST", "/staff", { staff: staffL }); staff(el); };
  $$("[data-del]").forEach(b => b.onclick = async () => { if (confirm("Remove this person from the roster? Their past signatures stay in the record.")) { await api("DELETE", `/staff/${b.dataset.del}`); staff(el); } });
}
function coc(el, rosterId) {
  const C = CODE_OF_CONDUCT;
  el.innerHTML = `<div class="card narrow"><h1>${esc(C.title)}</h1><p>${esc(C.intro)}</p>${C.sections.map(([h, items]) => `<h3>${esc(h)}</h3><ul>${items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`).join("")}
    <form id="sf"><label class="choice"><input type="checkbox" name="agree" required> I have read (or had read to me) and understood this Code, and I agree to follow it.</label><label>Full name (signature)<input name="signedName" required></label><button class="btn btn-primary">Sign</button> <span id="sm" class="small"></span></form>
    <p class="small muted">Version ${COC_VERSION}. Signing on someone else's device is recorded with the name of the staff member who witnessed it.</p></div>`;
  $("#sf").onsubmit = async e => { e.preventDefault(); try { await api("POST", "/coc", { rosterId, signedName: e.target.signedName.value, agree: e.target.agree.checked, version: COC_VERSION }); toast("Signed", "good"); location.hash = can("staff", "security") ? "#/" : "#/staff"; } catch (err) { $("#sm").textContent = err.message; } };
}
function learn(el, course, rosterId) {
  rosterId = rosterId || ME.rosterId;
  if (!course) { el.innerHTML = `<h1>5-minute courses</h1><p class="muted">Short refreshers for all school personnel. Full CPD courses with TRCN credits are on <a href="https://teachercpd.bsoedu.org" target="_blank" rel="noopener">teachercpd.bsoedu.org</a>.</p><div class="grid3">${Object.entries(COURSES).map(([k, c]) => `<a class="card link" href="#/learn/${k}"><h3>${esc(c.title)}</h3><p class="muted small">${c.mins} min · ${c.cards.length} cards · 3 questions</p></a>`).join("")}</div>`; return; }
  const C = COURSES[course]; if (!C) throw new Error("Course not found");
  let i = 0;
  const card = () => {
    if (i < C.cards.length) { el.innerHTML = `<div class="card narrow"><p class="muted small">${esc(C.title)} · ${i + 1}/${C.cards.length}</p><p class="lesson">${esc(C.cards[i])}</p><button class="btn btn-primary" id="nx">Next</button></div>`; $("#nx").onclick = () => { i++; card(); }; return; }
    el.innerHTML = `<div class="card narrow"><h2>Check</h2><form id="qf">${C.quiz.map((q, n) => `<fieldset><legend>${n + 1}. ${esc(q.prompt)}</legend>${q.options.map((o, k) => `<label class="choice"><input type="radio" name="q${n}" value="${k}" required> ${esc(o)}</label>`).join("")}</fieldset>`).join("")}<button class="btn btn-primary">Finish</button></form><div id="res"></div></div>`;
    $("#qf").onsubmit = async e => {
      e.preventDefault(); const score = C.quiz.filter((q, n) => +e.target[`q${n}`].value === q.answer).length;
      const fb = C.quiz.map((q, n) => `<p class="small">${+e.target[`q${n}`].value === q.answer ? "✓" : "✗"} ${esc(q.prompt)} <b>${esc(q.options[q.answer])}</b></p>`).join("");
      let saved = ""; if (rosterId && score >= 2) { try { await api("POST", "/learning", { rosterId, course, score }); saved = " Recorded."; } catch (err) { saved = ` (${esc(err.message)})`; } }
      $("#res").innerHTML = `<h3>${score}/3 ${score >= 2 ? "· passed" : "· please try again"}</h3>${fb}<p>${saved}</p><p><a class="btn" href="#/learn/${course}${rosterId && rosterId !== ME.rosterId ? `/${rosterId}` : ""}">Again</a> <a class="btn" href="${can("staff", "security") ? "#/learn" : "#/staff"}">Done</a></p>`;
    };
  };
  card();
}

// ---------------------------------------------------------------- visitors, safety checklist, directory
async function visitors(el) {
  const today = new Date().toISOString().slice(0, 10);
  const r = await api("GET", `/visitors?day=${today}`);
  const logger = can("security", "cpo", "deputy_cpo", "head", "proprietor");
  el.innerHTML = `<h1>Visitor &amp; gate log</h1><p class="muted small">Required by the National Policy on Safety, Security and Violence-Free Schools. Visitors are badged and escorted; children are released only to authorised adults. Records are kept for 12 months.</p>
  ${logger ? `<form id="vf" class="card grid2"><label>Visitor name<input name="name" required></label><label>Phone<input name="phone" inputmode="tel"></label><label>Organisation<input name="org"></label><label>Purpose<input name="purpose"></label><label>Visiting / host<input name="host"></label><label>Badge no.<input name="badge"></label><label class="choice"><input type="checkbox" name="idChecked"> ID checked</label><button class="btn btn-primary">Sign in visitor</button></form>` : ""}
  <table class="tbl"><tr><th>In</th><th>Name</th><th>Purpose / host</th><th>Badge</th><th>ID</th><th>Out</th></tr>${r.visitors.map(v => `<tr><td>${new Date(v.in_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</td><td>${esc(v.name)}${v.org ? `<br><span class="small muted">${esc(v.org)}</span>` : ""}</td><td>${esc(v.purpose)}${v.host ? ` · ${esc(v.host)}` : ""}</td><td>${esc(v.badge || "")}</td><td>${v.id_checked ? "✓" : "⚠"}</td><td>${v.out_at ? new Date(v.out_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : logger ? `<button class="btn btn-sm" data-out="${v.id}">Sign out</button>` : "on site"}</td></tr>`).join("") || '<tr><td colspan="6" class="muted">No visitors today.</td></tr>'}</table>`;
  const vf = $("#vf"); if (vf) vf.onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await api("POST", "/visitors", { ...f, idChecked: !!f.idChecked }); visitors(el); };
  $$("[data-out]").forEach(b => b.onclick = async () => { await api("POST", `/visitors/${b.dataset.out}/out`); visitors(el); });
}
async function safety(el) {
  const r = await api("GET", "/checklist"); const edit = can("cpo", "deputy_cpo", "head", "proprietor", "committee");
  const done = r.items.filter(i => i.status === "done").length;
  el.innerHTML = `<h1>School safety checklist</h1><p class="muted">${done} of ${r.items.length} in place. Aligned with the National Policy on Safety, Security and Violence-Free Schools. Shown in the inspection dossier.</p>
  <table class="tbl">${r.items.map(i => `<tr><td>${esc(i.label)}${i.updated_at ? `<br><span class="small muted">${esc(i.updated_by)} · ${day(i.updated_at)}</span>` : ""}</td><td>${edit ? `<select data-item="${i.key}">${[["not_started", "Not started"], ["in_progress", "In progress"], ["done", "Done"]].map(([k, l]) => `<option value="${k}" ${k === i.status ? "selected" : ""}>${l}</option>`).join("")}</select>` : i.status}</td>
    <td>${edit ? `<input data-ev="${i.key}" value="${esc(i.evidence || "")}" placeholder="Evidence (e.g. minutes dated…)">` : esc(i.evidence || "")}</td></tr>`).join("")}</table>`;
  $$("[data-item]").forEach(s => { const save = () => api("PUT", "/checklist", { item: s.dataset.item, status: s.value, evidence: $(`[data-ev="${s.dataset.item}"]`).value }).then(() => toast("Saved", "good")); s.onchange = save; $(`[data-ev="${s.dataset.item}"]`).onchange = save; });
}
async function directory(el) {
  const r = await api("GET", "/directory"); const M = await meta();
  const groups = Object.keys(r.agencies).map(k => [k, r.entries.filter(e => e.agency === k)]);
  el.innerHTML = `<h1>Referral directory: ${esc(r.state)}</h1>
  <div class="card notice small">Contacts marked ⚠️ come from public sources and have <b>not been checked</b>. Phone each one, then click <b>Verify</b> (you can correct the details). Check every contact at least once a term, before you need it in an emergency.</div>
  ${groups.map(([k, list]) => `<div class="card"><h3>${esc(r.agencies[k].name)}</h3><p class="small muted">${esc(r.agencies[k].role)}</p>
    ${list.map(e => `<div class="dir"><p>${e.verified ? `✅ <span class="small muted">verified by ${esc(e.verified_by)} ${day(e.verified_at)}</span>` : "⚠️ <span class=\"small muted\">unverified</span>"} <b>${esc(e.name)}</b>${e.phone ? ` · ${esc(e.phone)}` : ""}${e.email ? ` · ${esc(e.email)}` : ""}${e.web ? ` · <a href="${esc(e.web)}" target="_blank" rel="noopener">website</a>` : ""}${e.source && e.source.startsWith("http") ? ` · <a class="small" href="${esc(e.source)}" target="_blank" rel="noopener">source</a>` : ""}</p>
      <button class="btn btn-sm" data-edit='${esc(JSON.stringify({ id: e.id, agency: e.agency, name: e.name, phone: e.phone || "", email: e.email || "", address: e.address || "", web: e.web || "" }))}'>${e.verified ? "Edit" : "Verify / correct"}</button></div>`).join("") || '<p class="small err">No contact yet.</p>'}
    <button class="btn btn-sm" data-add="${k}">+ Add a local contact</button></div>`).join("")}`;
  const form = (d) => {
    const dlg = document.createElement("dialog");
    dlg.innerHTML = `<form><h3>${esc(M.agencies[d.agency].name)}</h3><label>Name / office<input name="name" required value="${esc(d.name || "")}"></label><label>Phone<input name="phone" value="${esc(d.phone || "")}"></label><label>Email<input name="email" value="${esc(d.email || "")}"></label><label>Address<input name="address" value="${esc(d.address || "")}"></label><label>Notes<input name="notes"></label>
      <label class="choice"><input type="checkbox" name="verified"> I have phoned or visited and confirmed these details today</label><menu><button type="button" class="btn" value="x">Cancel</button><button class="btn btn-primary">Save</button></menu></form>`;
    document.body.append(dlg); dlg.showModal();
    dlg.querySelector("[value=x]").onclick = () => { dlg.close(); dlg.remove(); };
    dlg.querySelector("form").onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await api("POST", "/directory", { ...d, ...f, verified: !!f.verified }); dlg.close(); dlg.remove(); directory(el); };
  };
  $$("[data-edit]").forEach(b => b.onclick = () => form(JSON.parse(b.dataset.edit)));
  $$("[data-add]").forEach(b => b.onclick = () => form({ agency: b.dataset.add }));
}

// ---------------------------------------------------------------- dossier (Loop 4)
async function dossier(el) {
  const d = await api("GET", "/dossier"); const M = await meta();
  const cat = d.stats.byCat.sort((a, b) => b.n - a.n), tot = cat.reduce((a, b) => a + b.n, 0);
  el.innerHTML = `<div class="np row"><button class="btn btn-primary" data-print>Print / save as PDF</button></div>
  <article class="dossier"><h1>School Safety &amp; Safeguarding Compliance Dossier</h1>
  <p><b>${esc(d.inst.name)}</b> · ${esc(d.inst.lga || "")} ${esc(d.inst.state)} · Level: ${esc(d.inst.tier)} · Generated ${fmt(d.generated)}</p>
  <p class="small muted">For the State Ministry of Education Quality Assurance, SUBEB, NSSEC, NBTE/NUC/NCCE. Contains no names of children or staff involved in cases.</p>
  <h2>1. Safeguarding framework</h2><ul class="small"><li>Child Rights law: ${esc(d.law.crl)}</li><li>Violence against persons law: ${esc(d.law.vapp)}</li><li>National Policy on Safety, Security and Violence-Free Schools</li><li>Nigeria Data Protection Act 2023</li></ul>
  <h2>2. Safety checklist (${d.checklist.filter(c => c.status === "done").length}/${d.checklist.length})</h2><table class="tbl">${d.checklist.map(c => `<tr><td>${c.status === "done" ? "✅" : c.status === "in_progress" ? "🟡" : "⬜"}</td><td>${esc(c.label)}</td><td class="small">${esc(c.evidence || "")}</td></tr>`).join("")}</table>
  <h2>3. Personnel compliance</h2><table class="tbl"><tr><td>Personnel on roster</td><td>${d.staff.total}</td></tr><tr><td>Signed Child Protection Code of Conduct</td><td>${d.staff.coc} (${d.staff.pct_coc}%)</td></tr><tr><td>Completed all required training</td><td>${d.staff.ready} (${d.staff.pct_ready}%)</td></tr><tr><td>Holding a CPD certificate (teachercpd.bsoedu.org)</td><td>${d.staff.cpd_certified}</td></tr></table>
  <h2>4. Concerns (last 12 months)</h2><p>${tot} concerns recorded. Open now: ${d.stats.open}. First action within the response time: ${d.stats.sla.total ? Math.round(100 * (d.stats.sla.on_time || 0) / d.stats.sla.total) : 0}%. Overdue now: ${d.stats.sla.overdue || 0}.</p>
  <table class="tbl">${cat.map(c => `<tr><td>${esc(M.categories[c.category]?.label || c.category)}</td><td>${c.n}</td></tr>`).join("")}</table>
  <table class="tbl small"><tr><th>Level</th>${[1, 2, 3, 4].map(k => `<th>${k}: ${esc(M.tiers[k].label)}</th>`).join("")}</tr><tr><td>Count</td>${[1, 2, 3, 4].map(k => `<td>${d.stats.byTier.find(x => x.tier === k)?.n || 0}</td>`).join("")}</tr></table>
  <h2>5. External referrals</h2><table class="tbl">${d.stats.refs.map(r => `<tr><td>${esc(M.agencies[r.agency]?.name || r.agency)}</td><td>${r.n} made</td><td>${r.accepted || 0} accepted</td></tr>`).join("") || "<tr><td>None</td></tr>"}</table>
  <h2>6. Prevention: patterns and refresher training</h2>${d.stats.patterns.map(p => `<p>${day(p.detected_at)}: ${esc(M.categories[p.category]?.label || p.category)} (${p.count} in 30 days) → refresher "${esc(COURSES[p.course]?.title || p.course)}" assigned to all staff.</p>`).join("") || "<p>No patterns detected.</p>"}
  <h2>7. Visitor management (90 days)</h2><p>${d.visitors.n || 0} visitors logged on ${d.visitors.days || 0} days.</p>
  <h2>8. Data protection</h2><p>Case records are encrypted (AES-256) and kept separate from other school systems; every access is logged with its NDPA lawful basis in a tamper-evident audit log.</p>${d.breaches.length ? `<table class="tbl">${d.breaches.map(b => `<tr><td>${day(b.detected_at)}</td><td>${esc(b.kind)}</td><td>${esc(b.status)}</td><td>${b.notified_ndpc_at ? `NDPC notified ${day(b.notified_ndpc_at)}` : ""}</td></tr>`).join("")}</table>` : "<p>No data incidents recorded.</p>"}
  <p style="margin-top:2em">Certified by Head/Principal: ____________________ Date: __________</p></article>`;
}

// ---------------------------------------------------------------- data protection (breaches + audit)
async function dataProtection(el) {
  const isMgr = can("head", "proprietor", "cpo");
  const [br, au, chain] = await Promise.all([isMgr ? api("GET", "/breaches") : { breaches: [] }, can("head", "proprietor", "auditor") ? api("GET", "/audit?n=150") : { audit: [] }, can("head", "proprietor", "auditor") ? api("GET", "/audit/verify") : null]);
  el.innerHTML = `<h1>Data protection (NDPA 2023)</h1>
  ${isMgr ? `<div class="card"><h3>Breaches and incidents</h3><p class="small muted">SafeGuard flags unusual activity automatically. If personal data was exposed and there is a risk to people, notify the NDPC within 72 hours of becoming aware (NDPA s.40), through <a href="https://services.ndpc.gov.ng/breach" target="_blank" rel="noopener">the NDPC breach portal</a> (check the current link with the NDPC). Tell affected people without delay where the risk is high.</p>
    ${br.breaches.map(b => { const left = Math.round((Date.parse(b.deadline) - Date.now()) / 3600000); return `<div class="breach ${b.status}"><p><b>${esc(b.detail)}</b><br><span class="small">Detected ${fmt(b.detected_at)} · status: ${esc(b.status)} ${["suspected", "contained"].includes(b.status) ? `· <b class="${left < 24 ? "err" : ""}">${left > 0 ? `${left} h left to notify NDPC if reportable` : "72-hour window passed"}</b>` : ""}${b.notified_ndpc_at ? ` · NDPC notified ${fmt(b.notified_ndpc_at)} ${esc(b.ndpc_ref || "")}` : ""}</span></p>
      <form data-b="${b.id}" class="row"><select name="status">${["suspected", "not_a_breach", "contained", "notified", "closed"].map(s => `<option ${s === b.status ? "selected" : ""}>${s}</option>`).join("")}</select><input name="ndpcRef" placeholder="NDPC reference" value="${esc(b.ndpc_ref || "")}"><input name="notes" placeholder="Assessment notes" value="${esc(b.notes || "")}"><button class="btn btn-sm">Save</button></form></div>`; }).join("") || '<p class="muted">None.</p>'}
    <form id="nb" class="row"><input name="detail" placeholder="Report an incident (e.g. lost phone with a printed referral)" required><button class="btn btn-sm">Report incident</button></form></div>` : ""}
  ${au.audit.length ? `<div class="card"><h3>Audit log</h3><p class="small">${chain?.ok ? `✅ Tamper check passed (${chain.entries} entries chained).` : `❌ The audit chain is broken at entry ${chain?.brokenAt}. Investigate immediately.`}</p><table class="tbl small"><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Lawful basis</th></tr>${au.audit.map(a => `<tr><td>${fmt(a.at)}</td><td>${esc(a.actor)} <span class="muted">${esc(a.role)}</span></td><td>${esc(a.action)}</td><td>${esc(a.target)}</td><td>${esc(META?.bases[a.basis] || a.basis)}</td></tr>`).join("")}</table></div>` : ""}`;
  $$("[data-b]").forEach(f => f.onsubmit = async e => { e.preventDefault(); await api("POST", "/breaches", { id: f.dataset.b, ...Object.fromEntries(new FormData(f)) }); toast("Saved", "good"); dataProtection(el); });
  const nb = $("#nb"); if (nb) nb.onsubmit = async e => { e.preventDefault(); await api("POST", "/breaches", { detail: e.target.detail.value }); dataProtection(el); };
}

// ---------------------------------------------------------------- settings, poster, platform
async function settings(el) {
  const r = await api("GET", "/settings"); const M = await meta(); const s = r.inst.settings || {};
  const link = `${location.origin}${location.pathname}#/speakup/${r.inst.code}`;
  el.innerHTML = `<h1>Settings</h1>
  <div class="cols"><div>
    <form id="if" class="card"><h3>Institution</h3><label>Name<input name="name" value="${esc(r.inst.name)}"></label><label>LGA<input name="lga" value="${esc(r.inst.lga || "")}"></label><label>Address<input name="address" value="${esc(r.inst.address || "")}"></label><label>Phone<input name="phone" value="${esc(r.inst.phone || "")}"></label>
      <label>WhatsApp numbers for urgent alerts (max 5, comma-separated; alerts carry only the reference)<input name="alerts" value="${esc((s.alert_numbers || []).join(", "))}"></label>
      <fieldset><legend>Required courses for all personnel</legend>${Object.entries(COURSES).map(([k, c]) => `<label class="choice small"><input type="checkbox" name="rc" value="${k}" ${(s.required_courses || ["recognise-respond", "code-of-conduct", "positive-discipline"]).includes(k) ? "checked" : ""}> ${esc(c.title)}</label>`).join("")}</fieldset><button class="btn btn-primary">Save</button></form>
    <div class="card"><h3>People with access</h3><table class="tbl small">${r.users.map(u => `<tr><td>${esc(u.name || "")}<br><span class="muted">${esc(u.email)}</span></td><td>${esc(M.roles[u.role] || u.role)}</td><td>${u.active ? "" : "disabled"}</td><td>${u.last_login ? day(u.last_login) : "never signed in"}</td></tr>`).join("")}</table>
      <form id="uf" class="grid2"><label>Email<input name="email" type="email" required></label><label>Name<input name="name"></label><label>Phone (for WhatsApp reporting)<input name="phone"></label><label>Role<select name="role">${Object.entries(M.roles).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}</select></label><label class="choice"><input type="checkbox" name="disable"> Disable this user</label><button class="btn">Add / update</button><span id="um" class="small"></span></form></div>
  </div><div>
    <div class="card poster" id="poster"><h2>Speak Up</h2><p>Is someone hurting you or a friend? Tell us safely. You do not have to give your name.</p><div id="qr"></div><p class="small">${esc(link)}</p>
      <p><b>School code: ${esc(r.inst.code)}</b></p><p><b>Or WhatsApp +44 7514 327059</b><br><span class="small">Send <b>SAFEGUARD</b>, then your school code</span></p><p class="small"><b>Danger now: call 112</b></p></div>
    <button class="btn" data-print>Print poster</button>
  </div></div>`;
  try { new window.QRCode($("#qr"), { text: link, width: 180, height: 180 }); } catch { $("#qr").textContent = ""; }
  $("#if").onsubmit = async e => { e.preventDefault(); const f = e.target; await api("PUT", "/settings", { name: f.name.value, lga: f.lga.value, address: f.address.value, phone: f.phone.value, alertNumbers: f.alerts.value.split(",").map(x => x.trim()).filter(Boolean), requiredCourses: $$("input[name=rc]:checked", f).map(x => x.value) }); toast("Saved", "good"); };
  $("#uf").onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); try { await api("POST", "/users", { ...f, active: !f.disable }); settings(el); } catch (err) { $("#um").textContent = err.message; } };
}
async function platform(el) {
  if (!ME?.user?.isAdmin) { el.innerHTML = `<p>Your account is not linked to a school yet. Ask your school's Head or Child Protection Officer to add you.</p>`; return; }
  const r = await api("GET", "/platform/institutions"); const M = await meta();
  el.innerHTML = `<h1>Institutions</h1><p class="muted small">Platform admins set up schools. They cannot open any school's case records.</p>
  <form id="pf" class="card grid2"><label>Institution name<input name="name" required></label><label>State<select name="state">${Object.entries(M.states).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}</select></label><label>LGA<input name="lga"></label>
    <label>Level<select name="tier"><option value="basic">Basic (primary/JSS)</option><option value="senior">Senior secondary</option><option value="tertiary">Tertiary (polytechnic/college/university)</option><option value="mixed">Mixed</option></select></label>
    <label>Head / Principal / VC email<input name="headEmail" type="email" required></label><label>Head's name<input name="headName"></label><label>Child Protection Officer email (optional)<input name="cpoEmail" type="email"></label><label>CPO name<input name="cpoName"></label><button class="btn btn-primary">Create</button><span id="pm" class="small"></span></form>
  <table class="tbl"><tr><th>Name</th><th>Code</th><th>State</th><th>Level</th><th>Users</th><th>Created</th><th></th></tr>${r.institutions.map(i => `<tr><td>${esc(i.name)}</td><td>${esc(i.code)}</td><td>${esc(M.states[i.state])}</td><td>${esc(i.tier)}</td><td>${i.users}</td><td>${day(i.created_at)}</td><td>${i.used ? "" : `<button class="btn btn-sm" data-rmi="${esc(i.id)}" data-n="${esc(i.name)} (${esc(i.code)})">Remove</button>`}</td></tr>`).join("")}</table><p class="muted small">Remove appears only for a school nobody has used yet: no cases, staff, visitors or sign-ins.</p>`;
  $("#pf").onsubmit = async e => { e.preventDefault(); try { const x = await api("POST", "/platform/institutions", Object.fromEntries(new FormData(e.target))); toast(`Created. Speak Up code ${x.code}`, "good"); platform(el); } catch (err) { $("#pm").textContent = err.message; } };
  $$("[data-rmi]").forEach(b => b.onclick = async () => { if (!confirm(`Remove ${b.dataset.n}? It has never been used. This cannot be undone.`)) return; try { await api("DELETE", `/platform/institutions/${b.dataset.rmi}`); toast("Removed", "good"); platform(el); } catch (err) { toast(err.message, "err"); } });
}
function setup(el) {
  el.innerHTML = `<div class="card narrow"><h1>Setup: vault key</h1><p>SafeGuard encrypts every case with a secret key that only the Worker holds. Generate it here (it is made in <b>your</b> browser and never sent anywhere), copy it, and paste it into Cloudflare as the secret <code>VAULT_KEY</code>.</p>
    <p class="err small"><b>Keep a copy offline</b> (e.g. printed and sealed with the Proprietor). If the key is lost or changed, existing case records cannot be decrypted.</p>
    <button class="btn btn-primary" id="gen">Generate key</button><pre id="key" class="key"></pre><button class="btn" id="cp" hidden>Copy</button>
    <p class="small muted">Also add AUTH_PEPPER (any long random text; use Generate again) as a secret.</p></div>`;
  $("#gen").onclick = () => { const k = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))); $("#key").textContent = k; $("#cp").hidden = false; };
  $("#cp").onclick = () => navigator.clipboard.writeText($("#key").textContent).then(() => toast("Copied", "good"));
}

// ---------------------------------------------------------------- start
(async () => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  try { META = JSON.parse(localStorage.getItem("sg-meta") || "null"); } catch {}
  netPill();
  await loadMe(); if (navigator.onLine) { meta().then(m => { if (m) try { localStorage.setItem("sg-meta", JSON.stringify(m)); } catch {} }); }
  await sync();
  addEventListener("hashchange", route); route();
  document.addEventListener("click", e => { if (e.target.closest("[data-print]")) print(); });
})();
