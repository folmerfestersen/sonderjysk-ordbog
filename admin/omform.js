// Omformer ordbog.json til rækker til databasen (bruges ved den første import).
// Rækkefølgen gemmes i nr-felterne, så eksporten bagefter giver samme rækkefølge.
export function tilRaekker(data) {
  const gloser = data.gloser || {}, detaljer = data.detaljer || {}, oversaet = data.oversaet || {}, kilder = data.kilder || {};
  const kilderUd = Object.entries(kilder).map(([noegle, k], i) => ({ noegle, titel: k.t || noegle, url: k.u || "", nr: i }));
  const ord = new Map();
  const ny = o => { if (!ord.has(o)) ord.set(o, { ord: o, betydning: null, klasse: null, eksempel: null, eksempel_da: null, varianter: [], egn: null, kilde: null, nr_g: null, nr_d: null }); return ord.get(o); };
  Object.entries(gloser).forEach(([o, b], i) => { const r = ny(o); r.betydning = String(b); r.nr_g = i; });
  Object.entries(detaljer).forEach(([o, d], i) => {
    const r = ny(o);
    r.klasse = d.k || null; r.eksempel = d.e || null; r.eksempel_da = d.d || null;
    r.varianter = Array.isArray(d.v) ? d.v.map(String) : []; r.egn = d.eg || null;
    r.kilde = d.s && kilder[d.s] ? d.s : null; r.nr_d = i;
  });
  // Sønderjyske ord, der kun findes som oversættelse, får også et (tomt) opslag, så de kan redigeres
  const kendt = new Set([...ord.keys()].map(o => o.toLowerCase().trim()));
  for (const [da, sj] of Object.entries(oversaet)) {
    const s = String(sj).toLowerCase().trim(), d = da.toLowerCase().trim();
    if (!s || s === d || s.startsWith("æ ") || kendt.has(s)) continue;
    kendt.add(s); ny(s);
  }
  const oversaetUd = Object.entries(oversaet).map(([da, sj], i) => ({ da, sj: String(sj), nr: i }));
  return { kilder: kilderUd, ord: [...ord.values()], oversaet: oversaetUd };
}
