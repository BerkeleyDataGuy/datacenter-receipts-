"use strict";
const $ = (id) => document.getElementById(id);
const nf = (n, d = 0) => n.toLocaleString("en-US", { maximumFractionDigits: d });
const ML_TO_MGAL = 0.264172; // megaliters -> million US gallons
const DASH = '<span class="na" title="Not found in the report text I read">&mdash;</span>';
const dash = (v, f) => (v == null ? DASH : f(v));

// Per-company readers: each company names its fields differently.
const READ = {
  "Google (Alphabet)": (c) => ({ short: "Google", twh: c.total_energy_mwh / 1e6, twhNote: "total energy", gal: c.water_consumption_million_gal }),
  "Meta": (c) => ({ short: "Meta", twh: c.electricity_mwh / 1e6, gal: c.water_consumption_megaliters * ML_TO_MGAL }),
  "Microsoft": (c) => ({ short: "Microsoft", twh: c.electricity_mwh / 1e6, gal: c.water_consumption_megaliters * ML_TO_MGAL }),
  "Amazon": (c) => ({ short: "Amazon", twh: null, gal: null }),
  "Apple": (c) => ({ short: "Apple", twh: c.electricity_mwh / 1e6, twhNote: "corporate facilities", gal: null }),
  "SpaceX and xAI (Musk)": () => ({ short: "SpaceX / xAI", twh: null, gal: null }),
  "Tesla (Musk)": (c) => ({ short: "Tesla", twh: c.electricity_mwh / 1e6, twhNote: "renewable + non-renewable", gal: null }),
};

// What each company published, judged from the documents we read. y=published, p=partial, n=not found
const MATRIX = {
  Google:    ["p", "y", "y", "n", "y"],
  Meta:      ["y", "y", "y", "y", "y"],
  Microsoft: ["y", "y", "y", "y", "y"],
  Amazon:    ["n", "p", "n", "n", "y"],
  Apple:     ["y", "p", "y", "y", "y"],
  "SpaceX / xAI": ["n", "n", "n", "n", "n"],
  Tesla:     ["y", "p", "y", "p", "p"],
};
const MATRIX_COLS = ["Total electricity", "Water use", "Location-based Scope 2", "Site-level data", "Claims 100% renewable"];
const LABEL = { y: "Published", p: "Partial", n: "Not found", u: "Not checked" };
const MATRIX_NOTE = {
  Google: "Total energy only, including fuel", Amazon: "Water is withdrawal only. Scope 2 is market-based only",
  Apple: "Water is a corporate-facility total, not data centers alone. Its 1,100 t market-based Scope 2 is steam, heating and cooling only",
  "SpaceX / xAI": "No sustainability report found",
  Tesla: "Water is manufacturing withdrawal only. Berlin site water. 100% renewable match at Berlin only, 28% at Texas",
};

function renderScore(list) {
  const rows = [`<div class="row head" role="row"><div>Company</div><div>Year</div><div>Electricity (TWh)</div><div>Water used (M gal)</div><div>Scope 2, location (Mt)</div><div>Scope 2, market (Mt)</div><div>Gap</div></div>`];
  for (const c of list) {
    const r = READ[c.name](c);
    const ratio = c.scope2_location_tco2e && c.scope2_market_tco2e ? c.scope2_location_tco2e / c.scope2_market_tco2e : null;
    rows.push(`<div class="row" role="row">
      <div class="name">${r.short}</div>
      <div class="num">${c.year ?? DASH}</div>
      <div class="num">${dash(r.twh, (v) => v.toFixed(1) +(r.twhNote ? `<br><small class="na">${r.twhNote}</small>` : ""))}</div>
      <div class="num">${dash(r.gal, (v) => nf(v))}</div>
      <div class="num">${dash(c.scope2_location_tco2e, (v) => nf(v / 1e6, 2))}</div>
      <div class="num">${dash(c.scope2_market_tco2e, (v) => (v < 1e5 ? nf(v) + " t" : nf(v / 1e6, 2)))}</div>
      <div>${ratio ? `<span class="pill ${ratio > 100 ? "hot" : ""}">${nf(ratio, ratio > 100 ? 0 : 1)}x</span>` : DASH}</div>
    </div>`);
  }
  $("scoreTable").innerHTML = rows.join("");
}

