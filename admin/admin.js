/* Admin-dashboard til Sønderjysk Ordbog.
   Data ligger i Supabase. Adgang styres af databasen (Row Level Security):
   kun mails i tabellen "admins" kan se forslag og tal og rette i ordbogen. */
import { tilRaekker } from "./omform.js";

// Samme offentlige projekt-URL og nøgle som i js/ordbog.js
let DB_URL = "https://dwpjsxfyigthwjjvcnlt.supabase.co";
let DB_KEY = "sb_publishable_tJ9HX5wMCWvPJI0vR-3vCg_5R7ExdxT";
if (["localhost", "127.0.0.1"].includes(location.hostname)) {   // kun til test på egen maskine
  try { const t = JSON.parse(localStorage.getItem("admin-db-test") || "null"); if (t) ({ url: DB_URL, key: DB_KEY } = t); } catch (_) {}
}
const ORDBOG_JSON = "https://folmerfestersen.github.io/MojnBot/data/ordbog.json";
const SIDE = "https://sønderjyskordbog.dk/";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = n => Number(n || 0).toLocaleString("da-DK");
const tid = t => new Date(t).toLocaleString("da-DK", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const KLASSER = { sb: "substantiv", vb: "verbum", adj: "adjektiv", adv: "adverbium", pron: "pronomen", "præp": "præposition",
  konj: "konjunktion", talord: "talord", udbrud: "udråbsord", egennavn: "egennavn", udtryk: "udtryk" };
const liste = s => String(s || "").split(",").map(x => x.trim()).filter(Boolean);
const unik = a => [...new Set(a)];

let toastTimer;
function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("vis"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("vis"), 2800); }
function status(t) { $("status").textContent = t || ""; }
function fejlTekst(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e);
  if (/Invalid login/i.test(m)) return "Forkert mail eller adgangskode.";
  if (/duplicate key|unique/i.test(m)) return "Det findes allerede.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Ingen forbindelse til databasen. Prøv igen.";
  if (/row-level security|permission denied/i.test(m)) return "Du har ikke adgang til det. Er din mail tilføjet som admin?";
  return m;
}

if (!DB_URL || !window.supabase) {
  document.body.insertAdjacentHTML("beforeend", `<main><div class="kort advarsel"><h2>Dashboardet er ikke sat op endnu</h2><p>Databasens adresse og nøgle mangler i admin/admin.js.</p></div></main>`);
  throw new Error("Mangler DB_URL/DB_KEY");
}
// Kommer man fra et invitations- eller nulstillingslink, skal man vælge en adgangskode
const LINK_TYPE = new URLSearchParams(location.hash.slice(1)).get("type");
let skalVaelgeKode = LINK_TYPE === "invite" || LINK_TYPE === "recovery";
const sb = window.supabase.createClient(DB_URL, DB_KEY, { auth: { persistSession: true, storageKey: "ordbog-admin", flowType: "implicit", detectSessionInUrl: true } });

/* ---------- Login ---------- */
let mig = null;          // { email, navn }
let startet = false;

function visKodeForm() {
  $("app").hidden = true; $("bruger").hidden = true; $("loginSide").hidden = false;
  $("loginForm").hidden = true; $("nyKodeForm").hidden = false;
  $("nyKodeTitel").textContent = LINK_TYPE === "invite" ? "Velkommen! Vælg din adgangskode" : "Vælg en ny adgangskode";
  $("nyKode").focus();
}
async function visSide(session) {
  if (session && skalVaelgeKode) return visKodeForm();
  if (!session) {
    mig = null; startet = false;
    $("app").hidden = true; $("bruger").hidden = true; $("loginSide").hidden = false;
    return;
  }
  const { data: admins, error } = await sb.from("admins").select("email,navn");
  const email = session.user.email.toLowerCase();
  const a = (admins || []).find(x => x.email.toLowerCase() === email);
  if (error || !a) {
    $("loginFejl").textContent = `${session.user.email} er ikke tilføjet som admin.`;
    await sb.auth.signOut();
    return;
  }
  mig = { email, navn: a.navn };
  $("brugerNavn").textContent = a.navn;
  $("loginSide").hidden = true; $("bruger").hidden = false; $("app").hidden = false;
  if (!startet) { startet = true; await start(); }
}

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("loginFejl").textContent = "";
  const { error } = await sb.auth.signInWithPassword({ email: $("lMail").value.trim(), password: $("lKode").value });
  if (error) $("loginFejl").textContent = fejlTekst(error);
});
$("glemt").addEventListener("click", async () => {
  const mail = $("lMail").value.trim();
  if (!mail) { $("loginFejl").textContent = "Skriv din mail først, så sender vi et link."; return; }
  const { error } = await sb.auth.resetPasswordForEmail(mail, { redirectTo: location.origin + location.pathname });
  $("loginFejl").textContent = error ? fejlTekst(error) : "Hvis mailen findes, er der sendt et link til at vælge en ny kode.";
});
$("nyKodeForm").addEventListener("submit", async e => {
  e.preventDefault();
  const { error } = await sb.auth.updateUser({ password: $("nyKode").value });
  if (error) { $("nyKodeFejl").textContent = fejlTekst(error); return; }
  skalVaelgeKode = false;
  history.replaceState(null, "", location.pathname);
  $("nyKodeForm").hidden = true; $("loginForm").hidden = false;
  toast("Din adgangskode er gemt.");
  visSide((await sb.auth.getSession()).data.session);
});
$("logUd").addEventListener("click", () => sb.auth.signOut());

