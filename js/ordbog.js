/* Æ Synnejysk Ordbog
   Data og oversætter hentes direkte fra MojnBot, så begge sider altid bruger samme oe. */
(() => {
  const MOJNBOT = "https://folmerfestersen.github.io/MojnBot/";
  const DATA_URL = MOJNBOT + "data/ordbog.json";
  const WORKER = "https://mojnbot.folmerfestersen.workers.dev";
  const MOJN_IKON = MOJNBOT + "assets/logo.svg?v=3";

  const $ = id => document.getElementById(id);
  const soeg = $("soeg"), liste = $("liste"), status = $("status"), chips = $("chips");
  let data = { oversaet: {}, gloser: {} };
  let opslag = [];            // [{ ord, betydning, dansk: [] }]
  const efterOrd = new Map(); // synnejysk oe -> opslag
  const efterDansk = new Map(); // dansk oe -> [opslag]

  /* ---------- Hjælpere ---------- */
  const norm = s => String(s || "").toLowerCase().trim();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const slug = s => "oe-" + encodeURIComponent(norm(s)).replace(/%/g, "_");
  const mojnLink = q => MOJNBOT + "?q=" + encodeURIComponent(q);
  const ALFABET = "abcdefghijklmnopqrstuvwxyzæøå".split("");
  const sorter = (a, b) => a.localeCompare(b, "da");

  let toastTimer;
  function toast(t) {
    const el = $("toast");
    el.textContent = t; el.classList.add("vis");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("vis"), 2600);
  }
  function fremhaev(tekst, q) {
    const t = esc(tekst);
    if (!q) return t;
    const i = norm(tekst).indexOf(q);
    if (i < 0) return t;
    return esc(tekst.slice(0, i)) + "<mark>" + esc(tekst.slice(i, i + q.length)) + "</mark>" + esc(tekst.slice(i + q.length));
  }

  /* ---------- Byg opslag ---------- */
  function byg() {
    const tilfoej = ord => {
      const k = norm(ord);
      if (!efterOrd.has(k)) { const o = { ord: k, betydning: "", dansk: [] }; efterOrd.set(k, o); }
      return efterOrd.get(k);
    };
    for (const [ord, bet] of Object.entries(data.gloser || {})) tilfoej(ord).betydning = String(bet);
    for (const [da, sj] of Object.entries(data.oversaet || {})) {
      const s = norm(sj), d = norm(da);
      if (!s || s === d || s.startsWith("æ ")) continue; // bøjninger som "æ kåe" vises under grundformen
      const o = tilfoej(s);
      if (!o.dansk.includes(d)) o.dansk.push(d);
    }
    opslag = [...efterOrd.values()].sort((a, b) => sorter(a.ord, b.ord));
    for (const o of opslag) for (const d of o.dansk) {
      if (!efterDansk.has(d)) efterDansk.set(d, []);
      efterDansk.get(d).push(o);
    }
    $("antal").textContent = `Ordbogen rumme ${opslag.length.toLocaleString("da-DK")} opslag.`;
    $("antalOversaet").textContent = Object.keys(data.oversaet || {}).length.toLocaleString("da-DK");
  }

  function betydninger(o) {
    if (o.betydning) {
      const dele = o.betydning.split(/\s*\d\)\s*/).map(s => s.trim()).filter(Boolean);
      return dele.length ? dele : [o.betydning];
    }
    return o.dansk.length ? [o.dansk.join(", ")] : [];
  }

  /* ---------- Visning af ét opslag ---------- */
  function opslagHTML(o, q = "") {
    const bet = o.betydning ? betydninger(o) : [];
    const betTekst = norm(o.betydning);
    const dansk = o.betydning ? o.dansk.filter(d => !betTekst.includes(d)) : o.dansk;
    return `
      <li class="opslag" id="${slug(o.ord)}">
        <div class="opslag-top">
          <h2 class="opslagsord">${fremhaev(o.ord, q)}</h2><span class="ordklasse">synnejysk</span>
          <div class="felter">
            ${dansk.length ? `<div class="felt-række"><span class="mærke">Rigsdansk</span><span class="vaerdi">${dansk.map(d => fremhaev(d, q)).join(", ")}</span></div>` : ""}
          </div>
        </div>
        ${bet.length ? `<div class="sektion"><h2>Betydning${bet.length > 1 ? "er" : ""}</h2><ol class="betydninger">${bet.map(b => `<li>${fremhaev(b, q)}</li>`).join("")}</ol></div>` : ""}
        <div class="handl">
          <a class="lille-knap mojn" href="${mojnLink("Hvad betyder " + o.ord + "?")}" target="_blank" rel="noopener"><img src="${MOJN_IKON}" alt="">Snak mæ MojnBot om "${esc(o.ord)}"</a>
          <button type="button" class="lille-knap" data-del="${esc(o.ord)}">Del</button>
          <button type="button" class="lille-knap" data-ret="${esc(o.ord)}">Ret elle foreslå</button>
        </div>
      </li>`;
  }

  function vis(liste_, q, overskrift) {
    status.textContent = overskrift;
    chips.innerHTML = liste_.length > 1 && liste_.length <= 40
      ? liste_.map(o => `<a href="#${slug(o.ord)}">${esc(o.ord)} <i>${esc((o.dansk[0] || betydninger(o)[0] || "").slice(0, 30))}</i></a>`).join("")
      : "";
    liste.innerHTML = liste_.slice(0, 80).map(o => opslagHTML(o, q)).join("");
    if (liste_.length > 80) liste.insertAdjacentHTML("beforeend", `<p class="note">Viser de føeste 80. Søg mere præcist for å finne resten.</p>`);
  }

  /* ---------- Søgning ---------- */
  function soegEfter(raa) {
    const q = norm(raa);
    document.querySelectorAll(".bogstaver button").forEach(b => b.classList.remove("valgt"));
    if (!q) return tilfaeldige();
    const point = o => {
      if (o.ord === q) return 0;
      if (o.dansk.includes(q)) return 1;
      if (o.ord.startsWith(q)) return 2;
      if (o.dansk.some(d => d.startsWith(q))) return 3;
      if (o.ord.includes(q)) return 4;
      if (o.dansk.some(d => d.includes(q))) return 5;
      if (norm(o.betydning).includes(q)) return 6;
      return 99;
    };
    const fund = opslag.map(o => [point(o), o]).filter(([p]) => p < 99)
      .sort((a, b) => a[0] - b[0] || a[1].ord.length - b[1].ord.length || sorter(a[1].ord, b[1].ord)).map(([, o]) => o);
    if (!fund.length) {
      status.textContent = "Ingen resultater";
      chips.innerHTML = "";
      liste.innerHTML = `<li class="opslag"><div class="opslag-top"><h2 class="opslagsord">${esc(raa)}</h2>
        <div class="felter"><p>Det oe kende vi it endnu. Kende do det? Så hjælp wos mæ å skriw det ind.</p></div></div>
        <div class="handl"><button type="button" class="lille-knap" data-ret="${esc(raa)}">Foreslå "${esc(raa)}"</button>
        <a class="lille-knap mojn" href="${mojnLink("Hvad betyder " + raa + "?")}" target="_blank" rel="noopener"><img src="${MOJN_IKON}" alt="">Spøe MojnBot</a></div></li>`;
      return;
    }
    vis(fund, q, `${fund.length} resultat${fund.length === 1 ? "" : "er"}`);
  }

  function tilfaeldige() {
    const pulje = [...opslag].filter(o => o.betydning);
    for (let i = pulje.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pulje[i], pulje[j]] = [pulje[j], pulje[i]]; }
    vis(pulje.slice(0, 6), "", "Tilfældige oe fra ordbogen");
  }

  /* ---------- A–Å ---------- */
  function bygBogstaver() {
    const el = $("bogstaver");
    for (const b of ALFABET) {
      const knap = document.createElement("button");
      knap.type = "button"; knap.textContent = b;
      const antal = opslag.filter(o => o.ord.startsWith(b)).length;
      knap.disabled = !antal; knap.title = `${antal} oe`;
      knap.addEventListener("click", () => {
        soeg.value = "";
        document.querySelectorAll(".bogstaver button").forEach(x => x.classList.toggle("valgt", x === knap));
        const fund = opslag.filter(o => o.ord.startsWith(b));
        vis(fund, "", `${fund.length} oe på ${b.toUpperCase()}`);
        chips.innerHTML = fund.map(o => `<a href="#${slug(o.ord)}">${esc(o.ord)}</a>`).join("");
      });
      el.appendChild(knap);
    }
    const bland = document.createElement("button");
    bland.type = "button"; bland.className = "bland"; bland.textContent = "🎲 Tilfældige";
    bland.addEventListener("click", () => { soeg.value = ""; soegEfter(""); });
    el.appendChild(bland);
  }

  /* ---------- Dagens oe (samme som i MojnBot) ---------- */
  function dagensOrd() {
    const UDEN = new Set(["mojn", "nau", "lich", "hæ", "goj", "meje", "ålle", "hee", "jem", "wo", "vå", "gek", "soj", "daw", "jen", "tow", "trej", "fie", "syw", "ååt", "tyyw", "klok", "ring", "pråblem", "put", "pot", "bull", "kjø", "wie", "svat", "røj", "biel", "boch", "moe", "fae", "broe", "duels"]);
    const ord = Object.keys(data.gloser || {}).filter(k => k.length > 3 && !UDEN.has(k) && k === k.toLowerCase() && !/[\/(]/.test(k)).sort();
    if (!ord.length) return;
    const dato = new Date().toLocaleDateString("sv-SE");
    let h = 0; for (const ch of dato) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const o = efterOrd.get(norm(ord[h % ord.length]));
    if (!o) return;
    $("dagens").innerHTML = `<h2 class="opslagsord">${esc(o.ord)}</h2><span class="ordklasse">${esc(betydninger(o).join("; "))}</span>`;
    $("dagens").onclick = () => { visFane("ordbog"); soeg.value = o.ord; soegEfter(o.ord); };
    $("dagensKort").hidden = false;
  }

  /* ---------- Del og ret ---------- */
  document.addEventListener("click", async e => {
    const del = e.target.closest("[data-del]");
    if (del) {
      const ord = del.dataset.del;
      const url = location.origin + location.pathname + "#oe/" + encodeURIComponent(ord);
      try {
        if (navigator.share) { await navigator.share({ title: `${ord} – Æ Synnejysk Ordbog`, url }); return; }
      } catch (err) { if (err.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(url); toast("Linket æ kopieret"); } catch (_) { prompt("Kopiér linket:", url); }
      return;
    }
    const ret = e.target.closest("[data-ret]");
    if (ret) {
      const ord = ret.dataset.ret;
      const forslag = prompt(`Hvad betyder "${ord}", elle hvordan skal det staves? Skriv det her, så kigger vi på det.`);
      if (!forslag || !forslag.trim()) return;
      fetch(WORKER + "/feedback", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ bruger: "[ORDBOG] " + ord, svar: forslag.trim().slice(0, 1000), kilde: "ordbog", sprog: navigator.language })
      }).catch(() => {});
      toast("Mange tak! Vi kigge på det.");
    }
  });

  /* ---------- Øwersæt ---------- */
  const fra = $("fra"), til = $("til"), ordForOrd = $("ordForOrd");
  let retning = "da";
  const EKSEMPLER = [
    "Jeg vil gerne have en kop kaffe og et stykke kage",
    "Hvad laver du i weekenden?",
    "Kan du ikke lige hjælpe mig med at bære sofaen?",
    "Det regner, så vi bliver hjemme og ser fjernsyn",
    "Jeg har lige spist morgenmad og nu er jeg mæt",
    "Hvornår kommer du hjem til aftensmad?",
    "Tag den med ro, der er ingen grund til at skynde sig"
  ];
  const ORD_RE = /[\p{L}']+/gu;

  function forklaring(ord) {
    const o = efterOrd.get(norm(ord));
    if (!o) return null;
    const b = betydninger(o)[0] || "";
    return b.split(/[,;(]| \/ /)[0].trim() || null;
  }

  function oversaet() {
    const t = fra.value;
    ordForOrd.innerHTML = "";
    if (!t.trim()) { til.textContent = ""; return; }
    if (retning === "da") {
      til.textContent = typeof Oversaetter !== "undefined" ? Oversaetter.efterbehandl(Oversaetter.oversaet(t)) : t;
      const sete = new Set();
      for (const w of t.match(ORD_RE) || []) {
        const d = norm(w), s = data.oversaet[d];
        if (!s || norm(s) === d || sete.has(d)) continue;
        sete.add(d);
        const grund = norm(s).replace(/^æ /, "");
        ordForOrd.insertAdjacentHTML("beforeend", `<a href="#oe/${encodeURIComponent(grund)}">${esc(d)} → <b>${esc(s)}</b></a>`);
      }
      $("spoergMojn").href = mojnLink(til.textContent);
    } else {
      const ud = t.replace(ORD_RE, w => {
        const f = forklaring(w);
        return f ? (w[0] === w[0].toUpperCase() ? f[0].toUpperCase() + f.slice(1) : f) : w;
      });
      til.textContent = ud;
      const sete = new Set();
      for (const w of t.match(ORD_RE) || []) {
        const k = norm(w), f = forklaring(w);
        if (!f || sete.has(k) || f === k) continue;
        sete.add(k);
        ordForOrd.insertAdjacentHTML("beforeend", `<a href="#oe/${encodeURIComponent(k)}"><b>${esc(k)}</b> = ${esc(f)}</a>`);
      }
      $("spoergMojn").href = mojnLink(t);
    }
  }
  fra.addEventListener("input", oversaet);
  document.querySelectorAll("[data-retning]").forEach(b => b.addEventListener("click", () => {
    retning = b.dataset.retning;
    document.querySelectorAll("[data-retning]").forEach(x => x.classList.toggle("valgt", x === b));
    $("fraLabel").textContent = retning === "da" ? "Rigsdansk" : "Synnejysk";
    $("tilLabel").textContent = retning === "da" ? "Synnejysk" : "Rigsdansk (cirka)";
    fra.placeholder = retning === "da" ? "Jeg vil gerne have en kop kaffe og et stykke kage" : "Æ hæ spist dave å nå æ æ sat";
    if (til.textContent) fra.value = til.textContent;
    oversaet();
  }));
  $("eksempel").addEventListener("click", () => {
    fra.value = retning === "da" ? EKSEMPLER[Math.floor(Math.random() * EKSEMPLER.length)]
      : ["Æ hæ spist dave å nå æ æ sat", "Vinne kommer do jem tæ naer?", "Høg dæ, æ ska ha æ kåe"][Math.floor(Math.random() * 3)];
    oversaet();
  });
  $("kopier").addEventListener("click", async () => {
    if (!til.textContent) return;
    try { await navigator.clipboard.writeText(til.textContent); toast("Kopieret!"); } catch (_) {}
  });

  /* ---------- Faner og links (#oversaet, #oe/kåe) ---------- */
  function visFane(navn) {
    $("fane-ordbog").hidden = navn !== "ordbog";
    $("fane-oversaet").hidden = navn !== "oversaet";
    document.querySelectorAll("[data-fane]").forEach(a => a.classList.toggle("aktiv", a.dataset.fane === navn));
  }
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h === "oversaet") { visFane("oversaet"); fra.focus(); return; }
    if (h.startsWith("oe/")) {
      visFane("ordbog");
      const ord = h.slice(3);
      soeg.value = ord; soegEfter(ord);
      const el = document.getElementById(slug(ord));
      if (el) { el.classList.add("fremhaev"); el.scrollIntoView({ block: "start" }); }
      return;
    }
    if (h.startsWith("oe-")) return; // anker til et opslag på siden
    visFane("ordbog");
  }
  window.addEventListener("hashchange", route);

  let soegTimer;
  soeg.addEventListener("input", () => {
    clearTimeout(soegTimer);
    soegTimer = setTimeout(() => { visFane("ordbog"); soegEfter(soeg.value); }, 120);
  });
  $("soegForm").addEventListener("submit", e => { e.preventDefault(); visFane("ordbog"); soegEfter(soeg.value); soeg.blur(); });

  /* ---------- Start ---------- */
  (async () => {
    status.textContent = "Henter æ oe…";
    try {
      data = await (await fetch(DATA_URL, { cache: "no-cache" })).json();
    } catch (e) {
      status.textContent = "Kunne it hente ordbogen. Præw igen om lidt.";
      return;
    }
    if (typeof Oversaetter !== "undefined") Oversaetter.setOrdbog(data);
    byg();
    bygBogstaver();
    dagensOrd();
    tilfaeldige();
    route();
  })();
})();