function renderGap(list) {
  const d = list.filter((c) => c.scope2_location_tco2e && c.scope2_market_tco2e);
  const max = Math.max(...d.map((c) => c.scope2_location_tco2e));
  $("gapChart").innerHTML = d.map((c) => {
    const s = READ[c.name](c).short, ratio = c.scope2_location_tco2e / c.scope2_market_tco2e;
    const w = (v) => Math.max((v / max) * 100, 0.4).toFixed(2);
    return `<div class="gc"><h3><span>${s} <small class="na">${c.year}</small></span></h3>
      <div class="bar-line"><span class="l">Location-based</span><div class="track"><div class="fill loc" data-w="${w(c.scope2_location_tco2e)}"></div><span class="bar-val" style="left:calc(${w(c.scope2_location_tco2e)}% + 10px)">${nf(c.scope2_location_tco2e / 1e6, 2)} Mt</span></div></div>
      <div class="bar-line"><span class="l">Market-based</span><div class="track"><div class="fill mkt" data-w="${w(c.scope2_market_tco2e)}"></div><span class="bar-val" style="left:calc(${w(c.scope2_market_tco2e)}% + 10px)">${c.scope2_market_tco2e < 1e5 ? nf(c.scope2_market_tco2e) + " t" : nf(c.scope2_market_tco2e / 1e6, 2) + " Mt"}</span></div></div>
      <p class="fineprint" style="margin:6px 0 0">Location-based is <b>${nf(ratio, ratio > 100 ? 0 : 1)}x</b> the market-based figure.</p></div>`;
  }).join("");
  requestAnimationFrame(() => setTimeout(() => document.querySelectorAll(".fill").forEach((f) => (f.style.width = f.dataset.w + "%")), 150));
}

function renderWater(list) {
  const by = Object.fromEntries(list.map((c) => [c.name, c]));
  const g = by["Google (Alphabet)"], m = by.Microsoft, me = by.Meta, a = by.Amazon, ap = by.Apple, t = by["Tesla (Musk)"];
  const card = (t, big, p) => `<div class="wrow"><h3>${t}</h3><div class="big">${big}</div><p>${p}</p></div>`;
  $("waterGrid").innerHTML = [
    card("Google, consumed, 2025", nf(g.water_consumption_million_gal) + " M gal", `Whole company. Withdrew ${nf(g.water_withdrawal_million_gal)} M gal and returned the rest. It also says it replenishes part of what it uses.`),
    card("Microsoft, consumed, FY25", nf(m.water_consumption_megaliters * ML_TO_MGAL) + " M gal", `${nf(m.water_consumption_megaliters)} ML consumed. It reports replenishing 14.2 million m&sup3;. <small class="na"></small>`),
    card("Meta, consumed, 2024", nf(me.water_consumption_megaliters * ML_TO_MGAL) + " M gal", `${nf(me.data_centers_water_consumption_megaliters)} ML of that is at data centers. <small class="na"></small>`),
    card("Amazon, withdrawn, 2025", nf(a.data_center_water_withdrawn_liters / 1e6 * ML_TO_MGAL) + " M gal", `Data centers withdrew 9.4 billion liters. This is <b>withdrawal</b>, not consumption, so it is not comparable to the rows above. 22% came from high-stress regions.`),
    card("Apple, corporate facilities, FY2025", nf(ap.water_corporate_facilities_million_gal) + " M gal", `Total for all Apple-run facilities, data centers included: ${nf(ap.water_corporate_freshwater_million_gal)} M gal freshwater, plus recycled and other alternative sources. The report does not say whether this is withdrawal or consumption, so it is not comparable to the rows above. Apple says its supply chain is about 99% of its total water footprint, and that is not counted here.`),
    card("SpaceX / xAI, any measure", "not found", `xAI publishes no water figure and no sustainability report. An xAI engineer told Governing in March 2026 that Colossus's cooling loop needs about 3 million gallons a day, a stated need, not a metered number. <a href="#musk">What is on the public record</a>.`),
    card("Terafab (Tesla and SpaceX), planned", "no volume", `The planned chip plant in Grimes County, Texas would draw from Gibbons Creek Reservoir instead of groundwater, according to SpaceX as reported by Electrek. No volume was stated. Chip plants use a lot of water, so this is worth asking about. <a href="#musk">Details</a>.`),
    card("Tesla, withdrawn, 2025", nf(t.water_withdrawal_m3_manufacturing / 1000 * ML_TO_MGAL) + " M gal", `Freshwater withdrawn for manufacturing, ${nf(t.water_withdrawal_m3_manufacturing / 1000)} ML. This is <b>withdrawal</b>, not consumption, so it is not comparable to the rows above. Giga Berlin consumed about 0.3 million m&sup3; in 2025, down from 0.45 million in 2024. Tesla's report says its water intensity also counts water used to cool AI training clusters.`),
  ].join("");
}

