/* Sønderjysk Ordbog
   Data og oversætter hentes direkte fra MojnBot, så begge sider altid bruger samme oe. */
(() => {
  const MOJNBOT = "https://folmerfestersen.github.io/MojnBot/";
  const DATA_URL = MOJNBOT + "data/ordbog.json";
  const WORKER = "https://mojnbot.folmerfestersen.workers.dev";
  // Databasen bag admin-dashboardet (Supabase). Nøglen (publishable/anon) er offentlig og må kun læse ordbogen,
  // sende forslag og tælle besøg. Er felterne tomme, bruges Cloudflare-workeren som før.
  const DB_URL = "https://dwpjsxfyigthwjjvcnlt.supabase.co";
  const DB_KEY = "sb_publishable_tJ9HX5wMCWvPJI0vR-3vCg_5R7ExdxT";
  const db = (sti, body) => fetch(DB_URL + "/rest/v1/" + sti, {
    method: "POST", keepalive: true,
    headers: { apikey: DB_KEY, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(body || {})
  });

  const $ = id => document.getElementById(id);
  const soeg = $("soeg"), liste = $("liste"), status = $("status"), chips = $("chips");

  /* ---------- Sprog: synnejysk eller rigsdansk ---------- */
  const TXT = {
    fane_oversaet: ["Æwersæt", "Oversæt"],
    fane_om: ["Om æ sproch", "Om sproget"],
    intro: ["Æ ordboch samle æ oe, vi bruge synnen for æ Kongeå. Slå op å synnejysk elle rigsdansk, elle æwersæt en hel sætning.", "Ordbogen samler de ord, vi bruger syd for Kongeåen. Slå op på sønderjysk eller rigsdansk, eller oversæt en hel sætning."],
    soeg_ph: [() => `Finn et oe, fx ${phEks[0]}, ${phEks[1]} elle ${phEks[2]}`, () => `Find et ord, fx ${phEks[0]}, ${phEks[1]} eller ${phEks[2]}`],
    soeg_aria: ["Søg i æ ordboch", "Søg i ordbogen"],
    dagens: ["Æ oe i daw", "Dagens ord"],
    bla: ["Bla i æ ordboch", "Bladr i ordbogen"],
    ov_intro: ["Skriw en sætning, så æwersætte vi den mæ det samme. Det sker her å æ side, uden AI.", "Skriv en sætning, så oversætter vi den med det samme. Det sker her på siden, uden AI."],
    retning_da: ["Rigsdansk → Synnejysk", "Rigsdansk → Sønderjysk"],
    retning_sj: ["Synnejysk → Rigsdansk", "Sønderjysk → Rigsdansk"],
    ov_note1: ["Æ æwersætter kende ca.", "Oversætteren kender ca."],
    ov_note2: ["oe å bruge synnejyske regler som \"æ\" foran i stedet for -en/-et. Den æ it perfekt, så brug den mæ et gran salt.", "ord og bruger sønderjyske regler som \"æ\" foran i stedet for -en/-et. Den er ikke perfekt, så brug den med et gran salt."],
    lyt: ["Lyt å løjs meje", "Lyt og læs mere"],
    titel: ["Sønderjysk Ordbog – slå synnejyske oe op å æwersæt", "Sønderjysk Ordbog – slå sønderjyske ord op og oversæt"],
    antal: [n => `Æ ordboch hæ ${n} opslag.`, n => `Ordbogen har ${n} opslag.`],
    lbl_sj: ["Synnejysk", "Sønderjysk"],
    del: ["Del", "Del"],
    ret: ["Ret elle foreslå", "Ret eller foreslå"],
    tebach: ["← Tebach tæ æ ordboch", "← Tilbage til ordbogen"],
    viser80: ["Viser æ føeste 80. Søg meje præcist for å finne resten.", "Viser de første 80. Søg mere præcist for at finde resten."],
    ukendt: ["Det oe kende vi it endnu. Kende do det? Så hjælp wos mæ å skriw det ind.", "Det ord kender vi ikke endnu. Kender du det? Så hjælp os med at skrive det ind."],
    tilfaeldige: ["Tilfældige oe fra æ ordboch", "Tilfældige ord fra ordbogen"],
    paa: [(n, b) => `${n} oe å ${b}`, (n, b) => `${n} ord på ${b}`],
    oe: [n => `${n} oe`, n => `${n} ord`],
    tak: ["Mange tak! Vi kikke å det.", "Mange tak! Vi kigger på det."],
    link_kop: ["Æ link æ kopieret", "Linket er kopieret"],
    tekst_kop: ["Æ tekst æ kopieret!", "Teksten er kopieret!"],
    henter: ["Henter æ oe…", "Henter ordene…"],
    nyt_knap: ["＋ Foreslå et oe", "＋ Foreslå et ord"],
    f_ord: ["Æ oe å synnejysk", "Ordet på sønderjysk"],
    f_bet: ["Hva betye det å rigsdansk?", "Hvad betyder det på rigsdansk?"],
    f_stav: ["Anne måe å stav det (valgfrit)", "Andre måder at stave det på (valgfrit)"],
    f_eks: ["En sætning mæ æ oe (valgfrit)", "En sætning med ordet (valgfrit)"],
    f_eks_da: ["Æ samme sætning å rigsdansk (valgfrit)", "Samme sætning på rigsdansk (valgfrit)"],
    f_egn: ["Wo saje man det sådan? (valgfrit)", "Hvor siger man det sådan? (valgfrit)"],
    f_egn_ph: ["Fx Als, Haderslev-egnen elle Tønder", "Fx Als, Haderslev-egnen eller Tønder"],
    f_kom: ["Nau andet? (valgfrit)", "Andet? (valgfrit)"],
    f_annuller: ["Fortryd", "Fortryd"],
    f_send: ["Send", "Send"],
    f_titel_nyt: ["Foreslå et oe", "Foreslå et ord"],
    f_titel_ret: [w => `Ret elle foreslå: ${w}`, w => `Ret eller foreslå: ${w}`],
    f_intro_nyt: ["Mangle der et oe? Skriw det hee, så kikke vi å det, før det kommer i æ ordboch.", "Mangler der et ord? Skriv det her, så kigger vi på det, før det kommer i ordbogen."],
    f_intro_ret: ["Skriw kun det, der ska rettes elle tilføjes, fx en anne stavemåe.", "Skriv kun det, der skal rettes eller tilføjes, fx en anden stavemåde."],
    f_mangler_ord: ["Skriw æ oe å synnejysk.", "Skriv ordet på sønderjysk."],
    f_mangler_bet: ["Skriw, hva æ oe betye.", "Skriv, hvad ordet betyder."],
    f_mangler_nau: ["Skriw nau, der ska rettes.", "Skriv noget, der skal rettes."],
    f_fejl: ["Det gek it å sænd. Prøw igen om lidt.", "Det lykkedes ikke at sende. Prøv igen om lidt."],
    egn: ["Wo saje man det", "Hvor siger man det"],
    soeg_igen: ["Finn anne oe", "Find andre ord"],
    laes_mere: ["Løjs meje om æ oe →", "Læs mere om ordet →"],
    skrives: ["Skrives også", "Skrives også"],
    bund_af: ["Æ ordboch æ lavet a Mikkel Folmer Festersen å Tobias Lindhardt Jensen.", "Ordbogen er lavet af Mikkel Folmer Festersen og Tobias Lindhardt Jensen."],
    bund_note: ["Ingen cookies å ingen sporing. Vi tælle kun besøg å opslag, uden å vide, hvem do æ.", "Ingen cookies og ingen sporing. Vi tæller kun besøg og opslag uden at vide, hvem du er."],
    fejl: ["Ku it hent æ ordboch. Prøw igen om lidt.", "Kunne ikke hente ordbogen. Prøv igen om lidt."]
  };
  let sprog = "sj";
  try { if (localStorage.getItem("ordbog-sprog") === "da") sprog = "da"; } catch (_) {}
  const t = (k, ...a) => { const v = TXT[k][sprog === "da" ? 1 : 0]; return typeof v === "function" ? v(...a) : v; };
  function anvendSprog() {
    document.querySelectorAll("[data-t]").forEach(el => { el.textContent = t(el.dataset.t); });
    document.querySelectorAll("[data-t-ph]").forEach(el => { el.placeholder = t(el.dataset.tPh); });
    document.querySelectorAll("[data-t-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.tAria)); });
    document.querySelectorAll("[data-t-title]").forEach(el => { el.title = t(el.dataset.tTitle); });
    const valg = document.querySelector(".sprogvalg");
    if (valg) {
      valg.classList.toggle("da", sprog === "da");
      valg.querySelectorAll("[data-sprog]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.sprog === sprog)));
    }
  }
  let data = { oversaet: {}, gloser: {} };
  let opslag = [];            // [{ ord, betydning, dansk: [] }]
  let phEks = ["dave", "kåe", "trillebør"]; // eksempler i søgefeltet; skiftes ud med tilfældige oe, når ordbogen er hentet
  const efterOrd = new Map(); // synnejysk oe -> opslag
  const efterDansk = new Map(); // dansk oe -> [opslag]
  const efterVariant = new Map(); // stavevariant -> opslag
  const find = ord => efterOrd.get(norm(ord)) || efterVariant.get(norm(ord));

  const KLASSER = { sb: "substantiv", vb: "verbum", adj: "adjektiv", adv: "adverbium", pron: "pronomen", "præp": "præposition",
    konj: "konjunktion", talord: "talord", udbrud: "udråbsord", egennavn: "egennavn", udtryk: "udtryk" };

  /* ---------- Hjælpere ---------- */
  const norm = s => String(s || "").toLowerCase().trim();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const slug = s => "oe-" + encodeURIComponent(norm(s)).replace(/%/g, "_");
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

  /* ---------- Eksempler i søgefeltet: to synnejyske oe og ét rigsdansk ---------- */
  function vaelgSoegEksempler() {
    const tilf = a => a[Math.floor(Math.random() * a.length)];
    const indhold = o => ["substantiv", "verbum", "adjektiv"].includes(o.klasse);
    const sj = opslag.filter(o => !o.navn && o.betydning && indhold(o) && /^[a-zæøåü]{3,9}$/.test(o.ord) && !efterDansk.has(o.ord));
    const da = [...efterDansk.keys()].filter(d => /^[a-zæøå]{4,11}$/.test(d) && !efterOrd.has(d) && efterDansk.get(d).some(o => o.klasse === "substantiv"));
    if (sj.length < 2 || !da.length) return;
    const a = tilf(sj); let b = tilf(sj);
    for (let i = 0; b === a && i < 10; i++) b = tilf(sj);
    if (a === b) return;
    phEks = [a.ord, b.ord, tilf(da)];
    soeg.placeholder = t("soeg_ph");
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
    const det = data.detaljer || {};
    for (const o of efterOrd.values()) {
      const d = det[o.ord] || {};
      o.klasse = KLASSER[d.k] || d.k || "";
      o.navn = d.k === "egennavn";
      o.vis = o.navn ? stort(o.ord) : o.ord;
      o.eks = d.e || ""; o.eksDa = d.d || "";
      o.egn = d.eg || "";
      o.kilde = d.s && data.kilder && data.kilder[d.s] ? data.kilder[d.s] : null;
      o.varianter = (d.v || []).map(norm).filter(v => v && v !== o.ord);
    }
    for (const o of efterOrd.values()) for (const v of o.varianter) if (!efterOrd.has(v) && !efterVariant.has(v)) efterVariant.set(v, o);
    opslag = [...efterOrd.values()].sort((a, b) => sorter(a.ord, b.ord));
    opslag.forEach((o, i) => { o.i = i; });
    // Synonymer: andre oe med samme rigsdanske betydning
    const noegler = o => new Set([...o.dansk, ...betydninger(o).flatMap(b => b.replace(/\([^)]*\)/g, "").split(/,| \/ |\. /)).map(norm)].filter(x => x && x.length > 1 && x.length < 30));
    const efterNoegle = new Map();
    for (const o of opslag) { o._n = noegler(o); for (const k of o._n) { if (!efterNoegle.has(k)) efterNoegle.set(k, new Set()); efterNoegle.get(k).add(o); } }
    for (const o of opslag) {
      const syn = new Set();
      for (const k of o._n) for (const x of efterNoegle.get(k)) if (x !== o) syn.add(x);
      o.synonymer = [...syn].filter(x => (x.klasse === o.klasse || !x.klasse || !o.klasse) && !o.varianter.includes(x.ord)).slice(0, 8);
    }
    for (const o of opslag) for (const d of o.dansk) {
      if (!efterDansk.has(d)) efterDansk.set(d, []);
      efterDansk.get(d).push(o);
    }
    vaelgSoegEksempler();
    $("antal").textContent = t("antal", opslag.length.toLocaleString("da-DK"));
    $("antalOversaet").textContent = Object.keys(data.oversaet || {}).length.toLocaleString("da-DK");
  }

  function betydninger(o) {
    if (o.betydning) {
      const dele = o.betydning.split(/\s*\d\)\s*/).map(s => s.trim()).filter(Boolean);
      return dele.length ? dele : [o.betydning];
    }
    return o.dansk.length ? [o.dansk.join(", ")] : [];
  }

  /* ---------- Kort opslag i listen ---------- */
  const stort = t => t.split(/(\s+|-)/).map(x => x.charAt(0).toUpperCase() + x.slice(1)).join("");
  const ordLink = o => "#oe/" + encodeURIComponent(o.ord);
  function opslagHTML(o, q = "") {
    const bet = betydninger(o);
    return `
      <li class="opslag kompakt" id="${slug(o.ord)}">
        <a class="opslag-link" href="${ordLink(o)}">
          <span class="opslagsord lille">${o.navn ? esc(o.vis) : fremhaev(o.ord, q)}</span>
          ${o.varianter.length ? `<span class="varianter">(${o.varianter.slice(0, 3).map(v => o.navn ? esc(stort(v)) : fremhaev(v, q)).join(", ")})</span>` : ""}
          ${o.klasse ? `<span class="ordklasse">${esc(o.klasse)}</span>` : ""}
          <span class="kort-bet">${fremhaev(bet.join("; "), q)}</span>
        </a>
      </li>`;
  }

  /* ---------- Ordside (som en artikel i Den Danske Ordbog) ---------- */
  const artikel = $("artikel");
  // Når man står på et oe, forsvinder det blå felt i toppen, og søgefeltet flytter ned under opslaget
  const soegForm = $("soegForm"), soegHjem = soegForm.parentNode;
  function placerSoeg() {
    const paaOe = !artikel.hidden && !$("fane-ordbog").hidden;
    document.body.classList.toggle("paa-oe", paaOe);
    const maal = paaOe ? $("soegBund") : soegHjem;
    $("soegBund").hidden = !paaOe;
    if (soegForm.parentNode === maal) return;
    const fokus = document.activeElement === soeg;
    if (paaOe) maal.append(soegForm); else soegHjem.insertBefore(soegForm, $("foreslaaNyt"));
    if (fokus) { soeg.focus(); const n = soeg.value.length; try { soeg.setSelectionRange(n, n); } catch (_) {} }
  }
  function visArtikel(o) {
    const bet = o.betydning ? betydninger(o) : (o.dansk.length ? [o.dansk.join(", ")] : []);
    const betTekst = norm(o.betydning);
    const dansk = o.betydning ? o.dansk.filter(d => !betTekst.includes(d)) : [];
    const naer = opslag.slice(Math.max(0, o.i - 4), o.i + 5).filter(x => x !== o);
    artikel.innerHTML = `
      <div class="opslag">
        <div class="opslag-top">
          <h1 class="opslagsord">${esc(o.vis)}</h1>${o.klasse ? `<span class="ordklasse">${esc(o.klasse)}</span>` : ""}
          <div class="felter">
            ${o.varianter.length ? `<div class="felt-række"><span class="mærke">Skrives også</span><span class="vaerdi">${o.varianter.map(v => efterOrd.has(v) ? `<a href="#oe/${encodeURIComponent(v)}">${esc(o.navn ? stort(v) : v)}</a>` : `<i>${esc(o.navn ? stort(v) : v)}</i>`).join(", ")}</span></div>` : ""}
            ${o.egn ? `<div class="felt-række"><span class="mærke">${t("egn")}</span><span class="vaerdi">${esc(o.egn)}</span></div>` : ""}
            ${dansk.length ? `<div class="felt-række"><span class="mærke">Også</span><span class="vaerdi">${dansk.map(esc).join(", ")}</span></div>` : ""}
            ${o.synonymer.length ? `<div class="felt-række"><span class="mærke">Synonymer</span><span class="vaerdi">${o.synonymer.map(x => `<a href="${ordLink(x)}">${esc(x.ord)}</a>`).join(", ")}</span></div>` : ""}
          </div>
        </div>
        ${bet.length ? `<div class="sektion"><h2>Betydning${bet.length > 1 ? "er" : ""}</h2><ol class="betydninger">${bet.map(b => `<li>${esc(b)}</li>`).join("")}</ol></div>` : ""}
        ${o.eks ? `<div class="sektion"><h2>Eksempel</h2><p class="eksempel">${esc(o.eks)}</p><p class="eksempel-da">${esc(o.eksDa)}</p></div>` : ""}
        ${o.kilde ? `<div class="sektion"><h2>Kilde</h2><p class="kilde-tekst">${o.kilde.u ? `<a href="${esc(o.kilde.u)}" target="_blank" rel="noopener">${esc(o.kilde.t)}</a>` : esc(o.kilde.t)}</p></div>` : ""}
        <div class="sektion"><h2>Ord i nærheden</h2><div class="chips">${naer.map(x => `<a href="${ordLink(x)}">${esc(x.ord)}</a>`).join("")}</div></div>
        <div class="handl">
          <button type="button" class="lille-knap" data-del="${esc(o.ord)}">${t("del")}</button>
          <button type="button" class="lille-knap" data-ret="${esc(o.ord)}">${t("ret")}</button>
          <a class="lille-knap" href="#ordbog">${t("tebach")}</a>
        </div>
      </div>`;
    artikel.hidden = false;
    $("dagensKort").hidden = true; $("bogstavKort").hidden = true;
    status.textContent = ""; chips.innerHTML = ""; liste.innerHTML = "";
    document.title = `${o.vis} – Sønderjysk Ordbog`;
    placerSoeg();
    window.scrollTo(0, 0);
  }
  function skjulArtikel() {
    if (artikel.hidden) return;
    artikel.hidden = true; $("bogstavKort").hidden = false;
    if ($("dagens").innerHTML) $("dagensKort").hidden = false;
    document.title = t("titel");
    placerSoeg();
    window.scrollTo(0, 0);
  }

  function vis(liste_, q, overskrift) {
    skjulArtikel();
    status.textContent = overskrift;
    chips.innerHTML = liste_.length > 1 && liste_.length <= 40
      ? liste_.map(o => `<a href="${ordLink(o)}">${esc(o.vis)} <i>${esc(((o.navn ? betydninger(o)[0] : o.dansk[0]) || betydninger(o)[0] || "").slice(0, 30))}</i></a>`).join("")
      : "";
    liste.innerHTML = liste_.slice(0, 80).map(o => opslagHTML(o, q)).join("");
    if (liste_.length > 80) liste.insertAdjacentHTML("beforeend", `<p class="note">${t("viser80")}</p>`);
  }

  /* ---------- Søgning ---------- */
  function soegEfter(raa) {
    const q = norm(raa);
    document.querySelectorAll(".bogstaver button").forEach(b => b.classList.remove("valgt"));
    if (!q) return tilfaeldige();
    const point = o => {
      if (o.ord === q || o.varianter.includes(q)) return 0;
      if (o.dansk.includes(q)) return 1;
      if (o.ord.startsWith(q) || o.varianter.some(v => v.startsWith(q))) return 2;
      if (o.dansk.some(d => d.startsWith(q))) return 3;
      if (o.ord.includes(q) || o.varianter.some(v => v.includes(q))) return 4;
      if (o.dansk.some(d => d.includes(q))) return 5;
      if (norm(o.betydning).includes(q)) return 6;
      return 99;
    };
    const fund = opslag.map(o => [point(o), o]).filter(([p]) => p < 99)
      .sort((a, b) => a[0] - b[0] || a[1].ord.length - b[1].ord.length || sorter(a[1].ord, b[1].ord)).map(([, o]) => o);
    if (!fund.length) {
      skjulArtikel();
      status.textContent = "Ingen resultater";
      chips.innerHTML = "";
      liste.innerHTML = `<li class="opslag"><div class="opslag-top"><h2 class="opslagsord">${esc(raa)}</h2>
        <div class="felter"><p>${t("ukendt")}</p></div></div>
        <div class="handl"><button type="button" class="lille-knap" data-ret="${esc(raa)}">Foreslå "${esc(raa)}"</button></div></li>`;
      return;
    }
    vis(fund, q, `${fund.length} resultat${fund.length === 1 ? "" : "er"}`);
  }

  function tilfaeldige() {
    const pulje = [...opslag].filter(o => o.betydning);
    for (let i = pulje.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pulje[i], pulje[j]] = [pulje[j], pulje[i]]; }
    vis(pulje.slice(0, 6), "", t("tilfaeldige"));
  }

  /* ---------- A–Å ---------- */
  function bygBogstaver() {
    const el = $("bogstaver"); el.innerHTML = "";
    for (const b of ALFABET) {
      const knap = document.createElement("button");
      knap.type = "button"; knap.textContent = b;
      const antal = opslag.filter(o => o.ord.startsWith(b)).length;
      knap.disabled = !antal; knap.title = t("oe", antal);
      knap.addEventListener("click", () => {
        soeg.value = "";
        document.querySelectorAll(".bogstaver button").forEach(x => x.classList.toggle("valgt", x === knap));
        const fund = opslag.filter(o => o.ord.startsWith(b));
        vis(fund, "", t("paa", fund.length, b.toUpperCase()));
        chips.innerHTML = "";
      });
      el.appendChild(knap);
    }
    const bland = document.createElement("button");
    bland.type = "button"; bland.className = "bland"; bland.textContent = "🎲 Tilfældige";
    bland.addEventListener("click", () => { soeg.value = ""; soegEfter(""); });
    el.appendChild(bland);
  }

  /* ---------- Dagens oe ----------
     Er der planlagt et oe i dashboardet til i dag, vises det. Ellers vælger databasen et tilfældigt, der holder hele dagen. */
  let dagensOe = null;
  async function dagensOrd() {
    if (DB_URL) {
      try {
        // Databasen afgør dagens oe (planlagt i dashboardet eller automatisk), så alle ser det samme
        const ctl = new AbortController(); const tid = setTimeout(() => ctl.abort(), 1500);
        const r = await fetch(`${DB_URL}/rest/v1/rpc/dagens_oe`, { headers: { apikey: DB_KEY }, signal: ctl.signal });
        clearTimeout(tid);
        const ord = r.ok ? await r.json() : null;
        const o = ord && find(ord);
        if (o) return visDagens(o);
      } catch (_) {}
    }
    autoDagensOrd();
  }
  function visDagens(o) {
    const bet = betydninger(o);
    $("dagens").innerHTML = `
      <a class="dagens-ord" href="${ordLink(o)}"><span class="opslagsord">${esc(o.vis)}</span>${o.klasse ? `<span class="ordklasse">${esc(o.klasse)}</span>` : ""}</a>
      ${bet.length > 1 ? `<ol class="betydninger">${bet.map(b => `<li>${esc(b)}</li>`).join("")}</ol>` : `<p class="dagens-bet">${esc(bet[0] || "")}</p>`}
      ${o.eks ? `<blockquote class="dagens-eks"><p class="eksempel">${esc(o.eks)}</p>${o.eksDa ? `<p class="eksempel-da">${esc(o.eksDa)}</p>` : ""}</blockquote>` : ""}
      ${o.varianter.length || o.egn ? `<div class="dagens-fakta">
        ${o.varianter.length ? `<span><b>${t("skrives")}</b> ${o.varianter.map(v => esc(o.navn ? stort(v) : v)).join(", ")}</span>` : ""}
        ${o.egn ? `<span><b>${t("egn")}</b> ${esc(o.egn)}</span>` : ""}
      </div>` : ""}
      <a class="dagens-mere" href="${ordLink(o)}">${t("laes_mere")}</a>`;
    dagensOe = o;
    if (artikel.hidden) $("dagensKort").hidden = false;
  }
  function autoDagensOrd() {
    const UDEN = new Set(["mojn", "nau", "lich", "hæ", "goj", "meje", "ålle", "hee", "jem", "wo", "vå", "gek", "soj", "daw", "jen", "tow", "trej", "fie", "syw", "ååt", "tyyw", "klok", "ring", "pråblem", "put", "pot", "bull", "kjø", "wie", "svat", "røj", "biel", "boch", "moe", "fae", "broe", "duels"]);
    const ord = Object.keys(data.gloser || {}).filter(k => k.length > 3 && !UDEN.has(k) && k === k.toLowerCase() && !/[\/(]/.test(k)).sort();
    if (!ord.length) return;
    // Reserve, hvis databasen ikke svarer: hvert ord får et lod pr. dag, og det laveste vinder
    const dato = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });
    const lod = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0; return h; };
    let bedst = null, min = Infinity;
    for (const k of ord) { const l = lod(dato + "|" + k); if (l < min) { min = l; bedst = k; } }
    const o = efterOrd.get(norm(bedst));
    if (o) visDagens(o);
  }

  /* ---------- Del og ret ---------- */
  document.addEventListener("click", async e => {
    const del = e.target.closest("[data-del]");
    if (del) {
      const ord = del.dataset.del;
      // På eget domæne deles den pæne adresse med ø i stedet for xn--…
      const base = location.hostname.endsWith("xn--snderjyskordbog-5tb.dk") ? "https://sønderjyskordbog.dk/" : location.origin + location.pathname;
      const url = base + "#oe/" + encodeURIComponent(ord);
      try {
        if (navigator.share) { await navigator.share({ title: `${ord} – Sønderjysk Ordbog`, url }); return; }
      } catch (err) { if (err.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(url); toast(t("link_kop")); } catch (_) { prompt("Kopiér linket:", url); }
      return;
    }
    const ret = e.target.closest("[data-ret]");
    if (ret) { const o = find(ret.dataset.ret); aabnForslag(o ? "ret" : "nyt", ret.dataset.ret, o ? { eks: o.eks, eksDa: o.eksDa } : null); }
  });

  /* ---------- Foreslå et oe / ret et opslag ---------- */
  const dlg = $("forslagDlg");
  let forslagMode = "nyt", forslagOrd = "", foerEks = "", foerEksDa = "";
  function aabnForslag(mode, ord = "", fyld = null) {
    forslagMode = mode; forslagOrd = ord;
    $("forslagTitel").textContent = mode === "ret" ? t("f_titel_ret", ord) : t("f_titel_nyt");
    $("forslagIntro").textContent = mode === "ret" ? t("f_intro_ret") : t("f_intro_nyt");
    ["fOrd", "fBet", "fStav", "fEks", "fEksDa", "fEgn", "fKom"].forEach(id => { $(id).value = ""; });
    $("fOrd").value = ord; $("fOrd").readOnly = mode === "ret";
    $("forslagFejl").textContent = "";
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    // Ved "Ret elle foreslå" står ordets eksempel (og den rigsdanske oversættelse) i felterne, så man kan rette direkte i dem
    foerEks = fyld ? fyld.eks || "" : ""; foerEksDa = fyld ? fyld.eksDa || "" : "";
    $("fEks").value = foerEks; $("fEksDa").value = foerEksDa;
    (mode === "ret" ? $("fBet") : (ord ? $("fBet") : $("fOrd"))).focus();
  }
  function lukForslag() { if (typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open"); }
  $("foreslaaBund").addEventListener("click", () => aabnForslag("nyt", ""));
  $("foreslaaNyt").addEventListener("click", () => aabnForslag("nyt", soeg.value.trim() && !find(soeg.value) ? norm(soeg.value) : ""));
  $("forslagAnnuller").addEventListener("click", lukForslag);
  $("forslagForm").addEventListener("submit", async e => {
    e.preventDefault();
    const v = id => $(id).value.trim();
    // Et uændret eksempel tæller ikke som en rettelse
    const eks = v("fEks") === foerEks.trim() ? "" : v("fEks");
    const eksDa = v("fEksDa") === foerEksDa.trim() ? "" : v("fEksDa");
    const ord = v("fOrd");
    if (!ord) { $("forslagFejl").textContent = t("f_mangler_ord"); return; }
    if (forslagMode === "nyt" && !v("fBet")) { $("forslagFejl").textContent = t("f_mangler_bet"); return; }
    const dele = [["Betydning", v("fBet")], ["Stavemåder", v("fStav")], ["Eksempel", eks], ["Eksempel på rigsdansk", eksDa], ["Egn", v("fEgn")], ["Kommentar", v("fKom")]]
      .filter(([, x]) => x).map(([n, x]) => `${n}: ${x}`);
    if (!dele.length) { $("forslagFejl").textContent = t("f_mangler_nau"); return; }
    if (DB_URL) {
      const knap = e.submitter || $("forslagForm").querySelector("[type=submit]");
      if (knap) knap.disabled = true;
      let ok = false;
      try {
        const r = await db("forslag", {
          type: forslagMode === "nyt" ? "nyt" : "ret", ord: ord.slice(0, 120),
          betydning: v("fBet").slice(0, 600) || null, stavemaader: v("fStav").slice(0, 300) || null,
          eksempel: eks.slice(0, 600) || null, ...(eksDa ? { eksempel_da: eksDa.slice(0, 600) } : {}), egn: v("fEgn").slice(0, 120) || null, kommentar: v("fKom").slice(0, 1500) || null
        });
        ok = r.ok;
      } catch (_) {}
      if (knap) knap.disabled = false;
      if (!ok) { $("forslagFejl").textContent = t("f_fejl"); return; }
    } else {
      fetch(WORKER + "/feedback", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ bruger: (forslagMode === "nyt" ? "[ORDBOG NYT] " : "[ORDBOG] ") + ord.slice(0, 80), svar: dele.join("\n").slice(0, 2000), kilde: "ordbog", sprog: navigator.language })
      }).catch(() => {});
    }
    lukForslag();
    toast(t("tak"));
  });

  /* ---------- Æwersæt ---------- */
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
    const o = find(ord);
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
    }
  }
  fra.addEventListener("input", oversaet);
  document.querySelectorAll("[data-retning]").forEach(b => b.addEventListener("click", () => {
    retning = b.dataset.retning;
    document.querySelectorAll("[data-retning]").forEach(x => x.classList.toggle("valgt", x === b));
    $("fraLabel").textContent = retning === "da" ? "Rigsdansk" : t("lbl_sj");
    $("tilLabel").textContent = retning === "da" ? t("lbl_sj") : "Rigsdansk (cirka)";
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
    try { await navigator.clipboard.writeText(til.textContent); toast(t("tekst_kop")); } catch (_) {}
  });

  /* ---------- Faner og links (#oversaet, #oe/kåe) ---------- */
  // Tæl hvilke oe der slås op (kun ordet og datoen gemmes)
  let sidstTalt = "";
  function taelOpslag(ord) {
    if (!DB_URL || location.protocol !== "https:" || ord === sidstTalt) return;
    sidstTalt = ord;
    try { db("rpc/tael_opslag", { p_ord: ord }).catch(() => {}); } catch (_) {}
  }
  function visFane(navn) {
    $("fane-ordbog").hidden = navn !== "ordbog";
    $("fane-oversaet").hidden = navn !== "oversaet";
    $("fane-om").hidden = navn !== "om";
    document.querySelectorAll("[data-fane]").forEach(a => a.classList.toggle("aktiv", a.dataset.fane === navn));
    placerSoeg();
  }
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h === "oversaet") { visFane("oversaet"); fra.focus(); return; }
    if (h === "om") { visFane("om"); window.scrollTo(0, 0); return; }
    if (h.startsWith("oe/")) {
      visFane("ordbog");
      const ord = norm(h.slice(3));
      const o = find(ord);
      if (o) { visArtikel(o); taelOpslag(o.ord); return; }
      soeg.value = ord; soegEfter(ord);
      return;
    }
    if (h.startsWith("oe-")) return; // anker til et opslag på siden
    visFane("ordbog");
    if (h === "ordbog" || !h) { skjulArtikel(); if (!liste.innerHTML) soegEfter(soeg.value); }
  }
  window.addEventListener("hashchange", route);

  document.querySelectorAll("[data-sprog]").forEach(b => b.addEventListener("click", () => {
    if (sprog === b.dataset.sprog) return;
    sprog = b.dataset.sprog;
    try { localStorage.setItem("ordbog-sprog", sprog); } catch (_) {}
    anvendSprog();
    $("fraLabel").textContent = retning === "da" ? "Rigsdansk" : t("lbl_sj");
    $("tilLabel").textContent = retning === "da" ? t("lbl_sj") : "Rigsdansk (cirka)";
    if (!opslag.length) return;
    $("antal").textContent = t("antal", opslag.length.toLocaleString("da-DK"));
    bygBogstaver();
    if (dagensOe) visDagens(dagensOe);
    const h = decodeURIComponent(location.hash.slice(1));
    if (h.startsWith("oe/")) route();
    else { document.title = t("titel"); if (soeg.value.trim()) soegEfter(soeg.value); else tilfaeldige(); }
  }));

  let soegTimer;
  soeg.addEventListener("input", () => {
    clearTimeout(soegTimer);
    soegTimer = setTimeout(() => { visFane("ordbog"); soegEfter(soeg.value); }, 120);
  });
  $("soegForm").addEventListener("submit", e => { e.preventDefault(); visFane("ordbog"); soegEfter(soeg.value); soeg.blur(); });

  /* ---------- Start ---------- */
  // Besøgstal: ét tal pr. dag hos workeren. Ingen cookies, intet om den besøgende.
  if (location.protocol === "https:") {
    try { (DB_URL ? db("rpc/tael_besog") : fetch(WORKER + "/tael", { method: "POST", keepalive: true })).catch(() => {}); } catch (_) {}
  }
  (async () => {
    anvendSprog();
    status.textContent = t("henter");
    try {
      data = await (await fetch(DATA_URL, { cache: "no-cache" })).json();
    } catch (e) {
      status.textContent = t("fejl");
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