sb.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") { skalVaelgeKode = true; visKodeForm(); return; }
  if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "INITIAL_SESSION") setTimeout(() => visSide(session), 0);
});

/* ---------- Faner ---------- */
let fane = "oversigt";
function skiftFane(navn) {
  fane = navn;
  document.querySelectorAll("[data-fane]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.fane === navn)));
  document.querySelectorAll("main#app > section").forEach(s => { s.hidden = s.id !== "fane-" + navn; });
  status("");
  if (navn === "oversigt") visOversigt();
  if (navn === "forslag") visForslag();
  if (navn === "ord") visOrd();
  if (navn === "kilder") visKilder();
  if (navn === "dagens") visDage();
  if (navn === "log") visLog();
}
document.querySelectorAll("[data-fane]").forEach(b => b.addEventListener("click", () => skiftFane(b.dataset.fane)));

/* ---------- Data ---------- */
let ORD = [];        // alle ord-rækker
let KILDER = [];
async function hentAlle(tabel, felter, orden) {
  const ud = [];
  for (let fra = 0; ; fra += 1000) {
    const { data, error } = await sb.from(tabel).select(felter).order(orden).range(fra, fra + 999);
    if (error) throw error;
    ud.push(...data);
    if (data.length < 1000) return ud;
  }
}
async function hentOrd() {
  ORD = await hentAlle("ord", "*", "ord");
  $("alleOrd").innerHTML = ORD.map(o => `<option value="${esc(o.ord)}">`).join("");
}
async function hentKilder() { KILDER = await hentAlle("kilder", "*", "nr"); fyldKildeValg(); }
async function opdaterForslagTael() {
  const { count } = await sb.from("forslag").select("id", { count: "exact", head: true }).eq("status", "ny");
  $("nForslag").textContent = count ? String(count) : "";
}

async function start() {
  status("Henter…");
  try {
    await Promise.all([hentOrd(), hentKilder(), opdaterForslagTael()]);
    status("");
  } catch (e) { status(fejlTekst(e)); }
  skiftFane(fane);
}

/* ---------- Oversigt ---------- */
async function visOversigt() {
  $("importBoks").hidden = ORD.length > 0;
  const { data: s, error } = await sb.rpc("statistik", { p_dage: 30 });
  if (error) { status(fejlTekst(error)); return; }
  const dage = s.besog || {};
  const idag = s.i_dag;
  const dato = n => { const d = new Date(idag + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
  const sum = n => { let x = 0; for (let i = 0; i < n; i++) x += dage[dato(i)] || 0; return x; };
  const ialt = Object.values(dage).reduce((a, b) => a + b, 0);
  const kort = d => new Date(d + "T12:00:00Z").toLocaleDateString("da-DK", { day: "numeric", month: "short" });
  const start = Object.keys(dage).sort()[0];
  $("tal").innerHTML = `
    <div><b>${fmt(dage[idag])}</b><span>besøg i dag</span></div>
    <div><b>${fmt(sum(7))}</b><span>besøg sidste 7 dage</span></div>
    <div><b>${fmt(sum(30))}</b><span>besøg sidste 30 dage</span></div>
    <div><b>${fmt(ialt)}</b><span>besøg i alt${start ? " siden " + kort(start) : ""}</span></div>
    <div><b>${fmt(s.opslag_ialt)}</b><span>opslag sidste 30 dage</span></div>
    <div><b>${fmt(s.ord)}</b><span>ord i ordbogen</span></div>
    <div><b>${fmt(s.forslag_nye)}</b><span>nye forslag</span></div>`;
  const r = []; for (let i = 29; i >= 0; i--) r.push([dato(i), dage[dato(i)] || 0]);
  const maks = Math.max(1, ...r.map(x => x[1]));
  $("soejler").innerHTML = r.map(([d, n]) => `<div class="${d === idag ? "idag" : ""}" style="height:${Math.round(n / maks * 100)}%" data-t="${kort(d)}: ${fmt(n)}"></div>`).join("");
  $("akseFra").textContent = kort(r[0][0]);
  $("topOrd").innerHTML = (s.top || []).length
    ? s.top.map(t => `<li><a href="#" data-ord="${esc(t.ord)}">${esc(t.ord)}</a> <span>${fmt(t.antal)}</span></li>`).join("")
    : `<li class="tom" style="list-style:none">Ingen opslag endnu.</li>`;
}
$("topOrd").addEventListener("click", e => {
  const a = e.target.closest("[data-ord]"); if (!a) return;
  e.preventDefault();
  const o = ORD.find(x => x.ord.toLowerCase() === a.dataset.ord);
  if (o) aabnEditor(o); else toast("Ordet findes kun som oversættelse.");
});

$("importer").addEventListener("click", async () => {
  const knap = $("importer"); knap.disabled = true; status("Henter ordbog.json…");
  try {
    const data = await (await fetch(ORDBOG_JSON, { cache: "no-cache" })).json();
    const r = tilRaekker(data);
    status(`Lægger ${fmt(r.ord.length)} ord ind…`);
    const { data: svar, error } = await sb.rpc("importer", { p_kilder: r.kilder, p_ord: r.ord, p_oversaet: r.oversaet });
    if (error) throw error;
    toast(svar); status("");
    await Promise.all([hentOrd(), hentKilder()]);
    visOversigt();
  } catch (e) { status(fejlTekst(e)); knap.disabled = false; }
});

/* ---------- Forslag ---------- */
let forslagStatus = "ny";
let FORSLAG = [];
$("forslagFilter").addEventListener("click", e => {
  const b = e.target.closest("[data-status]"); if (!b) return;
  forslagStatus = b.dataset.status;
  $("forslagFilter").querySelectorAll("button").forEach(x => x.classList.toggle("valgt", x === b));
  visForslag();
});
const STATUS_TEKST = { ny: "ny", faerdig: "færdig", afvist: "afvist" };
async function visForslag() {
  let q = sb.from("forslag").select("*").order("tid", { ascending: false }).limit(300);
  if (forslagStatus) q = q.eq("status", forslagStatus);
  const { data, error } = await q;
  if (error) { status(fejlTekst(error)); return; }
  FORSLAG = data;
  $("forslagListe").innerHTML = data.length ? data.map(f => {
    const findes = ORD.find(o => o.ord.toLowerCase() === f.ord.toLowerCase());
    const rk = [["Betydning", f.betydning], ["Stavemåder", f.stavemaader], ["Eksempel", f.eksempel], ["Eksempel (rigsdansk)", f.eksempel_da], ["Egn", f.egn], ["Kommentar", f.kommentar]].filter(x => x[1]);
    return `<article class="forslag" data-id="${f.id}">
      <header><span class="maerke ${f.type}">${f.type === "nyt" ? "Nyt ord" : "Rettelse"}</span>
        <b>${esc(f.ord)}</b>${findes ? "" : (f.type === "ret" ? ` <span class="note">(findes ikke længere)</span>` : "")}
        ${f.status !== "ny" ? `<span class="maerke ${f.status}">${STATUS_TEKST[f.status]}${f.behandlet_af ? " af " + esc(f.behandlet_af) : ""}</span>` : ""}
        <span class="tid">${tid(f.tid)}</span></header>
      <dl>${rk.map(([n, v]) => `<dt>${n}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      <div class="knapper">
        <button type="button" class="knap primaer lille" data-handling="aabn">${findes ? "Åbn ordet" : "Opret ordet"}</button>
        ${f.status !== "faerdig" ? `<button type="button" class="knap lille" data-handling="faerdig">Færdig</button>` : ""}
        ${f.status !== "afvist" ? `<button type="button" class="knap lille" data-handling="afvist">Afvis</button>` : ""}
        ${f.status !== "ny" ? `<button type="button" class="knap lille" data-handling="ny">Sæt til ny</button>` : ""}
        <button type="button" class="knap fare lille" data-handling="slet">Slet</button>
      </div></article>`;
  }).join("") : `<p class="tom">Ingen forslag her.</p>`;
}
async function saetStatus(id, st) {
  const { error } = await sb.from("forslag").update({ status: st, behandlet_af: st === "ny" ? null : mig.navn, behandlet: st === "ny" ? null : new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}
$("forslagListe").addEventListener("click", async e => {
  const b = e.target.closest("[data-handling]"); if (!b) return;
  const id = Number(b.closest("[data-id]").dataset.id);
  const f = FORSLAG.find(x => x.id === id);
  try {
    if (b.dataset.handling === "aabn") {
      const o = ORD.find(x => x.ord.toLowerCase() === f.ord.toLowerCase());
      aabnEditor(o || null, f);
      return;
    }
    if (b.dataset.handling === "slet") {
      if (!confirm(`Slet forslaget om "${f.ord}"? Det kan ikke fortrydes.`)) return;
      const { error } = await sb.from("forslag").delete().eq("id", id); if (error) throw error;
    } else await saetStatus(id, b.dataset.handling);
    await opdaterForslagTael(); visForslag();
  } catch (err) { toast(fejlTekst(err)); }
});

/* ---------- Ord ---------- */
const harDetaljer = o => o.klasse || o.eksempel || o.eksempel_da || o.egn || o.kilde || (o.varianter || []).length;
function visOrd() {
  const q = $("ordSoeg").value.trim().toLowerCase();
  const filt = $("ordFilter").value;
  let r = ORD;
  if (filt === "uden-betydning") r = r.filter(o => !o.betydning);
  if (filt === "uden-eksempel") r = r.filter(o => !o.eksempel);
  if (filt === "uden-kilde") r = r.filter(o => !o.kilde);
  if (filt === "med-egn") r = r.filter(o => o.egn);
  if (q) {
    const i = o => [o.ord, ...(o.varianter || [])].some(x => x.toLowerCase().includes(q)) ? 0
      : [o.betydning, o.eksempel, o.eksempel_da].some(x => x && x.toLowerCase().includes(q)) ? 1 : -1;
    r = r.map(o => [i(o), o]).filter(x => x[0] >= 0)
      .sort((a, b) => a[0] - b[0] || (a[1].ord.toLowerCase().startsWith(q) ? 0 : 1) - (b[1].ord.toLowerCase().startsWith(q) ? 0 : 1) || a[1].ord.localeCompare(b[1].ord, "da"))
      .map(x => x[1]);
  } else if (filt === "nyeste") r = r.slice().sort((a, b) => b.opdateret.localeCompare(a.opdateret));
  else r = r.slice().sort((a, b) => a.ord.localeCompare(b.ord, "da"));
  const vist = r.slice(0, ordGraense);
  const visEks = $("visEks").checked;
  $("ordListe").classList.toggle("med-eks", visEks);
  $("ordAntal").textContent = `${fmt(r.length)} af ${fmt(ORD.length)} ord${r.length > vist.length ? ` – viser de første ${fmt(vist.length)}` : ""}`;
  $("ordListe").innerHTML = vist.map(o => `<button type="button" data-id="${o.id}">
      <b>${esc(o.ord)}</b>
      <span class="bet ${o.betydning ? "" : "mangler"}">${o.betydning ? esc(o.betydning) : "mangler betydning"}</span>
      <span class="kl">${esc(KLASSER[o.klasse] || o.klasse || "")}</span>${visEks ? `
      <span class="eks">${o.eksempel ? `<span class="sj">${esc(o.eksempel)}</span>` : `<span class="mangler">mangler eksempel</span>`}${o.eksempel_da ? `<span class="da">${esc(o.eksempel_da)}</span>` : ""}</span>` : ""}</button>`).join("") || `<p class="tom">Ingen ord.</p>`;
  $("visFlere").hidden = r.length <= vist.length;
  $("visFlere").textContent = `Vis ${fmt(Math.min(300, r.length - vist.length))} ord mere`;
}
let ordGraense = 300;
function visOrdForfra() { ordGraense = 300; visOrd(); }
let soegTimer;
$("ordSoeg").addEventListener("input", () => { clearTimeout(soegTimer); soegTimer = setTimeout(visOrdForfra, 120); });
$("ordFilter").addEventListener("change", visOrdForfra);
$("visEks").checked = localStorage.getItem("visEks") !== "0";
$("visEks").addEventListener("change", () => { localStorage.setItem("visEks", $("visEks").checked ? "1" : "0"); visOrd(); });
$("visFlere").addEventListener("click", () => { ordGraense += 300; visOrd(); });
$("ordListe").addEventListener("click", e => {
  const b = e.target.closest("[data-id]"); if (!b) return;
  aabnEditor(ORD.find(o => o.id === Number(b.dataset.id)));
});
$("nytOrd").addEventListener("click", () => aabnEditor(null));

/* ---------- Editor ---------- */
const ed = $("editor");
let redigerer = null, forslagRef = null, danskFoer = [];
function fyldKildeValg() {
  $("eKilde").innerHTML = `<option value="">(ingen kilde)</option>` + KILDER.map(k => `<option value="${esc(k.noegle)}">${esc(k.titel.length > 70 ? k.titel.slice(0, 68) + "…" : k.titel)}</option>`).join("");
}
async function aabnEditor(o, forslag = null) {
  redigerer = o; forslagRef = forslag;
  $("eTitel").textContent = o ? `Rediger ”${o.ord}”` : "Nyt ord";
  $("eOrd").value = o ? o.ord : (forslag ? forslag.ord.trim() : "");
  $("eBet").value = o?.betydning || ""; $("eKlasse").value = o?.klasse || ""; $("eKilde").value = o?.kilde || "";
  $("eEks").value = o?.eksempel || ""; $("eEksDa").value = o?.eksempel_da || "";
  $("eVar").value = (o?.varianter || []).join(", "); $("eEgn").value = o?.egn || "";
  if (!o && forslag) {   // nyt ord fra et forslag: fyld felterne ud
    $("eBet").value = forslag.betydning || ""; $("eEks").value = forslag.eksempel || ""; $("eEksDa").value = forslag.eksempel_da || "";
    $("eVar").value = forslag.stavemaader || ""; $("eEgn").value = forslag.egn || "";
  }
  $("eForslag").hidden = !forslag;
  $("eBrugForslag").hidden = !(o && forslag);
  $("eFaerdigLbl").hidden = !forslag || forslag.status === "faerdig";
  $("eFaerdig").checked = true;
  if (forslag) $("eForslag").textContent = `Forslag (${forslag.type === "nyt" ? "nyt ord" : "rettelse"}, ${tid(forslag.tid)}):\n` +
    [["Betydning", forslag.betydning], ["Stavemåder", forslag.stavemaader], ["Eksempel", forslag.eksempel], ["Eksempel (rigsdansk)", forslag.eksempel_da], ["Egn", forslag.egn], ["Kommentar", forslag.kommentar]]
      .filter(x => x[1]).map(([n, v]) => `${n}: ${v}`).join("\n");
  $("eSlet").hidden = !o;
  $("eSe").hidden = !o;
  $("eKo").hidden = !o;
  if (o) $("eSe").href = SIDE + "#oe/" + encodeURIComponent(o.ord.toLowerCase());
  $("eMeta").textContent = o ? `Sidst rettet ${tid(o.opdateret)}${o.opdateret_af ? " af " + o.opdateret_af : ""}.` : "";
  $("eFejl").textContent = "";
  danskFoer = [];
  $("eDansk").value = "";
  if (o) {
    const { data } = await sb.from("oversaet").select("da").eq("sj", o.ord).order("nr");
    danskFoer = (data || []).map(x => x.da);
    $("eDansk").value = danskFoer.join(", ");
  }
  if (!ed.open) ed.showModal();
  (o ? $("eBet") : $("eOrd")).focus();
}
$("eLuk").addEventListener("click", () => ed.close());
// Rettelse til et ord, der findes: læg de foreslåede felter ind i editoren, så de kan tjekkes før der gemmes
$("eBrugForslag").addEventListener("click", () => {
  const f = forslagRef; if (!f) return;
  if (f.betydning) $("eBet").value = f.betydning;
  if (f.eksempel) $("eEks").value = f.eksempel;
  if (f.eksempel_da) $("eEksDa").value = f.eksempel_da;
  if (f.egn) $("eEgn").value = f.egn;
  if (f.stavemaader) $("eVar").value = unik([...liste($("eVar").value), ...liste(f.stavemaader)]).join(", ");
  toast("Forslaget er sat ind. Tjek felterne og tryk Gem.");
});

$("editorForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("eFejl").textContent = "";
  const ord = $("eOrd").value.trim();
  if (!ord) { $("eFejl").textContent = "Ordet mangler."; return; }
  const andet = ORD.find(x => x.ord === ord && x.id !== redigerer?.id);
  if (andet) { $("eFejl").textContent = `"${ord}" findes allerede. Åbn det i stedet.`; return; }
  const raekke = {
    ord, betydning: $("eBet").value.trim() || null, klasse: $("eKlasse").value || null,
    eksempel: $("eEks").value.trim() || null, eksempel_da: $("eEksDa").value.trim() || null,
    varianter: unik(liste($("eVar").value)).filter(v => v !== ord), egn: $("eEgn").value.trim() || null, kilde: $("eKilde").value || null
  };
  const dansk = unik(liste($("eDansk").value).map(x => x.toLowerCase()));
  const nye = dansk.filter(d => !danskFoer.includes(d));
  const fjernet = danskFoer.filter(d => !dansk.includes(d));
  $("eGem").disabled = true;
  try {
    if (nye.length) {
      const { data: optaget } = await sb.from("oversaet").select("da,sj").in("da", nye);
      const andre = (optaget || []).filter(x => x.sj !== ord && x.sj !== redigerer?.ord);
      if (andre.length && !confirm("Disse rigsdanske ord oversættes i dag til noget andet:\n\n" +
        andre.map(x => `${x.da} → ${x.sj}`).join("\n") + `\n\nSkal de i stedet oversættes til "${ord}"?`)) { $("eGem").disabled = false; return; }
    }
    let gemt;
    if (redigerer) {
      const { data, error } = await sb.from("ord").update(raekke).eq("id", redigerer.id).select().single();
      if (error) throw error; gemt = data;
    } else {
      const { data, error } = await sb.from("ord").insert(raekke).select().single();
      if (error) throw error; gemt = data;
    }
    if (fjernet.length) { const { error } = await sb.from("oversaet").delete().eq("sj", gemt.ord).in("da", fjernet); if (error) throw error; }
    if (nye.length) { const { error } = await sb.from("oversaet").upsert(nye.map(da => ({ da, sj: gemt.ord })), { onConflict: "da" }); if (error) throw error; }
    if (forslagRef && $("eFaerdig").checked && forslagRef.status !== "faerdig") { await saetStatus(forslagRef.id, "faerdig"); await opdaterForslagTael(); }
    const i = ORD.findIndex(x => x.id === gemt.id);
    if (i >= 0) ORD[i] = gemt; else ORD.push(gemt);
    ed.close();
    toast(`"${gemt.ord}" er gemt. Den kommer ud på siden inden for ca. 15 minutter.`);
    if (fane === "ord") visOrd();
    if (fane === "forslag") visForslag();
  } catch (err) { $("eFejl").textContent = fejlTekst(err); }
  $("eGem").disabled = false;
});

$("eSlet").addEventListener("click", async () => {
  if (!redigerer || !confirm(`Slet "${redigerer.ord}" fra ordbogen? Rigsdanske ord, der oversættes til det, fjernes også.\n\nDet kan fortrydes under Log.`)) return;
  const { error } = await sb.from("ord").delete().eq("id", redigerer.id);
  if (error) { $("eFejl").textContent = fejlTekst(error); return; }
  ORD = ORD.filter(x => x.id !== redigerer.id);
  ed.close(); toast(`"${redigerer.ord}" er slettet.`);
  if (fane === "ord") visOrd();
});

/* ---------- Kilder ---------- */
function visKilder() {
  const brug = new Map();
  for (const o of ORD) if (o.kilde) brug.set(o.kilde, (brug.get(o.kilde) || 0) + 1);
  $("kildeListe").innerHTML = KILDER.map(k => `<div class="kilde">
      <div><div>${esc(k.titel)}</div>${k.url ? `<a href="${esc(k.url)}" target="_blank" rel="noopener">${esc(k.url)}</a><br>` : ""}
        <code>${esc(k.noegle)}</code> · <span class="note">${fmt(brug.get(k.noegle) || 0)} ord</span></div>
      <button type="button" class="knap lille" data-noegle="${esc(k.noegle)}">Rediger</button></div>`).join("") || `<p class="tom">Ingen kilder.</p>`;
}
const kd = $("kildeDlg");
let kildeRed = null;
function aabnKilde(k) {
  kildeRed = k;
  $("kTitel").textContent = k ? "Rediger kilde" : "Ny kilde";
  $("kTitelFelt").value = k?.titel || ""; $("kUrl").value = k?.url || ""; $("kNoegle").value = k?.noegle || "";
  $("kSlet").hidden = !k; $("kFejl").textContent = "";
  kd.showModal();
}
$("kildeListe").addEventListener("click", e => { const b = e.target.closest("[data-noegle]"); if (b) aabnKilde(KILDER.find(k => k.noegle === b.dataset.noegle)); });
$("nyKilde").addEventListener("click", () => aabnKilde(null));
$("kLuk").addEventListener("click", () => kd.close());
$("kTitelFelt").addEventListener("input", () => {
  if (kildeRed) return;
  $("kNoegle").value = $("kTitelFelt").value.toLowerCase().normalize("NFKD").replace(/æ/g, "ae").replace(/ø/g, "oe").replace(/å/g, "aa")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);
});
$("kildeForm").addEventListener("submit", async e => {
  e.preventDefault();
  const r = { titel: $("kTitelFelt").value.trim(), url: $("kUrl").value.trim() || null, noegle: $("kNoegle").value.trim() };
  const q = kildeRed ? sb.from("kilder").update(r).eq("noegle", kildeRed.noegle) : sb.from("kilder").insert(r);
  const { error } = await q;
  if (error) { $("kFejl").textContent = fejlTekst(error); return; }
  if (kildeRed && kildeRed.noegle !== r.noegle) ORD.forEach(o => { if (o.kilde === kildeRed.noegle) o.kilde = r.noegle; });
  kd.close(); await hentKilder(); visKilder(); toast("Kilden er gemt.");
});
$("kSlet").addEventListener("click", async () => {
  const n = ORD.filter(o => o.kilde === kildeRed.noegle).length;
  if (!confirm(n ? `${n} ord bruger denne kilde. De mister kildehenvisningen, hvis du sletter den. Slet alligevel?` : "Slet kilden?")) return;
  const { error } = await sb.from("kilder").delete().eq("noegle", kildeRed.noegle);
  if (error) { $("kFejl").textContent = fejlTekst(error); return; }
  ORD.forEach(o => { if (o.kilde === kildeRed.noegle) o.kilde = null; });
  kd.close(); await hentKilder(); visKilder();
});

/* ---------- Log ---------- */
const FELTNAVNE = { ord: "ord", betydning: "betydning", klasse: "ordklasse", eksempel: "eksempel", eksempel_da: "eksempel (rigsdansk)", varianter: "skrives også",
  egn: "egn", kilde: "kilde", sj: "sønderjysk", da: "rigsdansk", titel: "titel", url: "link", noegle: "nøgle" };
const vis = v => Array.isArray(v) ? v.join(", ") : (v ?? "");
let LOG = [];
async function visLog() {
  const { data, error } = await sb.from("aendringer").select("*").order("id", { ascending: false }).limit(200);
  if (error) { status(fejlTekst(error)); return; }
  LOG = data;
  const HANDLING = { insert: "tilføjede", update: "rettede", delete: "slettede", import: "importerede" };
  const TABEL = { ord: "ordet", oversaet: "oversættelsen", kilder: "kilden", alle: "" };
  $("logListe").innerHTML = data.map(l => {
    let detaljer = "";
    if (l.handling === "update" && l.foer && l.efter) {
      detaljer = Object.keys(FELTNAVNE).filter(k => k in l.efter && JSON.stringify(l.foer[k]) !== JSON.stringify(l.efter[k]))
        .map(k => `<li>${FELTNAVNE[k]}: <del>${esc(vis(l.foer[k])) || "(tom)"}</del> → <ins>${esc(vis(l.efter[k])) || "(tom)"}</ins></li>`).join("");
    } else if (l.tabel === "oversaet" && (l.efter || l.foer)) {
      const x = l.efter || l.foer; detaljer = `<li>${esc(x.da)} → ${esc(x.sj)}</li>`;
    }
    const kanFortryde = l.tabel === "ord" && (l.handling === "update" || l.handling === "delete") && l.foer;
    return `<div class="logpost"><div><span class="hvem">${esc(l.hvem)}</span> ${HANDLING[l.handling] || l.handling} ${TABEL[l.tabel] ?? l.tabel} <b>${esc(l.noegle || "")}</b>
      <div class="tid">${tid(l.tid)}</div>${detaljer ? `<ul>${detaljer}</ul>` : ""}</div>
      ${kanFortryde ? `<button type="button" class="knap lille" data-fortryd="${l.id}">Fortryd</button>` : ""}</div>`;
  }).join("") || `<p class="tom">Ingen ændringer endnu.</p>`;
}
$("logListe").addEventListener("click", async e => {
  const b = e.target.closest("[data-fortryd]"); if (!b) return;
  const l = LOG.find(x => x.id === Number(b.dataset.fortryd));
  const f = l.foer;
  const felter = { ord: f.ord, betydning: f.betydning, klasse: f.klasse, eksempel: f.eksempel, eksempel_da: f.eksempel_da, varianter: f.varianter || [], egn: f.egn, kilde: f.kilde, nr_g: f.nr_g, nr_d: f.nr_d };
  if (!confirm(l.handling === "delete" ? `Gendan "${f.ord}"?` : `Sæt "${f.ord}" tilbage til, som det var før ${l.hvem}s rettelse?`)) return;
  let error;
  if (l.handling === "delete") {
    ({ error } = await sb.from("ord").insert(felter));
    if (!error) {   // de rigsdanske ord, der blev slettet sammen med ordet
      const { data: ov } = await sb.from("aendringer").select("foer").eq("tabel", "oversaet").eq("handling", "delete").eq("tid", l.tid);
      const rk = (ov || []).map(x => x.foer).filter(x => x && x.sj === f.ord).map(x => ({ da: x.da, sj: x.sj, nr: x.nr }));
      if (rk.length) ({ error } = await sb.from("oversaet").upsert(rk, { onConflict: "da" }));
    }
  } else ({ error } = await sb.from("ord").update(felter).eq("id", f.id));
  if (error) { toast(fejlTekst(error)); return; }
  toast("Fortrudt."); await hentOrd(); visLog();
});

/* ---------- Dagens oe ---------- */
// Det automatiske ord for hver dag kommer fra databasen (samme funktion som siden bruger)
let AUTO = new Map();
const autoOrd = dato => AUTO.get(dato) || "";
const DAGE_FREM = 60;
let PLAN = new Map();   // dato -> række
const idagDK = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
const plusDage = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const flotDato = d => new Date(d + "T12:00:00Z").toLocaleDateString("da-DK", { weekday: "short", day: "numeric", month: "short" });
const findOrd = w => ORD.find(o => o.ord.toLowerCase() === String(w).trim().toLowerCase())
  || ORD.find(o => (o.varianter || []).some(v => v.toLowerCase() === String(w).trim().toLowerCase()));

async function hentPlan() {
  const [{ data, error }, auto] = await Promise.all([
    sb.from("dagens_ord").select("*").gte("dag", plusDage(idagDK(), -1)).order("dag"),
    sb.rpc("auto_oe_liste", { p_fra: idagDK(), p_antal: DAGE_FREM })
  ]);
  if (error) throw error;
  if (auto.error) throw auto.error;
  PLAN = new Map(data.map(r => [r.dag, r]));
  AUTO = new Map((auto.data || []).map(r => [r.dag, r.ord]));
}
async function visDage() {
  try { await hentPlan(); } catch (e) { status(fejlTekst(e)); return; }
  const idag = idagDK();
  const brugt = new Map();
  for (const r of PLAN.values()) brugt.set(r.ord.toLowerCase(), (brugt.get(r.ord.toLowerCase()) || 0) + 1);
  const rk = [];
  for (let i = 0; i < DAGE_FREM; i++) {
    const d = plusDage(idag, i), p = PLAN.get(d);
    const ordet = p
      ? `<span class="ordet"><b>${esc(p.ord)}</b><small>valgt af ${esc(p.valgt_af || "?")}</small>${!findOrd(p.ord) ? `<span class="advar">findes ikke i ordbogen</span>` : ""}${brugt.get(p.ord.toLowerCase()) > 1 ? `<span class="advar">står flere gange</span>` : ""}</span>`
      : `<span class="ordet auto">${esc(autoOrd(d))} <small>automatisk</small></span>`;
    rk.push(`<div class="dag ${i === 0 ? "idag" : ""}" data-dag="${d}">
      <span class="dato">${i === 0 ? "I dag" : i === 1 ? "I morgen" : flotDato(d)}</span>${ordet}
      <span class="knapper">
        <button type="button" class="knap lille" data-h="vaelg">${p ? "Skift" : "Vælg ord"}</button>
        ${i > 0 ? `<button type="button" class="knap lille" data-h="op" title="Byt med dagen før">↑</button>` : ""}
        ${i < DAGE_FREM - 1 ? `<button type="button" class="knap lille" data-h="ned" title="Byt med dagen efter">↓</button>` : ""}
        ${p ? `<button type="button" class="knap fare lille" data-h="fjern">Fjern</button>` : ""}
      </span></div>`);
  }
  $("dagListe").innerHTML = rk.join("");
}
async function saetDag(dag, ord) {
  const o = findOrd(ord);
  if (!o) throw new Error(`"${ord}" findes ikke i ordbogen.`);
  const { error } = await sb.from("dagens_ord").upsert({ dag, ord: o.ord }, { onConflict: "dag" });
  if (error) throw error;
  return o.ord;
}
async function fjernDag(dag) { const { error } = await sb.from("dagens_ord").delete().eq("dag", dag); if (error) throw error; }
async function iKoe(ord) {
  await hentPlan();
  let d = plusDage(idagDK(), 1);
  while (PLAN.has(d)) d = plusDage(d, 1);
  const navn = await saetDag(d, ord);
  return `"${navn}" er dagens oe ${flotDato(d).replace(/\.$/, "")}.`;
}
$("koForm").addEventListener("submit", async e => {
  e.preventDefault();
  try { toast(await iKoe($("koOrd").value)); $("koOrd").value = ""; visDage(); } catch (err) { toast(fejlTekst(err)); }
});
$("eKo").addEventListener("click", async () => {
  if (!redigerer) return;
  try { toast(await iKoe(redigerer.ord)); if (fane === "dagens") visDage(); } catch (err) { $("eFejl").textContent = fejlTekst(err); }
});
$("dagListe").addEventListener("click", async e => {
  const b = e.target.closest("[data-h]"); if (!b) return;
  const dag = b.closest("[data-dag]").dataset.dag;
  try {
    if (b.dataset.h === "vaelg") {
      const linje = b.closest(".dag").querySelector(".ordet");
      linje.innerHTML = `<form><input list="alleOrd" placeholder="Skriv et ord" autocomplete="off" required><button type="submit" class="knap primaer lille">Gem</button></form>`;
      const f = linje.querySelector("form"); f.querySelector("input").focus();
      f.addEventListener("submit", async ev => {
        ev.preventDefault();
        try { await saetDag(dag, f.querySelector("input").value); visDage(); } catch (err) { toast(fejlTekst(err)); }
      });
      return;
    }
    if (b.dataset.h === "fjern") { await fjernDag(dag); }
    if (b.dataset.h === "op" || b.dataset.h === "ned") {
      const anden = plusDage(dag, b.dataset.h === "op" ? -1 : 1);
      const a = PLAN.get(dag), c = PLAN.get(anden);
      const ordA = a ? a.ord : autoOrd(dag), ordC = c ? c.ord : autoOrd(anden);
      // Begge dage får et fast ord efter byttet, ellers ville det automatiske ord flytte sig
      await saetDag(anden, ordA); await saetDag(dag, ordC);
    }
    visDage();
  } catch (err) { toast(fejlTekst(err)); }
});