function renderMatrix() {
  const head = `<div class="mrow head"><div>Company</div>${MATRIX_COLS.map((c) => `<div>${c}</div>`).join("")}</div>`;
  const body = Object.entries(MATRIX).map(([n, v]) => `<div class="mrow"><div class="name"><b>${n}</b>${MATRIX_NOTE[n] ? `<br><small class="na">${MATRIX_NOTE[n]}</small>` : ""}</div>${v.map((s) => `<div class="dot ${s}"><i></i>${LABEL[s]}</div>`).join("")}</div>`).join("");
  $("matrix").innerHTML = head + body;
}

function renderSources(list) {
  $("sources").innerHTML = list.filter((c) => c.source_url).map((c) => `<li><b>${READ[c.name](c).short}</b> (${c.year ?? "n/a"}): <a href="${c.source_url}" rel="noopener">${c.source_label || "Company report"}${/\.pdf$/i.test(c.source_url) ? " (PDF)" : ""},${new URL(c.source_url).hostname}</a>${c.fact_sheet_url ? `; <a href="${c.fact_sheet_url}" rel="noopener">data fact sheet (PDF)</a>` : ""}</li>`).join("");
}

const XAI_PINS = [
  { name: "xAI, Memphis, TN", lat: 35.1495, lon: -90.049, text: "15 gas turbines permitted, up to 247 MW (Jul 2025). SELC says up to 35 ran without permits." },
  { name: "xAI, Southaven, MS", lat: 34.9889, lon: -90.0126, text: "Air permit issued Mar 2026; SELC says 41 turbines planned. SELC says up to 27 ran without permits." },
  { name: "Terafab, Grimes County, TX (planned)", lat: 30.55, lon: -95.99, text: "Tesla and SpaceX chip plant, site confirmed Aug 2026. Water from Gibbons Creek Reservoir, no volume stated." },
];

async function renderMap() {
  const res = await fetch("data/sites.json");
  if (!res.ok) throw new Error(res.status);
  const { sites } = await res.json();
  const ranked = [...sites].sort((a, b) => b.scope2_location_tco2e - a.scope2_location_tco2e);
  const max = ranked[0].scope2_location_tco2e;
  const total = sites.reduce((s, x) => s + x.scope2_location_tco2e, 0);
  const popup = (s) => `<b>${s.name}</b><br>${s.region}<br>Location-based: <b>${nf(s.scope2_location_tco2e)} t CO2e</b> (${nf((s.scope2_location_tco2e / total) * 100, 1)}% of owned sites)<br>Market-based: <b>0 t</b><br><small>Meta, 2024</small>`;
  const markers = {};
  const map = window.L ? L.map("sitemap", { scrollWheelZoom: false, worldCopyJump: true }).setView([42, -60], 2) : null;
  if (map) {
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 12, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
    for (const s of ranked) {
      const d = 16 + 38 * Math.sqrt(s.scope2_location_tco2e / max);
      const m = L.marker([s.lat, s.lon], { icon: L.divIcon({ className: "", html: `<div class="orb" style="width:${d}px;height:${d}px"></div>`, iconSize: [d, d], iconAnchor: [d / 2, d / 2] }), title: s.name, keyboard: true }).addTo(map).bindPopup(popup(s));
      markers[s.name] = m;
    }
    // xAI: city-level pins; permits, not emissions (xAI publishes no emissions figures)
    for (const x of XAI_PINS) {
      L.marker([x.lat, x.lon], { icon: L.divIcon({ className: "", html: '<div class="orb hot" style="width:30px;height:30px"></div>', iconSize: [30, 30], iconAnchor: [15, 15] }), title: x.name, keyboard: true })
        .addTo(map).bindPopup(`<b>${x.name}</b><br>${x.text}<br><a href="#musk">Details and sources</a>`);
    }
    const VIEWS = { us: [[38.5, -96], 4], eu: [[56, 10], 4], world: [[42, -40], 2] };
    const go = (k) => {
      map.invalidateSize(); map.setView(...VIEWS[k]);
      document.querySelectorAll(".map-tabs button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === k));
    };
    document.querySelector(".map-tabs").onclick = (e) => { const b = e.target.closest("button[data-view]"); if (b) go(b.dataset.view); };
    go("us");
  } else {
    $("mapNote").textContent = "The map library did not load, so only the ranked list is shown. " + $("mapNote").textContent;
    $("sitemap").innerHTML = '<p class="error" role="alert">Map unavailable. The ranked list shows the same data.</p>';
  }
  $("siteList").innerHTML = ranked.map((s) => `<li><button type="button" data-site="${s.name}"><span class="sn">${s.name}</span><span class="sr">${s.region}</span><span class="sv">${nf(s.scope2_location_tco2e / 1000)}k t</span></button></li>`).join("");
  $("siteList").onclick = (e) => {
    const b = e.target.closest("button[data-site]");
    if (!b || !map) return;
    const s = ranked.find((x) => x.name === b.dataset.site);
    map.setView([s.lat, s.lon], 6, { animate: true });
    markers[s.name].openPopup();
  };
}

const LETTER = `Dear [Council Member name],

I am writing as a resident of [your city or county] about the data center proposed or operating in our area ([facility or company name]).

The largest technology companies publish sustainability reports, and the numbers in them are a reason to look closely at local projects. Meta, for example, reports 5.97 million tonnes CO2e of Scope 2 emissions by the location-based method, but only 1,358 tonnes by the market-based method, because it counts renewable certificates bought elsewhere. Microsoft's location-based Scope 2 emissions rose from 9.96 to 12.03 million tonnes in one year.

Before the council approves this project, I ask that it require:
1. Annual, site-level electricity and water use, published publicly.
2. Location-based emissions reported next to any renewable energy claim.
3. A water source and drought-impact assessment for our basin.
4. A study of how this facility's demand could affect residential electricity rates.

Source figures and links: [paste this page's address].

Thank you for your time and your service.

[Your name]
[Your neighborhood or street]`;

function setupAct() {
  $("letter").value = LETTER;
  const msg = (t) => { $("copyMsg").textContent = t; setTimeout(() => ($("copyMsg").textContent = ""), 3500); };
  $("copyBtn").onclick = async () => {
    try { await navigator.clipboard.writeText($("letter").value); msg("Copied. Fill in the brackets before you send it."); }
    catch { $("letter").select(); msg("Press Ctrl+C to copy the selected text."); }
  };
  $("shareBtn").onclick = async () => {
    const data = { title: document.title, url: location.href };
    try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(location.href); msg("Page link copied."); } }
    catch { /* user closed the share sheet */ }
  };
}

// Live news: Hacker News search API (free, no key, allows browser requests). Titles are untrusted text, so they are escaped.
// One feed. Musk-company stories are tagged, not split into a separate tab.
const NEWS_Q = ["data center", "xAI", "Colossus", "Terafab", "SpaceX data center", "Tesla data center"];
const NEWS_RE = /data ?cent(er|re)s?|xai|colossus|terafab/i;
const MUSK_RE = /xai|colossus|terafab|musk|spacex|tesla/i;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ago = (iso) => { const m = Math.max(1, Math.round((Date.now() - new Date(iso)) / 60000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

function setupNews() {
  const load = async () => {
    $("newsStatus").textContent = "Loading the latest stories...";
    try {
      const results = await Promise.all(NEWS_Q.map(async (term) => {
        const res = await fetch(`https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=40&query=${encodeURIComponent(term)}`);
        if (!res.ok) throw new Error(res.status);
        return (await res.json()).hits;
      }));
      const seen = new Set();
      const all = results.flat().sort((a, b) => b.created_at_i - a.created_at_i).filter((h) => h.title && /^https?:\/\//.test(h.url || "") && NEWS_RE.test(h.title) && !seen.has(h.url) && seen.add(h.url));
      const top = all.slice(0, 10);
      // Busy days can push every Musk story out of the top 10, so make sure the latest few still show.
      const musk = all.slice(10).filter((h) => MUSK_RE.test(h.title)).slice(0, Math.max(0, 3 - top.filter((h) => MUSK_RE.test(h.title)).length));
      const items = [...top, ...musk].sort((a, b) => b.created_at_i - a.created_at_i);
      $("newsList").innerHTML = items.map((h) => `<li><a href="${esc(h.url)}" rel="noopener">${esc(h.title)}</a><span class="meta">${esc(new URL(h.url).hostname.replace(/^www\./, ""))} &middot; ${ago(h.created_at)} &middot; <a href="https://news.ycombinator.com/item?id=${esc(h.objectID)}" rel="noopener">${h.points ?? 0} points, ${h.num_comments ?? 0} comments</a></span></li>`).join("") || '<li class="meta">No matching stories in the latest results.</li>';
      $("newsSkeleton").hidden = true; $("newsList").hidden = false;
      $("newsStatus").textContent = `Updated ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. Source: Hacker News (hn.algolia.com).`;
    } catch {
      $("newsSkeleton").hidden = true;
      $("newsStatus").innerHTML = 'The news feed did not load. <a href="https://hn.algolia.com/?dateRange=pastWeek&sort=byDate&query=data%20center" rel="noopener">Search it directly</a>.';
    }
  };
  $("newsRefresh").onclick = load;
  setInterval(() => { if (!document.hidden) load(); }, 300000);
  load();
}

async function init() {
  setupAct(); renderMatrix(); setupNews();
  renderMap().catch(() => { $("sitemap").innerHTML = '<p class="error" role="alert">Site data did not load.</p>'; });
  try {
    const res = await fetch("data/companies.json");
    if (!res.ok) throw new Error(res.status);
    const list = (await res.json()).companies;
    renderScore(list); renderGap(list); renderWater(list); renderSources(list);
    const me = list.find((c) => c.name === "Meta");
    $("heroRatio").textContent = nf(me.scope2_location_tco2e / me.scope2_market_tco2e) + "x";
    $("heroSub").textContent = `Meta's report gives ${nf(me.scope2_location_tco2e / 1e6, 2)} million tonnes using the local grid's carbon intensity, and ${nf(me.scope2_market_tco2e)} tonnes after subtracting renewable certificates. The electricity is the same in both.`;
    $("scoreSkeleton").hidden = true; $("scoreTable").hidden = false;
  } catch (e) {
    $("scoreSkeleton").hidden = true; $("loadError").hidden = false;
    $("heroRatio").textContent = "?"; $("heroSub").textContent = "Data did not load.";
  }
}
init();
