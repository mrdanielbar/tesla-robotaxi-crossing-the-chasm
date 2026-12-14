/* v2 reads geofences/data only. Counts and rates follow the published files. */
(function () {
  const DATA = "../geofences/data/";
  const AS_OF = new Date(2026, 10, 29);
  const PROD_PER_WEEK = 106;
  const WEEKLY_CAP = 0.05;
  const PALETTE = ["#ff5a5a", "#5aa7ff", "#2ee6c7", "#ffb020", "#c084fc", "#f472b6", "#a3e635", "#fb923c", "#94a3b8"];
  const STATE_USPS = {
    Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA",
    Colorado: "CO", Connecticut: "CT", Delaware: "DE", "District of Columbia": "DC",
    Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL",
    Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA",
    Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
    Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV",
    "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
    "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK",
    Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC",
    "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT",
    Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY"
  };
  const STAGE_BANDS = [
    { from: 0, to: 0.025, title: "Innovators stage", color: "var(--innovators)" },
    { from: 0.025, to: 0.16, title: "Early adopters stage", color: "var(--early)" },
    { from: 0.16, to: 0.50, title: "Early majority stage", color: "var(--majority)" },
    { from: 0.50, to: 0.84, title: "Late majority stage", color: "var(--late)" },
    { from: 0.84, to: 1, title: "Laggards stage", color: "var(--laggards)" }
  ];
  const STAGE_FILL = {
    tesla_live: "var(--live)",
    other_companies: "var(--other)",
    prep: "#9aa3ad",
    nothing_yet: "#6b7280"
  };
  const STAGE_NAME = {
    tesla_live: "Tesla Robotaxi live",
    other_companies: "other companies",
    prep: "rumors or prep",
    nothing_yet: "nothing yet"
  };

  const state = {
    cards: null,
    extras: {},
    history: null,
    congestion: null,
    census: [],
    laws: null,
    densityById: new Map(),
    metroVmt: {},
    metroMaps: {},
    drives: null,
    stageBySlug: new Map(),
    stageByName: new Map(),
    selected: null,
    mapFocusKey: null,
    mode: "blank",
    grain: "all",
    yscale: "linear",
    timeline: "absolute",
    chartOn: new Set(),
    customRate: {},
    projectNa: {},
    rankSort: { key: "popRank", dir: "asc" },
    zoom: null,
    mapGeom: null
  };

  const $ = (id) => document.getElementById(id);
  const fmtInt = (n) => Number(n).toLocaleString("en-US");

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function parseISO(iso) {
    const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function fmtDay(iso) {
    if (!iso) return "n/a";
    const d = parseISO(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return `${d.getDate()} ${d.toLocaleString("en-US", { month: "short" })} ${d.getFullYear()}`;
  }

  function fmtMonth(d) {
    return d.toLocaleString("en-US", { month: "short", year: "numeric" });
  }

  function ordinal(n) {
    const v = Math.abs(Number(n));
    const m100 = v % 100, m10 = v % 10;
    const suf = (m100 >= 11 && m100 <= 13) ? "th" : m10 === 1 ? "st" : m10 === 2 ? "nd" : m10 === 3 ? "rd" : "th";
    return `${Number(n)}${suf}`;
  }

  function fmtPctWhole(n) {
    if (n == null || Number.isNaN(Number(n))) return null;
    const v = Number(n);
    if (v === 0) return "0%";
    if (v > 0 && v < 1) return "<1%";
    return `${Math.round(v)}%`;
  }

  function fmtSharePct(frac) {
    if (frac == null || Number.isNaN(Number(frac))) return "n/a";
    const pct = Number(frac) * 100;
    if (pct === 0) return "0%";
    const exp = Math.floor(Math.log10(Math.abs(pct)));
    const digits = Math.max(0, 1 - exp);
    return `${pct.toFixed(digits)}%`;
  }

  function fmtCoveragePct(n) {
    if (n == null || Number.isNaN(Number(n))) return "n/a";
    const v = Number(n);
    if (v === 0) return "0%";
    if (v > 0 && v < 1) return "<1%";
    return `${v.toFixed(1)}%`;
  }

  function fmtSqMi(n) {
    if (n == null || Number.isNaN(Number(n))) return "n/a";
    const v = Number(n);
    const digits = Math.abs(v) >= 100 ? 0 : 1;
    return `${v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits })} sq mi`;
  }

  function fmtRate(weekly) {
    if (weekly == null || Number.isNaN(Number(weekly))) return "n/a";
    return `${(Number(weekly) * 100).toFixed(1)}%/wk`;
  }

  function cities() {
    return (state.cards && state.cards.cities) || [];
  }

  function sortedCities() {
    return cities().slice().sort((a, b) => {
      if (a.pct_of_goal == null && b.pct_of_goal == null) return 0;
      if (a.pct_of_goal == null) return 1;
      if (b.pct_of_goal == null) return -1;
      return b.pct_of_goal - a.pct_of_goal;
    });
  }

  function cityBySlug(slug) {
    return cities().find((c) => c.slug === slug) || null;
  }

  function points(slug) {
    const raw = (state.history.cities[slug] && state.history.cities[slug].points) || [];
    return raw.filter((p) => p.in_service != null && p.date).slice()
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }

  function latestCount(city) {
    const pts = points(city.slug);
    if (pts.length) return pts[pts.length - 1].in_service;
    return city.robotaxis;
  }

  function fitOf(slug) {
    return (state.history.cities[slug] && state.history.cities[slug].fit) || null;
  }

  function spanDays(slug) {
    const pts = points(slug);
    if (pts.length < 2) return 0;
    return Math.abs(parseISO(pts[pts.length - 1].date) - parseISO(pts[0].date)) / 86400000;
  }

  function canMeasure(slug) {
    const fit = fitOf(slug);
    if (!fit || fit.kind !== "fitted" || fit.weekly == null) return false;
    if (points(slug).length < 2) return false;
    if (spanDays(slug) < 6.5) return false;
    return true;
  }

  function sampleWeeks(slug) {
    const pts = points(slug);
    if (!pts.length) return null;
    const w = (parseISO(pts[pts.length - 1].date) - parseISO(pts[0].date)) / (7 * 86400000);
    if (!Number.isFinite(w) || w < 0) return null;
    return Math.floor(w) + 1;
  }

  function lowSample(slug) {
    const w = sampleWeeks(slug);
    return w != null && w < 5;
  }

  function weekSince(city) {
    const pts = points(city.slug);
    if (!pts.length) return null;
    const days = (AS_OF - parseISO(pts[0].date)) / 86400000;
    if (days < 0 || !Number.isFinite(days)) return null;
    return Math.floor(days / 7) + 1;
  }

  function stageAtPct(pct) {
    if (pct == null || Number.isNaN(Number(pct))) return null;
    const p = Number(pct) / 100;
    for (const b of STAGE_BANDS) {
      if (p < b.to || b.to === 1) return b;
    }
    return STAGE_BANDS[STAGE_BANDS.length - 1];
  }

  function parseRankLabel(raw) {
    const text = (raw || "").trim();
    const extraM = text.match(/\+(\d+)\s*$/);
    const extra = extraM ? Number(extraM[1]) : 0;
    const body = extraM ? text.slice(0, extraM.index).trim() : text;
    const parts = [];
    const re = /#(\d+)(?:\s+([^/#]+?))?(?=\s*\/|$)/g;
    let m;
    while ((m = re.exec(body))) parts.push({ rank: Number(m[1]), name: (m[2] || "").trim() || null });
    return { parts, extra };
  }

  function placePop(name) {
    if (!name) return null;
    const hit = state.census.find((p) => p.name === name);
    return hit ? hit.city_pop : null;
  }

  function rankBits(city) {
    const parsed = parseRankLabel(city.rank_label);
    const cityPart = parsed.parts.length ? `City #${parsed.parts[0].rank}` : "City n/a";
    const metroPart = city.metro_rank != null ? `Metro #${city.metro_rank}` : "Metro n/a";
    return { parsed, line: `${cityPart} · ${metroPart}` };
  }

  function rankTip(city) {
    const { parsed } = rankBits(city);
    let size = "";
    if (parsed.parts.length > 1) {
      size = parsed.parts.map((p) => {
        const who = p.name || city.short_name;
        const pop = placePop(who);
        return pop != null ? `${who} #${p.rank}, ${fmtInt(pop)} people` : `${who} #${p.rank}`;
      }).join("; ") + ".";
      if (parsed.extra) size += ` +${parsed.extra} more places.`;
    } else if (parsed.parts[0]) {
      const who = parsed.parts[0].name || city.short_name;
      const pop = placePop(who);
      size = pop != null
        ? `${who} population ${fmtInt(pop)} people. ${who} is the ${ordinal(parsed.parts[0].rank)}-largest U.S. incorporated place.`
        : `${who} is the ${ordinal(parsed.parts[0].rank)}-largest U.S. incorporated place.`;
    }
    let metro = "Metro rank n/a.";
    if (city.metro_rank != null) {
      metro = `Metro rank is the ${city.metro_name} metro (#${city.metro_rank}, population ${fmtInt(city.metro_pop)} people).`;
      if (city.metro_note) metro += ` ${city.metro_note}`;
    }
    return `${size} ${metro} Source: Census Vintage 2025 population estimates, 1 July 2025. City ranks are incorporated places. Metro ranks are metropolitan area population.`.replace(/\s+/g, " ").trim();
  }

  function miPerCar() {
    return Number(state.cards.avg_annual_mi_per_robotaxi) || 49626;
  }

  function robotaxiMiles(city) {
    const n = latestCount(city);
    if (city.robotaxi_share_of_local_vmt != null && city.local_vmt_annual != null) {
      return Number(city.robotaxi_share_of_local_vmt) * Number(city.local_vmt_annual);
    }
    if (n != null) return Number(n) * miPerCar();
    return null;
  }

  function vmtLine(city) {
    const gf = city.robotaxi_share_of_local_vmt == null ? "n/a" : (fmtPctWhole(city.robotaxi_share_of_local_vmt * 100) || "n/a");
    const miles = robotaxiMiles(city);
    const metro = state.metroVmt[city.slug];
    let metroTxt = "n/a";
    if (miles != null && metro && metro.metro_vmt_annual) metroTxt = fmtPctWhole(miles / metro.metro_vmt_annual * 100) || "n/a";
    const est = (gf !== "n/a" || metroTxt !== "n/a") ? " (est.)" : "";
    return `VMT — ${gf} of geofence, ${metroTxt} of metro${est}`;
  }

  function coverageOf(slug) {
    const rec = state.metroMaps[slug];
    return rec && rec.coverage;
  }

  function coverageLine(city) {
    const cov = coverageOf(city.slug);
    if (!cov) return "Geofence covers n/a of city · n/a of metro (land area)";
    const x = cov.city_na || cov.pct_city == null ? "n/a" : fmtCoveragePct(cov.pct_city);
    const y = cov.pct_metro == null ? "n/a" : fmtCoveragePct(cov.pct_metro);
    const est = cov.est ? " (est.)" : "";
    return `Geofence covers ${x} of city · ${y} of metro (land area)${est}`;
  }

  function coverageInfo(city) {
    const cov = coverageOf(city.slug);
    if (!cov) return "n/a — no metro or city boundary for this geofence.";
    const bits = ["Share of land area inside the Tesla geofence (percent of land area)."];
    if (cov.city_na || cov.pct_city == null) bits.push(cov.note || "City share is n/a: this geofence is not a single city.");
    else bits.push(`City: ${fmtSqMi(cov.geofence_intersect_city_sq_mi)} of ${fmtSqMi(cov.city_sq_mi)} (${fmtCoveragePct(cov.pct_city)}).`);
    if (cov.pct_metro == null) bits.push("Metro share: n/a.");
    else bits.push(`Metro: ${fmtSqMi(cov.geofence_intersect_metro_sq_mi)} of ${fmtSqMi(cov.metro_sq_mi)} (${fmtCoveragePct(cov.pct_metro)}).`);
    if (cov.note && !cov.city_na) bits.push(cov.note);
    bits.push("Computed from polygon intersection in EPSG:5070 (equal-area). City: Census 2020 place boundary. Metro: Census 2025 CBSA boundary.");
    const xCity = cov.pct_city_aland != null ? fmtCoveragePct(cov.pct_city_aland) : "n/a";
    const xMetro = cov.pct_metro_aland != null ? fmtCoveragePct(cov.pct_metro_aland) : "n/a";
    bits.push(`Cross-check vs official Census land area: city ${xCity}, metro ${xMetro}.`);
    return bits.join(" ");
  }

  function growthInfo(slug) {
    const fit = fitOf(slug);
    if (canMeasure(slug)) {
      const bits = [];
      if (fit.window_start) bits.push(`Measured from published counts ${fmtDay(fit.window_start)}–${fmtDay(fit.window_end)}, ${fmtInt(fit.n0)}→${fmtInt(fit.n1)} robotaxis.`);
      if (fit.note) bits.push(fit.note);
      if (slug === "houston" && !(fit.note && /10[×x]|expansion/i.test(fit.note))) {
        bits.push("This window includes a roughly 10× geofence expansion.");
      }
      if (fit.weekly > WEEKLY_CAP) bits.push("This pace is flagged as unsustainable. The dashed projection uses a 5%/wk cap unless you set another rate.");
      else if (lowSample(slug)) bits.push("Low confidence: fewer than 5 weeks of published in-service data.");
      return bits.join(" ");
    }
    if (fit && fit.note) return `Growth rate n/a. ${fit.note}`;
    if (!points(slug).length) return "Growth rate n/a: no published in-service count.";
    return "Growth rate n/a: not enough weekly counts. A rate needs a fitted window from at least two published in-service counts about a week apart.";
  }

  function growthText(city) {
    if (!canMeasure(city.slug)) return { text: "n/a", info: growthInfo(city.slug) };
    const fit = fitOf(city.slug);
    let text = `${fmtRate(fit.weekly)} (est.)`;
    if (fit.weekly > WEEKLY_CAP) text += " · above 5%/wk cap";
    if (lowSample(city.slug)) text += " · low confidence";
    return { text, info: growthInfo(city.slug) };
  }

  function projectionWeekly(slug) {
    if (state.customRate[slug] != null && (canMeasure(slug) || state.projectNa[slug])) return state.customRate[slug];
    if (!canMeasure(slug)) return null;
    return Math.min(fitOf(slug).weekly, WEEKLY_CAP);
  }

  function goalK(city) {
    if (city.douma_goal != null && !Number.isNaN(Number(city.douma_goal))) return Number(city.douma_goal);
    const ratio = state.cards.douma_ratio || 250;
    return city.residents ? city.residents / ratio : null;
  }

  function rFromWeekly(weekly, N0, K) {
    if (!(weekly > -0.999) || !(N0 > 0) || !(K > N0)) return 0;
    const inst = (K - N0) / K;
    if (inst <= 0) return 0;
    return Math.log(1 + weekly) * (365.25 / 7) / inst;
  }

  function logisticN(t, N0, K, r) {
    if (!(N0 > 0) || !(K > 0) || N0 >= K) return Math.min(N0 || 0, K || 0);
    return K / (1 + ((K - N0) / N0) * Math.exp(-r * t));
  }

  function weeksOfProduction(city) {
    const k = goalK(city);
    if (k == null) return null;
    return Math.round((0.5 * k) / PROD_PER_WEEK);
  }

  function vehicleBits(city) {
    const row = state.stageBySlug.get(city.slug);
    const n = latestCount(city);
    const bits = [];
    bits.push(n == null ? "Tesla n/a" : `Tesla ${fmtInt(n)} robotaxis (est.)`);
    const also = (row && row.also) || [];
    also.forEach((a) => {
      const count = a.count != null ? `${fmtInt(a.count)} robotaxis (est.)` : "n/a";
      bits.push(`${a.operator} ${count}`);
    });
    let info = "No published per-metro count for Waymo, Zoox, or other operators in this geofence.";
    if (also.length) info = also.map((a) => `${a.operator}: ${a.note || "n/a"}`).join(" ");
    else if (!row) info = "No sourced robotaxi operator in this geofence.";
    if (row && row.source) info += ` ${row.source}`;
    return { text: bits.join(" · "), info };
  }

  function colorFor(slug) {
    const i = sortedCities().findIndex((c) => c.slug === slug);
    return PALETTE[(i < 0 ? 0 : i) % PALETTE.length];
  }

  function svgEl(name, attrs) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v != null) node.setAttribute(k, String(v));
      }
    }
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  /* ---------- tiles ---------- */
  function makeTile(spec) {
    const tile = document.createElement("article");
    tile.className = "tile" + (spec.selected ? " is-selected" : "");
    const infoBtn = document.createElement("button");
    infoBtn.type = "button";
    infoBtn.className = "info-btn";
    infoBtn.textContent = "i";
    infoBtn.setAttribute("aria-label", spec.infoLabel || `About ${spec.label}`);
    const panel = document.createElement("div");
    panel.className = "info-panel";
    panel.hidden = true;
    panel.innerHTML = spec.infoHtml || `<p>${esc(spec.info || "")}</p>`;
    infoBtn.setAttribute("aria-expanded", "false");
    infoBtn.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      infoBtn.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
    });
    const center = document.createElement("div");
    center.className = "tile-center";
    const label = document.createElement("div");
    label.className = "tile-label";
    label.textContent = spec.label;
    const value = document.createElement("div");
    value.className = "tile-value";
    value.textContent = spec.value;
    if (spec.valueColor) value.style.color = spec.valueColor;
    if (String(spec.value).length > 22) value.style.fontSize = "1.05rem";
    const unit = document.createElement("div");
    unit.className = "tile-unit";
    unit.textContent = spec.unit || "";
    center.append(label, value, unit);
    if (spec.openSlug) {
      const open = document.createElement("button");
      open.type = "button";
      open.className = "text-link";
      open.textContent = "Open city";
      open.addEventListener("click", () => selectCity(spec.openSlug, { scroll: true }));
      center.append(open);
    }
    const more = document.createElement("div");
    more.className = "tile-more";
    more.hidden = true;
    if (spec.moreHtml) more.innerHTML = spec.moreHtml;
    const expand = document.createElement("button");
    expand.type = "button";
    expand.className = "corner-btn";
    expand.textContent = spec.expandTo ? "↘" : "⤢";
    expand.setAttribute("aria-expanded", "false");
    expand.setAttribute("aria-label", spec.expandLabel || `Expand ${spec.label}`);
    expand.addEventListener("click", () => {
      if (spec.expandTo) {
        const target = $(spec.expandTo);
        if (target) {
          target.classList.remove("is-collapsed");
          const toggle = target.querySelector(":scope > .corner-cluster .frame-toggle");
          if (toggle) {
            toggle.textContent = "▾";
            toggle.setAttribute("aria-expanded", "true");
          }
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        return;
      }
      if (!spec.moreHtml) return;
      more.hidden = !more.hidden;
      expand.setAttribute("aria-expanded", more.hidden ? "false" : "true");
      expand.textContent = more.hidden ? "⤢" : "↙";
    });
    tile.append(infoBtn, center, panel, more, expand);
    return tile;
  }

  /* ---------- overview, cities ---------- */
  function renderOverview() {
    const host = $("overview-metrics");
    clear(host);
    const list = cities();
    const withFleet = list.filter((c) => latestCount(c) != null);
    const taxis = withFleet.reduce((s, c) => s + Number(latestCount(c)), 0);
    const people = list.reduce((s, c) => s + (Number(c.residents) || 0), 0);
    const top = sortedCities()[0];
    const tiles = [
      {
        label: "Geofences",
        value: String(list.length),
        unit: "service areas",
        info: "One tile per current Tesla Robotaxi geofence in cards.json. The Bay Area is included even when the in-service count is n/a.",
        expandTo: "cities",
        expandLabel: "Go to all geofences"
      },
      {
        label: "In service",
        value: fmtInt(taxis),
        unit: "robotaxis (est.)",
        info: `Sum of the latest published in-service count in each fence that has one. ${withFleet.length} of ${list.length} fences have a count. Source: Robotaxi Tracker, file as-of ${state.history.as_of}.`,
        expandTo: "cities",
        expandLabel: "Go to all geofences"
      },
      {
        label: "Residents in fences",
        value: fmtInt(people),
        unit: "people, each fence counted on its own",
        info: "Sum of 2020 Census block population clipped to each current fence. Overlapping fences would be counted twice. This is not a metro population.",
        expandTo: "cities",
        expandLabel: "Go to all geofences"
      },
      {
        label: "Highest saturation",
        value: top ? (fmtPctWhole(top.pct_of_goal) || "n/a") : "n/a",
        unit: top ? `${top.short_name} · percent of Douma goal (est.)` : "",
        info: "Current robotaxis divided by residents ÷ 250. 100% means today’s rideshare demand is covered, not all driving.",
        expandTo: "city",
        expandLabel: "Go to the city card"
      }
    ];
    tiles.forEach((t) => host.append(makeTile(t)));
  }

  function renderCities() {
    const chips = $("chips");
    const tiles = $("city-tiles");
    clear(chips);
    clear(tiles);
    sortedCities().forEach((city) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip" + (city.slug === state.selected ? " is-on" : "");
      chip.textContent = city.short_name || city.name;
      chip.setAttribute("aria-pressed", city.slug === state.selected ? "true" : "false");
      chip.addEventListener("click", () => selectCity(city.slug, { scroll: true }));
      chips.append(chip);
      const g = growthText(city);
      const n = latestCount(city);
      const extra = state.extras[city.slug] || {};
      const more = [
        `<div>${esc(rankBits(city).line)}</div>`,
        `<div>${n == null ? "n/a" : fmtInt(n) + " robotaxis (est.)"}</div>`,
        `<div>${g.text === "n/a" ? "Growth n/a" : "Growth " + esc(g.text)}</div>`,
        `<div>${extra.area_sq_mi == null ? "Area n/a" : fmtSqMi(Math.round(extra.area_sq_mi))}</div>`,
        `<div>${extra.road_mi == null ? "Road miles n/a" : fmtInt(Math.round(extra.road_mi)) + " mi of road"}</div>`,
        `<div>${city.residents == null ? "Residents n/a" : fmtInt(city.residents) + " people"}</div>`,
        `<div>${city.douma_goal == null ? "Douma goal n/a" : fmtInt(city.douma_goal) + " robotaxis (est.)"}</div>`,
        `<div>${esc(vmtLine(city))}</div>`,
        `<div>${esc(coverageLine(city))}</div>`,
        `<div>50% adoption: ${city.projected_50pct_date ? esc(city.projected_50pct_date) + " (est.)" : "n/a"}</div>`,
        `<div>Fence date ${esc(city.fence_date_label || "n/a")}</div>`
      ].join("");
      tiles.append(makeTile({
        label: city.short_name || city.name,
        value: fmtPctWhole(city.pct_of_goal) || "n/a",
        unit: g.text === "n/a" ? "of Douma goal · growth n/a" : `of Douma goal (est.) · ${g.text}`,
        info: `${rankBits(city).line}. ${rankTip(city)} ${g.info}`,
        selected: city.slug === state.selected,
        openSlug: city.slug,
        moreHtml: more,
        expandLabel: `Show more metrics for ${city.short_name}`
      }));
    });
  }

  /* ---------- city card ---------- */
  function renderCity() {
    const city = cityBySlug(state.selected);
    if (!city) return;
    $("city-title").textContent = city.title || city.name;
    const bits = rankBits(city);
    $("city-rank").textContent = bits.line;
    $("city-rank-info").textContent = rankTip(city);
    const n = latestCount(city);
    const g = growthText(city);
    const st = stageAtPct(city.pct_of_goal);
    const per = city.robotaxis_per_100k == null ? "n/a" : String(Math.round(Number(city.robotaxis_per_100k)));
    const wk = weekSince(city);
    const prod = weeksOfProduction(city);
    const date50 = city.projected_50pct_date;
    const veh = vehicleBits(city);
    const last = points(city.slug).slice(-1)[0];
    const countDate = last ? fmtDay(last.date) : "";
    const metrics = [
      { label: "Week", value: wk == null ? "n/a" : String(wk), unit: "weeks since first published count", info: "Weeks since the first published in-service count for this geofence, through 29 Nov 2026. Source: Robotaxi Tracker.", expandTo: "sec-counts" },
      { label: "Market saturation", value: fmtPctWhole(city.pct_of_goal) || "n/a", unit: "percent of Douma goal (est.)", info: "Douma sat index. Goal: 1 robotaxi per ~250 people in the geofence. 100% means today’s rideshare demand is covered, not all driving. Not affiliated with James Douma.", expandTo: "sec-douma" },
      { label: "Growth rate", value: g.text, unit: canMeasure(city.slug) ? "per week, fitted (est.)" : "no fitted weekly rate", info: g.info, expandTo: "growth" },
      { label: "Adoption stage", value: st ? st.title : "stage n/a", unit: "Moore bands on saturation", valueColor: st ? st.color : "", info: "Stage from Geoffrey Moore’s Crossing the Chasm (1991), applied to robotaxis per 100,000 people. Innovators under 2.5%, early adopters to 16%, early majority to 50%, late majority to 84%, then laggards.", expandTo: "sec-adoption" },
      { label: "50% adoption", value: date50 ? `${date50} (est.)` : "n/a", unit: date50 ? "projected month" : (city.robotaxis == null ? "no published in-service count" : "not enough weekly counts"), info: "Base-case month when the logistic reaches half the Douma goal. A projection, not a Tesla forecast.", expandTo: "sec-douma" },
      { label: "Production to 50%", value: prod == null ? "n/a" : `${prod} weeks (est.)`, unit: "of current Cybercab production", info: "50% is half the Douma-goal fleet (400 robotaxis per 100,000 people). Rate: 106 Cybercabs/week. Source: Texas DMV registrations, average over the month to 18 Nov 2026.", expandTo: "sec-sat-goal" },
      { label: "Douma sat index", value: `${per} / 400`, unit: "robotaxis per 100,000 people", info: "Current robotaxis per 100,000 residents, beside the standard goal of 400 (100,000 ÷ 250). Same scale as the saturation percentage.", expandTo: "sec-douma" },
      { label: "Robotaxis", value: n == null ? "n/a" : fmtInt(n), unit: n == null ? "no published count" : `robotaxis (est.)${countDate ? " · " + countDate : ""}`, info: "Latest published in-service count. Community estimate, not an official Tesla figure.", expandTo: "sec-counts" },
      { label: "Traffic share", value: vmtLine(city), unit: "vehicle miles traveled", info: "VMT = vehicle miles traveled: all miles driven by all vehicles in the area. Shares are estimated robotaxi miles divided by geofence VMT and by metro urbanized-area VMT.", expandTo: "sec-vmt" },
      { label: "Land coverage", value: coverageLine(city), unit: "percent of land area", info: coverageInfo(city), expandTo: "sec-geofence" },
      { label: "Vehicle count", value: veh.text, unit: "operators with a sourced service", info: veh.info, expandTo: "sec-sources" }
    ];
    const host = $("city-metrics");
    clear(host);
    metrics.forEach((m) => host.append(makeTile(m)));
    renderCityMap(city);
    renderCardImage(city);
    renderGeofenceFacts(city);
    renderDouma(city);
    renderVmt(city);
    renderCounts(city);
    renderRanking();
    renderSources(city);
  }

  function renderCityMap(city) {
    const host = $("city-map");
    const legend = $("city-legend");
    clear(host);
    clear(legend);
    const rec = state.metroMaps[city.slug];
    if (!rec || !rec.paths) {
      host.textContent = "n/a — no metro map for this geofence.";
      return;
    }
    const svg = svgEl("svg", { class: "city-svg", viewBox: rec.viewBox || "0 0 1000 1000", role: "img", "aria-label": `${city.title} metro, city, and Tesla geofence` });
    const add = (d, cls, sw) => {
      if (!d) return;
      svg.append(svgEl("path", { d, class: cls, fill: sw.fill, stroke: sw.stroke, "stroke-width": sw.w || 2, "vector-effect": "non-scaling-stroke" }));
    };
    add(rec.paths.metro, "p-metro", { fill: "rgba(90,167,255,0.25)", stroke: "#5aa7ff", w: 2 });
    add(rec.paths.city, "p-city", { fill: "none", stroke: "#3ecf8e", w: 2 });
    add(rec.paths.range, "p-range", { fill: "none", stroke: "#e8c37a", w: 2 });
    add(rec.paths.geofence, "p-fence", { fill: "rgba(255,77,77,0.28)", stroke: "#ff4d4d", w: 2.5 });
    (rec.fleets || []).forEach((f) => add(f.path, "p-fleet", { fill: "none", stroke: "#c084fc", w: 2 }));
    host.append(svg);
    const rows = [
      ["#5aa7ff", "Metro (CBSA)"],
      ["#3ecf8e", "City boundary"],
      ["#ff4d4d", "Tesla geofence"],
      ["#e8c37a", rec.range && rec.range.label ? rec.range.label : "10 mi from city edge (est.)"]
    ];
    (rec.fleets || []).forEach((f) => rows.push(["#c084fc", `${f.name} service area`]));
    rows.forEach(([color, name]) => {
      const row = document.createElement("div");
      row.innerHTML = `<span class="swatch" style="background:${color}"></span>${esc(name)}`;
      legend.append(row);
    });
    if (rec.fleets_na && rec.fleets_na.length) {
      const row = document.createElement("div");
      row.className = "fine";
      row.textContent = rec.fleets_na.map((n) => `${n} area: n/a (no published polygon).`).join(" ");
      legend.append(row);
    }
  }

  function renderCardImage(city) {
    const suffix = city.card_image_suffix || state.cards.card_image_suffix || "-geofence-v4.22.png";
    const img = $("card-image");
    img.src = `../geofences/${city.card_stem}${suffix}`;
    img.alt = `${city.title} geofence card, road traffic of all vehicles (not Tesla miles)`;
    $("card-caption").textContent = `Full card image ${suffix}. Panels on this page use the JSON files, which can be newer than the image. The heat is ordinary traffic, not Tesla miles. Cybercab range on the image is 279 mi (EPA est.).`;
  }

  function renderGeofenceFacts(city) {
    const extra = state.extras[city.slug] || {};
    const area = extra.area_sq_mi == null ? "n/a" : `${fmtInt(Math.round(extra.area_sq_mi))} sq mi`;
    const roads = extra.road_mi == null ? "n/a" : `${fmtInt(Math.round(extra.road_mi))} mi`;
    const dens = extra.density_per_sq_mi == null ? "n/a" : `${fmtInt(Math.round(extra.density_per_sq_mi))} people/sq mi (est.)`;
    const rows = [
      ["Area", area],
      ["Stored area", extra.area_sq_mi == null ? "n/a" : `${Number(extra.area_sq_mi).toLocaleString("en-US", { maximumFractionDigits: 2 })} sq mi`],
      ["Road miles", roads],
      ["Fence date", city.fence_date_label || "n/a"],
      ["Residents in fence", city.residents == null ? "n/a" : `${fmtInt(city.residents)} people`],
      ["Density, densest 90%", dens],
      ["Land coverage", coverageLine(city)]
    ];
    $("geofence-facts").innerHTML = rows.map(([k, v]) => `<li><span class="fact-label">${esc(k)}</span><span>${esc(v)}</span></li>`).join("");
    if (extra.area_note || extra.density_method) {
      const info = $("info-geofence");
      const extraP = document.createElement("p");
      extraP.textContent = [extra.area_note, extra.density_method, extra.density_source].filter(Boolean).join(" ");
      if (!info.querySelector(".extra-note")) {
        extraP.className = "extra-note";
        info.append(extraP);
      } else info.querySelector(".extra-note").textContent = extraP.textContent;
    }
  }

  function renderDouma(city) {
    const host = $("douma-math");
    const k = goalK(city);
    const n = latestCount(city);
    const pct = k && n != null ? Math.max(0, Math.min(100, (Number(n) / k) * 100)) : 0;
    const half = k == null ? null : Math.round(k * 0.5);
    const late = k == null ? null : Math.round(k * 0.84);
    const nice = (v) => v == null ? "n/a" : `${fmtInt(v)} robotaxis (est.)`;
    host.innerHTML = `
      <div class="bar" role="img" aria-label="Progress toward the Douma goal">
        <div class="bar-fill" style="width:${pct}%"></div>
        <span class="bar-tick" style="left:50%"></span>
        <span class="bar-tick" style="left:84%"></span>
      </div>
      <ul class="fact-list">
        <li><span class="fact-label">Residents in fence</span><span>${city.residents == null ? "n/a" : fmtInt(city.residents) + " people"}</span></li>
        <li><span class="fact-label">Saturation rule</span><span>1 robotaxi per 250 people</span></li>
        <li><span class="fact-label">Now</span><span>${n == null ? "n/a" : fmtInt(n) + " robotaxis (est.) · " + (fmtPctWhole(city.pct_of_goal) || "n/a")}</span></li>
        <li><span class="fact-label">50%</span><span>${nice(half)}</span></li>
        <li><span class="fact-label">84%</span><span>${nice(late)}</span></li>
        <li><span class="fact-label">Goal</span><span>${nice(k == null ? null : Math.round(k))}</span></li>
        <li><span class="fact-label">90% date</span><span>${city.projected_90pct_date ? esc(city.projected_90pct_date) + " (est.)" : "n/a"}</span></li>
      </ul>`;
  }

  function renderVmt(city) {
    const miles = robotaxiMiles(city);
    const metro = state.metroVmt[city.slug];
    const gfPrecise = city.robotaxi_share_of_local_vmt == null ? "n/a" : `${fmtSharePct(city.robotaxi_share_of_local_vmt)} (est.)`;
    const metroShare = miles != null && metro && metro.metro_vmt_annual ? `${fmtSharePct(miles / metro.metro_vmt_annual)} (est.)` : "n/a";
    const annual = city.local_vmt_annual == null ? "n/a" : `${fmtInt(Math.round(Number(city.local_vmt_annual)))} mi/yr`;
    const rows = [
      ["Share of geofence VMT", `${fmtPctWhole(city.robotaxi_share_of_local_vmt == null ? null : city.robotaxi_share_of_local_vmt * 100) || "n/a"} · ${gfPrecise}`],
      ["Share of metro VMT", metroShare],
      ["Geofence VMT", annual],
      ["Estimated robotaxi miles", miles == null ? "n/a" : `${fmtInt(Math.round(miles))} mi/yr (est.)`],
      ["Metro urbanized area", metro ? `${metro.uza_name} · ${fmtInt(Math.round(metro.metro_vmt_annual))} mi/yr` : "n/a"]
    ];
    $("vmt-facts").innerHTML = rows.map(([k, v]) => `<li><span class="fact-label">${esc(k)}</span><span>${esc(v)}</span></li>`).join("");
    const uza = metro && metro.uza_name ? ` (${metro.uza_name}, daily VMT × 365)` : " (daily VMT × 365)";
    $("vmt-method").textContent = city.robotaxi_share_of_local_vmt == null
      ? "n/a — no published robotaxi count or geofence VMT for this city."
      : `Share is estimated robotaxi miles in the geofence divided by all vehicle miles in the geofence (est.). Robotaxi miles use ${fmtInt(miPerCar())} mi/yr per car, from the Tesla Robotaxi Safety Report, Austin week ending 18 Oct 2026 (437,800 driverless mi ÷ 7 ÷ ~460 cars × 365). Geofence VMT is mi/yr from FHWA HPMS 2024 / BTS NTAD (data as of 31 Dec 2024). Metro share uses FHWA Highway Statistics 2024 Table HM-71${uza}.`;
  }

  function renderCounts(city) {
    const pts = points(city.slug);
    const spark = $("count-spark");
    clear(spark);
    if (!pts.length) {
      spark.textContent = "No published in-service count.";
    } else {
      const w = 640, h = 120, pad = 16;
      const max = Math.max(...pts.map((p) => p.in_service));
      const t0 = parseISO(pts[0].date).getTime();
      const t1 = parseISO(pts[pts.length - 1].date).getTime();
      const span = Math.max(1, t1 - t0);
      const svg = svgEl("svg", { class: "spark", viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": "Published in-service counts" });
      const xy = pts.map((p) => {
        const x = pad + ((parseISO(p.date).getTime() - t0) / span) * (w - pad * 2);
        const y = h - pad - (p.in_service / max) * (h - pad * 2);
        return [x, y];
      });
      svg.append(svgEl("polyline", {
        points: xy.map((p) => p.join(",")).join(" "),
        fill: "none", stroke: "var(--accent)", "stroke-width": 2, "vector-effect": "non-scaling-stroke"
      }));
      xy.forEach(([x, y]) => svg.append(svgEl("circle", { cx: x, cy: y, r: 3, fill: "var(--accent)" })));
      spark.append(svg);
    }
    const host = $("count-history");
    clear(host);
    if (!pts.length) {
      const p = document.createElement("p");
      p.className = "na";
      p.textContent = "No published in-service count.";
      host.append(p);
      return;
    }
    pts.forEach((pt) => {
      const card = document.createElement("article");
      card.className = "hist-card";
      const y = pt.model_y == null ? "n/a" : `${fmtInt(pt.model_y)} robotaxis`;
      const c = pt.cybercab == null ? "n/a" : `${fmtInt(pt.cybercab)} robotaxis`;
      card.innerHTML = `<strong>${esc(fmtDay(pt.date))}</strong>
        <div>In service: ${fmtInt(pt.in_service)} robotaxis (est.)</div>
        <div>Model Y: ${esc(y)}</div>
        <div>Cybercab: ${esc(c)}</div>
        <div>Source: ${esc(pt.source || "n/a")}</div>
        <div>Note: ${esc(pt.note || "n/a")}</div>`;
      host.append(card);
    });
  }

  function congestionFor(slug) {
    const pack = state.congestion || {};
    return (pack.cities && pack.cities[slug]) || null;
  }

  function congCell(rec) {
    if (!rec || rec.rank_of_101 == null || rec.delay_hours_per_auto_commuter == null) {
      return { rankText: "n/a", delayText: "n/a", sort: null, delay: null, title: "No TTI urban-area match." };
    }
    let title = rec.urban_area ? `TTI urban area: ${rec.urban_area}` : "";
    if (rec.also && rec.also.length) {
      const bits = rec.also.map((a) => `${a.urban_area}: #${a.rank_of_101}/101 · ${a.delay_hours_per_auto_commuter} hrs/commuter/yr`);
      title = (title ? `${title}. ` : "") + `Also ${bits.join("; ")}.`;
    }
    return {
      rankText: `#${rec.rank_of_101}/101`,
      delayText: `${rec.delay_hours_per_auto_commuter} hrs/commuter/yr`,
      sort: rec.rank_of_101,
      delay: rec.delay_hours_per_auto_commuter,
      title
    };
  }

  function rankRows() {
    const rows = cities().map((city) => {
      const extra = state.extras[city.slug] || {};
      const parsed = parseRankLabel(city.rank_label);
      const cong = congCell(congestionFor(city.slug));
      return {
        slug: city.slug,
        name: city.short_name || city.name,
        popRank: parsed.parts.length ? parsed.parts[0].rank : null,
        metroRank: city.metro_rank == null ? null : Number(city.metro_rank),
        line: rankBits(city).line,
        density: extra.density_per_sq_mi == null ? null : Number(extra.density_per_sq_mi),
        congestion: cong.sort,
        congestionText: cong.rankText,
        delay: cong.delay,
        delayText: cong.delayText,
        title: cong.title
      };
    });
    const { key, dir } = state.rankSort;
    const sign = dir === "desc" ? -1 : 1;
    rows.sort((a, b) => {
      if (key === "name") return sign * String(a.name).localeCompare(String(b.name), "en-US");
      const av = a[key], bv = b[key];
      if (av == null && bv == null) return String(a.name).localeCompare(String(b.name), "en-US");
      if (av == null) return 1;
      if (bv == null) return -1;
      if (av !== bv) return sign * (av - bv);
      return String(a.name).localeCompare(String(b.name), "en-US");
    });
    return rows;
  }

  function renderRanking() {
    const city = cityBySlug(state.selected);
    $("rank-lead").textContent = city ? rankBits(city).line : "";
    const head = [
      ["name", "City"],
      ["popRank", "City / metro"],
      ["density", "Density (people/sq mi)"],
      ["congestion", "Congestion ranking"],
      ["delay", "Commute delay (hrs/commuter/yr)"]
    ];
    const table = document.createElement("table");
    table.className = "rank-table";
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    head.forEach(([key, label]) => {
      const th = document.createElement("th");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sort-btn";
      btn.textContent = label;
      const on = state.rankSort.key === key;
      btn.setAttribute("aria-sort", on ? (state.rankSort.dir === "desc" ? "descending" : "ascending") : "none");
      btn.addEventListener("click", () => {
        if (state.rankSort.key === key) state.rankSort.dir = state.rankSort.dir === "asc" ? "desc" : "asc";
        else state.rankSort = { key, dir: key === "name" ? "asc" : "asc" };
        renderRanking();
      });
      th.append(btn);
      hr.append(th);
    });
    thead.append(hr);
    const tb = document.createElement("tbody");
    rankRows().forEach((row) => {
      const tr = document.createElement("tr");
      if (row.slug === state.selected) tr.className = "is-current";
      const name = document.createElement("td");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sort-btn";
      b.textContent = row.name;
      b.addEventListener("click", () => selectCity(row.slug, { scroll: true }));
      name.append(b);
      const pop = document.createElement("td");
      pop.textContent = row.line;
      const dens = document.createElement("td");
      dens.textContent = row.density == null ? "n/a" : `${fmtInt(Math.round(row.density))} people/sq mi (est.)`;
      const cong = document.createElement("td");
      cong.textContent = row.congestionText;
      cong.title = row.title;
      const delay = document.createElement("td");
      delay.textContent = row.delayText;
      delay.title = row.title;
      tr.append(name, pop, dens, cong, delay);
      tb.append(tr);
    });
    table.append(thead, tb);
    const host = $("rank-table");
    clear(host);
    host.append(table);
    const pack = state.congestion || {};
    $("rank-sources").textContent = `City ranks are incorporated places; metro ranks are metropolitan area population (Census Vintage 2025, 1 July 2025). Dallas and Fort Worth share the Dallas-Fort Worth-Arlington metro. The Bay Area metro rank is San Francisco-Oakland-Fremont; San Jose is in a separate metro. Density: people per square mile over the densest 90% of the geofence (est.), 2020 Census block groups (1 April 2020). Congestion: ${pack.source || "n/a"} (${pack.data_year || ""} data) — ${pack.metric || ""} (annual), rank among ${pack.rank_universe || "101 urban areas"}. Dallas and Fort Worth share one urban area. Bay Area uses San Francisco-Oakland; San Jose is #5/101 · 94 hrs/commuter/yr.`;
    const ranks = (state.extras[state.selected] && state.extras[state.selected].ranks) || [];
    const list = $("place-ranks");
    clear(list);
    $("places-label").hidden = !ranks.length;
    ranks.forEach((r) => {
      const li = document.createElement("li");
      li.textContent = r.name ? `#${r.rank} ${r.name}` : `#${r.rank}`;
      list.append(li);
    });
  }

  function renderSources(city) {
    const row = state.stageBySlug.get(city.slug);
    const lines = [
      `Robotaxi Tracker, retrieved ${state.history.as_of} — in-service counts (est.).`,
      "James Douma, Chicago ride-share model — saturation goal (1 per 250 people). Not affiliated with James Douma.",
      "Census 2020 blocks clipped to the current fence — residents. Census Vintage 2025 — city ranks and metro ranks.",
      `Tesla Robotaxi Safety Report, week ending 18 Oct 2026 — ${fmtInt(miPerCar())} mi/yr per car (est.).`,
      "FHWA HPMS 2024 / BTS NTAD (data as of 31 Dec 2024) — geofence road miles and VMT (mi/yr).",
      "FHWA Highway Statistics 2024 Table HM-71 — metro VMT (daily vehicle-miles × 365).",
      "EwoutH/robotaxi_stats, CC BY 4.0 — geofence outlines.",
      "OpenStreetMap contributors — basemap on the card image."
    ];
    if (row && row.source) lines.unshift(row.source);
    $("source-list").innerHTML = lines.map((l) => `<li>${esc(l)}</li>`).join("");
  }

  /* ---------- map ---------- */
  function albers(lon, lat) {
    const rad = Math.PI / 180;
    const phi1 = 29.5 * rad, phi2 = 45.5 * rad, phi0 = 37.5 * rad, lam0 = -96 * rad;
    const n = (Math.sin(phi1) + Math.sin(phi2)) / 2;
    const C = Math.cos(phi1) ** 2 + 2 * n * Math.sin(phi1);
    const rho0 = Math.sqrt(C - 2 * n * Math.sin(phi0)) / n;
    const rho = Math.sqrt(Math.max(0, C - 2 * n * Math.sin(lat * rad))) / n;
    const theta = n * (lon * rad - lam0);
    return [rho * Math.sin(theta), -(rho0 - rho * Math.cos(theta))];
  }

  function pathFromGeom(geom) {
    const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
    let d = "";
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const rings of polys) {
      for (const ring of rings) {
        ring.forEach((c, i) => {
          const [x, y] = albers(c[0], c[1]);
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          d += (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2) + " ";
        });
        d += "Z ";
      }
    }
    const padX = (maxX - minX) * 0.03, padY = (maxY - minY) * 0.03;
    return { d, bounds: { minX: minX - padX, minY: minY - padY, maxX: maxX + padX, maxY: maxY + padY } };
  }

  function decodePolyline(str) {
    const factor = 1e5;
    const coords = [];
    let index = 0, lat = 0, lng = 0;
    while (index < str.length) {
      let b, shift = 0, result = 0;
      do {
        b = str.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      lat += (result & 1) ? ~(result >> 1) : (result >> 1);
      shift = 0;
      result = 0;
      do {
        b = str.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      lng += (result & 1) ? ~(result >> 1) : (result >> 1);
      coords.push([lng / factor, lat / factor]);
    }
    return coords;
  }

  function visiblePoints() {
    return state.census.filter((p) => state.grain === "all" || p.band === "top50");
  }

  function stageOfPoint(pt) {
    if (pt.opens && state.stageBySlug.has(pt.opens)) return state.stageBySlug.get(pt.opens);
    if (pt.merged_into && state.stageBySlug.has(pt.merged_into)) return state.stageBySlug.get(pt.merged_into);
    return state.stageByName.get(String(pt.name).toLowerCase()) || null;
  }

  function regStatus(pt) {
    const code = STATE_USPS[pt.state];
    const row = code && state.laws.states[code];
    return row ? row.status : "na";
  }

  function densityOf(pt) {
    const row = state.densityById.get(pt.id);
    return row ? row.density_per_sq_mi : null;
  }

  function densityFill(d) {
    if (d == null || Number.isNaN(Number(d))) return "var(--bg-3)";
    const t = Math.max(0, Math.min(1, (Math.log10(Math.max(Number(d), 1)) - Math.log10(800)) / (Math.log10(20000) - Math.log10(800))));
    const light = document.documentElement.getAttribute("data-theme") === "light";
    const stops = light ? [[222, 34, 30], [192, 32, 34], [152, 34, 36]] : [[222, 42, 18], [192, 36, 28], [152, 38, 36]];
    const mid = t < 0.5;
    const u = mid ? t / 0.5 : (t - 0.5) / 0.5;
    const a = mid ? stops[0] : stops[1];
    const b = mid ? stops[1] : stops[2];
    const h = a[0] + (b[0] - a[0]) * u;
    const s = a[1] + (b[1] - a[1]) * u;
    const l = a[2] + (b[2] - a[2]) * u;
    return `hsl(${h.toFixed(0)} ${s.toFixed(0)}% ${l.toFixed(0)}%)`;
  }

  function pinColors(pt) {
    const stage = (stageOfPoint(pt) && stageOfPoint(pt).stage) || "nothing_yet";
    const reg = { allow: "var(--allow)", restrict: "var(--restrict)", na: "var(--muted)" }[regStatus(pt)] || "var(--muted)";
    if (state.mode === "regulation") return { fill: reg, stroke: "#111" };
    if (state.mode === "heatmap") return { fill: densityFill(densityOf(pt)), stroke: "#111" };
    if (state.mode === "layered") return { fill: densityFill(densityOf(pt)), stroke: reg };
    return { fill: STAGE_FILL[stage] || STAGE_FILL.nothing_yet, stroke: "#111" };
  }

  function originKeyForPoint(pt) {
    const opens = pt.opens || pt.merged_into;
    if (opens && state.drives.origins[opens]) return opens;
    const cid = `census-${pt.id}`;
    if (state.drives.origins[cid]) return cid;
    const slug = String(pt.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (state.drives.origins[slug]) return slug;
    return null;
  }

  function focusOriginKey() {
    if (state.mapFocusKey && state.drives.origins[state.mapFocusKey]) return state.mapFocusKey;
    return state.selected;
  }

  function userPerPx() {
    const svg = document.querySelector("#us-map svg");
    if (!svg || !state.zoom) return 1;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return state.zoom.w / 800;
    return state.zoom.w / rect.width;
  }

  function renderMap() {
    const host = $("us-map");
    clear(host);
    if (!state.mapGeom) {
      const built = pathFromGeom(state.outline.geometry);
      const b = built.bounds;
      state.mapGeom = built;
      state.zoom = { x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY };
    }
    const z = state.zoom;
    const svg = svgEl("svg", {
      class: "us-svg",
      viewBox: `${z.x} ${z.y} ${z.w} ${z.h}`,
      role: "img",
      "aria-label": "Mainland United States with city markers"
    });
    svg.append(svgEl("path", {
      class: "land",
      d: state.mapGeom.d,
      fill: document.documentElement.getAttribute("data-theme") === "light" ? "#d5dbe3" : "#243044",
      stroke: document.documentElement.getAttribute("data-theme") === "light" ? "#4c5968" : "#8ea0b5",
      "stroke-width": 1,
      "vector-effect": "non-scaling-stroke"
    }));
    const routes = svgEl("g", { id: "route-layer" });
    svg.append(routes);
    const pins = svgEl("g", { id: "pin-layer" });
    svg.append(pins);
    host.append(svg);
    drawRoutes(routes);
    drawPins(pins);
    svg.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const pt = svgPoint(svg, ev.clientX, ev.clientY);
      zoomAt(pt.x, pt.y, ev.deltaY < 0 ? 0.85 : 1.18);
    }, { passive: false });
    let drag = null;
    svg.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest && ev.target.closest(".pin")) return;
      drag = { x: ev.clientX, y: ev.clientY, vb: { ...state.zoom } };
      svg.setPointerCapture(ev.pointerId);
    });
    svg.addEventListener("pointermove", (ev) => {
      if (!drag) return;
      const rect = svg.getBoundingClientRect();
      const dx = (ev.clientX - drag.x) * (drag.vb.w / rect.width);
      const dy = (ev.clientY - drag.y) * (drag.vb.h / rect.height);
      state.zoom = clampZoom({ x: drag.vb.x - dx, y: drag.vb.y - dy, w: drag.vb.w, h: drag.vb.h });
      applyViewBox();
    });
    svg.addEventListener("pointerup", () => { drag = null; });
    renderLegend();
    renderRoutesList();
    renderCaption();
  }

  function svgPoint(svg, clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const z = state.zoom;
    return {
      x: z.x + ((clientX - rect.left) / rect.width) * z.w,
      y: z.y + ((clientY - rect.top) / rect.height) * z.h
    };
  }

  function clampZoom(z) {
    const b = state.mapGeom.bounds;
    const cx = Math.min(b.maxX, Math.max(b.minX, z.x + z.w / 2));
    const cy = Math.min(b.maxY, Math.max(b.minY, z.y + z.h / 2));
    return { x: cx - z.w / 2, y: cy - z.h / 2, w: z.w, h: z.h };
  }

  function zoomAt(sx, sy, factor) {
    if (!state.zoom || !state.mapGeom) return;
    const z = state.zoom;
    const full = state.mapGeom.bounds;
    const fullW = full.maxX - full.minX;
    let w2 = z.w * factor;
    const minW = fullW / 12;
    w2 = Math.max(minW, Math.min(fullW, w2));
    const h2 = w2 * (z.h / z.w);
    const rx = (sx - z.x) / z.w;
    const ry = (sy - z.y) / z.h;
    state.zoom = clampZoom({ x: sx - rx * w2, y: sy - ry * h2, w: w2, h: h2 });
    applyViewBox();
  }

  function applyViewBox() {
    const svg = document.querySelector("#us-map svg");
    if (!svg || !state.zoom) return;
    const z = state.zoom;
    svg.setAttribute("viewBox", `${z.x} ${z.y} ${z.w} ${z.h}`);
    drawPins(svg.querySelector("#pin-layer"));
  }

  function drawRoutes(group) {
    clear(group);
    const key = focusOriginKey();
    const origin = state.drives.origins[key];
    if (!origin) return;
    (origin.routes || []).forEach((route) => {
      if (!route.geometry) return;
      const coords = decodePolyline(route.geometry);
      const d = coords.map((c, i) => {
        const [x, y] = albers(c[0], c[1]);
        return (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
      }).join(" ");
      group.append(svgEl("path", {
        d, fill: "none", stroke: "var(--accent)", "stroke-width": 1.5,
        "stroke-dasharray": "5 4", "vector-effect": "non-scaling-stroke"
      }));
    });
  }

  function pinRadiusPx(pop) {
    const p = Number(pop) || 0;
    if (p >= 3000000) return 11;
    if (p >= 1000000) return 8.5;
    if (p >= 500000) return 6.5;
    return 5;
  }

  function drawPins(group) {
    if (!group) return;
    clear(group);
    const upp = userPerPx();
    const selectedSlug = state.selected;
    visiblePoints().forEach((pt) => {
      const [x, y] = albers(pt.lon, pt.lat);
      const pop = pt.metro_pop || pt.city_pop;
      const r = pinRadiusPx(pop) * upp;
      const colors = pinColors(pt);
      const g = svgEl("g", { class: "pin", tabindex: "0", role: "button" });
      const stage = (stageOfPoint(pt) && stageOfPoint(pt).stage) || "nothing_yet";
      const label = `${pt.name}, ${STAGE_NAME[stage] || stage}, ${pt.city_pop ? fmtInt(pt.city_pop) + " people" : "population n/a"}`;
      g.setAttribute("aria-label", label);
      const opens = pt.opens || pt.merged_into;
      const selected = opens && opens === selectedSlug;
      if (pt.metro_pop != null) {
        g.append(svgEl("rect", {
          x: x - r, y: y - r, width: r * 2, height: r * 2, rx: r * 0.35,
          fill: colors.fill, stroke: selected ? "var(--focus)" : colors.stroke, "stroke-width": selected ? 2.5 : 1,
          "vector-effect": "non-scaling-stroke"
        }));
      } else {
        g.append(svgEl("circle", {
          cx: x, cy: y, r, fill: colors.fill, stroke: selected ? "var(--focus)" : colors.stroke,
          "stroke-width": selected ? 2.5 : 1, "vector-effect": "non-scaling-stroke"
        }));
      }
      const activate = () => focusPin(pt);
      g.addEventListener("click", (ev) => { ev.stopPropagation(); activate(); });
      g.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); activate(); }
      });
      group.append(g);
    });
  }

  function focusPin(pt) {
    const opens = pt.opens || pt.merged_into;
    const key = originKeyForPoint(pt);
    if (opens && cityBySlug(opens)) {
      selectCity(opens, { scroll: false });
      return;
    }
    state.mapFocusKey = key || state.selected;
    const svg = document.querySelector("#us-map svg");
    if (svg) {
      drawRoutes(svg.querySelector("#route-layer"));
      drawPins(svg.querySelector("#pin-layer"));
    }
    renderRoutesList();
    renderCaption(pt);
  }

  function renderCaption(pt) {
    const cap = $("map-caption");
    if (pt && !(pt.opens || pt.merged_into)) {
      const dens = densityOf(pt);
      const stage = stageOfPoint(pt);
      cap.textContent = `${pt.name}, ${pt.state}. ${STAGE_NAME[(stage && stage.stage) || "nothing_yet"]}. City population ${pt.city_pop ? fmtInt(pt.city_pop) + " people" : "n/a"}. ${pt.metro_name ? pt.metro_name + " metro population " + fmtInt(pt.metro_pop) + " people." : "No metro population."} ${dens == null ? "Density n/a." : "Density " + fmtInt(Math.round(dens)) + " people/sq mi (est.)."} No geofence card. The city card still shows ${cityBySlug(state.selected).short_name}.`;
      return;
    }
    const city = cityBySlug(state.selected);
    const census = state.census.find((p) => p.opens === city.slug) || state.census.find((p) => p.name === city.short_name);
    const dens = census ? densityOf(census) : (state.extras[city.slug] && state.extras[city.slug].density_per_sq_mi);
    cap.textContent = `${city.title}. ${rankBits(city).line}. ${census && census.city_pop ? "City population " + fmtInt(census.city_pop) + " people. " : ""}${city.metro_name} metro population ${fmtInt(city.metro_pop)} people. ${dens == null ? "Urban density n/a." : "Urban density " + fmtInt(Math.round(Number(dens))) + " people/sq mi (est.)."} 4-hour drives from this place are listed below.`;
  }

  function renderLegend() {
    const host = $("map-legend");
    clear(host);
    const add = (color, text) => {
      const s = document.createElement("span");
      s.innerHTML = `<span class="swatch" style="background:${color}"></span>${esc(text)}`;
      host.append(s);
    };
    if (state.mode === "blank") {
      add(STAGE_FILL.nothing_yet, "nothing yet");
      add(STAGE_FILL.prep, "rumors or prep");
      add(STAGE_FILL.other_companies, "other companies");
      add(STAGE_FILL.tesla_live, "Tesla Robotaxi live");
    } else if (state.mode === "regulation") {
      add("var(--allow)", "allow");
      add("var(--restrict)", "restrict");
      add("var(--muted)", "n/a");
    } else {
      add(densityFill(800), "under 1,000 people/sq mi (est.)");
      add(densityFill(5000), "about 5,000 people/sq mi (est.)");
      add(densityFill(15000), "over 15,000 people/sq mi (est.)");
      if (state.mode === "layered") {
        add("var(--allow)", "ring: allow");
        add("var(--restrict)", "ring: restrict");
        add("var(--muted)", "ring: n/a");
      }
    }
    const note = document.createElement("span");
    note.textContent = "Square: has a metro population. Circle: city population only.";
    host.append(note);
  }

  function renderRoutesList() {
    const host = $("routes");
    clear(host);
    const key = focusOriginKey();
    const origin = key && state.drives.origins[key];
    const title = document.createElement("h3");
    title.textContent = origin ? `4-hour drives from ${origin.name}` : "4-hour drives";
    host.append(title);
    const note = document.createElement("p");
    note.className = "fine";
    note.textContent = "Cached OSRM driving routes, 30 Nov 2026 (est.). Hours are drive time. Miles are international miles (1 mi = 1.609344 km). A route is listed only when the drive is within 4 hours.";
    host.append(note);
    if (!origin || !(origin.routes || []).length) {
      const p = document.createElement("p");
      p.textContent = "n/a — no cached route within 4 hours.";
      host.append(p);
      return;
    }
    const ul = document.createElement("ul");
    ul.className = "route-list";
    origin.routes.slice().sort((a, b) => a.hr - b.hr).forEach((r) => {
      const li = document.createElement("li");
      li.textContent = `${r.name} · ${r.hr} hr (est.) · ${r.mi} mi`;
      ul.append(li);
    });
    host.append(ul);
  }

  function renderLaws() {
    $("laws-rule").textContent = `${state.laws.rule} Source: ${state.laws.source} (${state.laws.as_of}).`;
    const host = $("laws-list");
    clear(host);
    Object.keys(state.laws.states).sort().forEach((code) => {
      const row = state.laws.states[code];
      const div = document.createElement("div");
      div.className = "law-row";
      const color = row.status === "allow" ? "var(--allow)" : row.status === "restrict" ? "var(--restrict)" : "var(--muted)";
      div.innerHTML = `<strong>${esc(code)}</strong> <span style="color:${color}">${esc(row.status)}</span> <span>${esc(row.operation || "n/a")}. ${esc(row.driver || "Driver rule n/a.")}</span>`;
      host.append(div);
    });
  }

  /* ---------- growth chart ---------- */
  function chartCities() {
    return sortedCities().filter((c) => state.chartOn.has(c.slug));
  }

  function renderGrowthPicker() {
    const host = $("growth-picker");
    clear(host);
    sortedCities().forEach((city) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (state.chartOn.has(city.slug) ? " is-on" : "");
      b.textContent = city.short_name || city.name;
      b.style.borderColor = state.chartOn.has(city.slug) ? colorFor(city.slug) : "";
      b.setAttribute("aria-pressed", state.chartOn.has(city.slug) ? "true" : "false");
      b.addEventListener("click", () => {
        if (state.chartOn.has(city.slug)) state.chartOn.delete(city.slug);
        else state.chartOn.add(city.slug);
        renderGrowthPicker();
        renderChart();
      });
      host.append(b);
    });
  }

  function renderSlider() {
    const city = cityBySlug(state.selected);
    const host = $("growth-slider");
    clear(host);
    if (!city) return;
    const measured = canMeasure(city.slug) ? fitOf(city.slug).weekly : null;
    const applied = projectionWeekly(city.slug);
    const p = document.createElement("p");
    p.id = "slider-readout";
    if (measured == null && !state.projectNa[city.slug]) {
      p.textContent = `${city.short_name}: dashed line is n/a until you set a rate. The city card stays n/a.`;
    } else if (state.customRate[city.slug] != null && (measured != null || state.projectNa[city.slug])) {
      p.textContent = `${city.short_name}: custom projection ${fmtRate(state.customRate[city.slug])} (est.). ${measured == null ? "No fitted rate." : "Measured rate on the card stays " + fmtRate(measured) + " (est.)."}`;
    } else if (measured != null && measured > WEEKLY_CAP) {
      p.textContent = `${city.short_name}: measured ${fmtRate(measured)} (est.). Dashed line uses the 5%/wk cap (est.).`;
    } else if (applied != null) {
      p.textContent = `${city.short_name}: dashed line ${fmtRate(applied)} (est.).`;
    } else p.textContent = `${city.short_name}: dashed line n/a.`;
    host.append(p);
    if (!canMeasure(city.slug)) {
      const label = document.createElement("label");
      label.className = "check";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = !!state.projectNa[city.slug];
      label.append(box, document.createTextNode(" Project this city with the slider rate (est.). Off until checked."));
      box.addEventListener("change", () => {
        state.projectNa[city.slug] = box.checked;
        if (!box.checked) delete state.customRate[city.slug];
        else if (state.customRate[city.slug] == null) state.customRate[city.slug] = WEEKLY_CAP;
        renderSlider();
        renderChart();
      });
      host.append(label);
    }
    const row = document.createElement("div");
    row.className = "slider-row";
    const range = document.createElement("input");
    range.type = "range";
    range.min = "0";
    range.max = "15";
    range.step = "0.1";
    range.setAttribute("aria-label", `Projection rate for ${city.short_name}, percent per week`);
    const start = state.customRate[city.slug] != null
      ? state.customRate[city.slug]
      : (measured != null ? Math.min(measured, WEEKLY_CAP) : WEEKLY_CAP);
    range.value = String((start * 100).toFixed(1));
    range.disabled = !canMeasure(city.slug) && !state.projectNa[city.slug];
    range.addEventListener("input", () => {
      state.customRate[city.slug] = Number(range.value) / 100;
      if (!canMeasure(city.slug)) state.projectNa[city.slug] = true;
      const readout = $("slider-readout");
      if (readout) readout.textContent = `${city.short_name}: custom projection ${fmtRate(state.customRate[city.slug])} (est.).`;
      renderChart();
    });
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "toggle";
    reset.textContent = "Reset rate";
    reset.addEventListener("click", () => {
      delete state.customRate[city.slug];
      if (!canMeasure(city.slug)) state.projectNa[city.slug] = false;
      renderSlider();
      renderChart();
    });
    row.append(range, reset);
    host.append(row);
    const hint = document.createElement("p");
    hint.className = "fine";
    const mo = measured > 0 ? (Math.LN2 / Math.log(1 + (applied || measured)) / 4.345) : null;
    hint.textContent = mo ? `At the dashed-line rate, the fleet doubles about every ${mo.toFixed(1)} months (est.).` : "Doubling time n/a without a positive rate.";
    host.append(hint);
  }

  function renderChart() {
    const host = $("chart");
    clear(host);
    const expanded = $("growth").classList.contains("is-expanded");
    const W = 860, H = expanded ? 520 : 380;
    const m = { l: 64, r: 16, t: 16, b: 36 };
    const svg = svgEl("svg", { class: "chart-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Fleet saturation over time" });
    const plotW = W - m.l - m.r, plotH = H - m.t - m.b;
    const shown = chartCities().filter((c) => goalK(c) && (points(c.slug).length || projectionWeekly(c.slug) != null));
    const x0 = new Date(2026, 5, 1);
    const x1 = new Date(2030, 0, 1);
    const relMax = shown.reduce((mx, c) => {
      const pts = points(c.slug);
      if (!pts.length) return mx;
      return Math.max(mx, (x1 - parseISO(pts[0].date)) / (7 * 86400000));
    }, 52);
    const yOfPct = (pct) => {
      const p = Math.max(0, pct);
      if (state.yscale === "log") {
        const lo = Math.log10(0.2), hi = Math.log10(100);
        const v = Math.log10(Math.max(p, 0.2));
        return m.t + (1 - (v - lo) / (hi - lo)) * plotH;
      }
      return m.t + (1 - Math.min(100, p) / 100) * plotH;
    };
    const xOfDate = (d) => m.l + ((d - x0) / (x1 - x0)) * plotW;
    const xOfWeek = (w) => m.l + (w / relMax) * plotW;
    [2.5, 16, 50, 84].forEach((mark) => {
      const y = yOfPct(mark);
      svg.append(svgEl("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: "var(--line)", "stroke-width": 1 }));
      const t = svgEl("text", { x: m.l - 8, y: y + 4, "text-anchor": "end", fill: "currentColor", "font-size": 11 });
      t.textContent = `${mark}%`;
      svg.append(t);
    });
    const readoutPts = [];
    shown.forEach((city) => {
      const K = goalK(city);
      const color = colorFor(city.slug);
      const pts = points(city.slug);
      if (pts.length) {
        const d = pts.map((p, i) => {
          const pct = (p.in_service / K) * 100;
          const x = state.timeline === "relative" ? xOfWeek((parseISO(p.date) - parseISO(pts[0].date)) / (7 * 86400000)) : xOfDate(parseISO(p.date));
          const y = yOfPct(pct);
          readoutPts.push({ x, y, text: `${city.short_name} · ${fmtDay(p.date)} · ${fmtInt(p.in_service)} robotaxis · ${fmtPctWhole(pct) || "<1%"} of goal` });
          return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
        }).join(" ");
        svg.append(svgEl("path", { d, fill: "none", stroke: color, "stroke-width": 2, "vector-effect": "non-scaling-stroke" }));
      }
      const weekly = projectionWeekly(city.slug);
      const last = pts[pts.length - 1];
      if (weekly != null && last && K > last.in_service) {
        const r = rFromWeekly(weekly, last.in_service, K);
        const start = parseISO(last.date);
        let d = "";
        const steps = 48;
        for (let i = 0; i <= steps; i++) {
          const dt = new Date(start.getTime() + (x1 - start) * (i / steps));
          const years = (dt - start) / (365.25 * 86400000);
          const N = logisticN(Math.max(0, years), last.in_service, K, r);
          const pct = (N / K) * 100;
          const x = state.timeline === "relative"
            ? xOfWeek((dt - parseISO(pts[0].date)) / (7 * 86400000))
            : xOfDate(dt);
          const y = yOfPct(pct);
          d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)} `;
        }
        svg.append(svgEl("path", {
          d, fill: "none", stroke: color, "stroke-width": 2, "stroke-dasharray": "6 4", "vector-effect": "non-scaling-stroke"
        }));
      }
    });
    const axis = svgEl("text", { x: m.l, y: H - 8, fill: "currentColor", "font-size": 12 });
    axis.textContent = state.timeline === "relative" ? "Weeks since first published count" : "Calendar time · Jun 2026–Jan 2030";
    svg.append(axis);
    const ylab = svgEl("text", { x: 14, y: m.t + 12, fill: "currentColor", "font-size": 12 });
    ylab.textContent = "Percent of Douma goal";
    svg.append(ylab);
    host.append(svg);
    const read = document.createElement("p");
    read.className = "caption";
    read.id = "chart-readout";
    read.textContent = "Solid lines are published counts. Dashed lines are the logistic projection (est.). Move the pointer on the chart for a count.";
    host.append(read);
    const legend = document.createElement("div");
    legend.className = "legend";
    shown.forEach((c) => {
      const s = document.createElement("span");
      s.innerHTML = `<span class="swatch" style="background:${colorFor(c.slug)}"></span>${esc(c.short_name)}`;
      legend.append(s);
    });
    host.append(legend);
    svg.addEventListener("pointermove", (ev) => {
      const rect = svg.getBoundingClientRect();
      const px = ((ev.clientX - rect.left) / rect.width) * W;
      const py = ((ev.clientY - rect.top) / rect.height) * H;
      let best = null, bestD = 28;
      readoutPts.forEach((p) => {
        const dist = Math.hypot(p.x - px, p.y - py);
        if (dist < bestD) { best = p; bestD = dist; }
      });
      read.textContent = best ? best.text : "Solid lines are published counts. Dashed lines are the logistic projection (est.).";
    });
    renderFleetLine();
  }

  function renderFleetLine() {
    const included = sortedCities().filter((c) => projectionWeekly(c.slug) != null && goalK(c) && latestCount(c) != null);
    const el = $("fleet-50");
    if (!included.length) {
      el.textContent = "50% of combined Douma goals: n/a — no city has a projection rate.";
      return;
    }
    const Ks = included.reduce((s, c) => s + goalK(c), 0);
    const target = 0.5 * Ks;
    const now = included.reduce((s, c) => s + Number(latestCount(c)), 0);
    const N_at = (date) => included.reduce((s, c) => {
      const pts = points(c.slug);
      const last = pts[pts.length - 1];
      const weekly = projectionWeekly(c.slug);
      const K = goalK(c);
      if (!last || date <= parseISO(last.date)) return s + (last ? last.in_service : 0);
      const r = rFromWeekly(weekly, last.in_service, K);
      const years = (date - parseISO(last.date)) / (365.25 * 86400000);
      return s + logisticN(years, last.in_service, K, r);
    }, 0);
    let label = "n/a";
    if (now >= target) label = fmtMonth(AS_OF);
    else {
      let lo = AS_OF.getTime(), hi = new Date(2036, 0, 1).getTime();
      if (N_at(new Date(hi)) < target) label = "after Jan 2036 (est.)";
      else {
        for (let i = 0; i < 40; i++) {
          const mid = (lo + hi) / 2;
          if (N_at(new Date(mid)) >= target) hi = mid; else lo = mid;
        }
        label = `${fmtMonth(new Date(hi))} (est.)`;
      }
    }
    const names = included.map((c) => c.short_name).join(", ");
    el.textContent = `50% of the combined Douma goal for cities with a dashed line (${names}): ${label}. That is ${fmtInt(Math.round(target))} robotaxis (est.). Today those fences sum to ${fmtInt(Math.round(now))} robotaxis (est.).`;
  }

  function periodWeekly(a, b) {
    const days = Math.round((parseISO(b.date) - parseISO(a.date)) / 86400000);
    if (days <= 0 || !(a.in_service > 0) || !(b.in_service > 0)) return null;
    return { weekly: Math.pow(b.in_service / a.in_service, 7 / days) - 1, days };
  }

  function renderHistory() {
    const host = $("history-table");
    clear(host);
    sortedCities().forEach((city) => {
      const pts = points(city.slug);
      const h = document.createElement("h3");
      h.textContent = city.short_name || city.name;
      host.append(h);
      if (!pts.length) {
        const p = document.createElement("p");
        p.className = "na";
        const fit = fitOf(city.slug);
        p.textContent = (fit && fit.note) || "no published in-service count";
        host.append(p);
        return;
      }
      pts.forEach((p, i) => {
        const prev = i ? pts[i - 1] : null;
        const g = prev ? periodWeekly(prev, p) : null;
        const card = document.createElement("article");
        card.className = "hist-card";
        const rate = g ? `${(g.weekly * 100).toFixed(1)}%/wk over ${g.days} days` : "n/a";
        card.innerHTML = `<div>Date: ${esc(fmtDay(p.date))}</div>
          <div>In service: ${fmtInt(p.in_service)} robotaxis (est.)</div>
          <div>Model Y: ${p.model_y == null ? "n/a" : fmtInt(p.model_y) + " robotaxis"}</div>
          <div>Cybercab: ${p.cybercab == null ? "n/a" : fmtInt(p.cybercab) + " robotaxis"}</div>
          <div>Period growth: ${esc(rate)}</div>
          <div>Source: ${esc(p.source || "n/a")}</div>
          <div>Note: ${esc(p.note || "n/a")}</div>`;
        host.append(card);
      });
    });
  }

  function renderGrowth() {
    renderGrowthPicker();
    renderSlider();
    renderChart();
    renderHistory();
  }

  function selectCity(slug, opts) {
    if (!cityBySlug(slug)) return;
    state.selected = slug;
    state.mapFocusKey = slug;
    const url = new URL(location.href);
    if (url.hash !== `#${slug}`) {
      url.hash = slug;
      history.replaceState(null, "", url);
    }
    renderOverview();
    renderCities();
    renderCity();
    const svg = document.querySelector("#us-map svg");
    if (svg) {
      drawRoutes(svg.querySelector("#route-layer"));
      drawPins(svg.querySelector("#pin-layer"));
    }
    renderRoutesList();
    renderCaption();
    renderSlider();
    renderChart();
    if (opts && opts.scroll) $("city").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function bindStatic() {
    document.querySelectorAll("[data-frame]").forEach((frame) => {
      const btn = frame.querySelector(":scope > .corner-cluster .frame-toggle");
      if (!btn || btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const collapsed = frame.classList.toggle("is-collapsed");
        btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
        btn.setAttribute("aria-label", collapsed ? "Expand section" : "Collapse section");
        btn.textContent = collapsed ? "▸" : "▾";
      });
    });
    document.querySelectorAll(".info-btn").forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const panel = document.getElementById(btn.getAttribute("aria-controls"));
        if (!panel) return;
        panel.hidden = !panel.hidden;
        btn.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
        const frame = btn.closest("[data-frame]");
        if (!panel.hidden && frame && frame.classList.contains("is-collapsed")) {
          frame.querySelector(":scope > .corner-cluster .frame-toggle").click();
        }
      });
    });
    $("theme-select").value = document.documentElement.getAttribute("data-theme") || "dark";
    $("theme-select").addEventListener("change", (ev) => {
      document.documentElement.setAttribute("data-theme", ev.target.value);
      try { localStorage.setItem("v2-theme", ev.target.value); } catch (e) {}
      renderMap();
      renderChart();
    });
    $("map-mode").addEventListener("change", (ev) => { state.mode = ev.target.value; renderMap(); });
    $("map-grain").addEventListener("change", (ev) => { state.grain = ev.target.value; renderMap(); });
    $("zoom-in").addEventListener("click", () => {
      const z = state.zoom;
      zoomAt(z.x + z.w / 2, z.y + z.h / 2, 0.8);
    });
    $("zoom-out").addEventListener("click", () => {
      const z = state.zoom;
      zoomAt(z.x + z.w / 2, z.y + z.h / 2, 1.25);
    });
    $("zoom-reset").addEventListener("click", () => {
      if (!state.mapGeom) return;
      const b = state.mapGeom.bounds;
      state.zoom = { x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY };
      applyViewBox();
    });
    $("map-expand").addEventListener("click", () => {
      const on = $("map").classList.toggle("is-expanded");
      $("map-expand").setAttribute("aria-pressed", on ? "true" : "false");
      $("map-expand").textContent = on ? "↙" : "⤢";
      applyViewBox();
    });
    $("city-expand").addEventListener("click", () => {
      const on = $("city").classList.toggle("is-expanded");
      $("city-expand").setAttribute("aria-pressed", on ? "true" : "false");
      $("city-expand").textContent = on ? "↙" : "⤢";
    });
    $("chart-expand").addEventListener("click", () => {
      const on = $("growth").classList.toggle("is-expanded");
      $("chart-expand").setAttribute("aria-pressed", on ? "true" : "false");
      $("chart-expand").textContent = on ? "↙" : "⤢";
      renderChart();
    });
    document.querySelectorAll("[data-yscale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.yscale = btn.getAttribute("data-yscale");
        document.querySelectorAll("[data-yscale]").forEach((b) => b.classList.toggle("is-on", b === btn));
        renderChart();
      });
    });
    document.querySelectorAll("[data-timeline]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.timeline = btn.getAttribute("data-timeline");
        document.querySelectorAll("[data-timeline]").forEach((b) => b.classList.toggle("is-on", b === btn));
        renderChart();
      });
    });
    window.addEventListener("resize", () => {
      const svg = document.querySelector("#us-map svg");
      if (svg) drawPins(svg.querySelector("#pin-layer"));
    });
    window.addEventListener("hashchange", () => {
      const slug = decodeURIComponent((location.hash || "").replace(/^#/, ""));
      if (cityBySlug(slug) && slug !== state.selected) selectCity(slug, { scroll: false });
    });
  }

  async function getJSON(name) {
    const res = await fetch(DATA + name);
    if (!res.ok) throw new Error(`${name} returned HTTP ${res.status}`);
    return res.json();
  }

  async function boot() {
    const names = [
      "cards.json", "fence_extras.json", "city_history.json", "robotaxi_stage.json",
      "congestion_tti_2025.json", "us_census_points.json", "us-outline.geojson",
      "av_state_laws.json", "us_urban_density.json", "metro_vmt_hm71.json",
      "metro-card-maps.json", "drive_range_4hr.json"
    ];
    const files = await Promise.all(names.map(getJSON));
    const [cards, extras, history, stage, congestion, census, outline, laws, density, metroVmt, metroMaps, drives] = files;
    state.cards = cards;
    state.extras = extras.cities || {};
    state.history = history;
    state.congestion = congestion;
    state.census = census.points || [];
    state.outline = outline;
    state.laws = laws;
    state.metroVmt = metroVmt.cities || {};
    state.metroMaps = metroMaps.cities || {};
    state.drives = drives;
    (density.points || []).forEach((p) => state.densityById.set(p.id, p));
    (stage.cities || []).forEach((row) => {
      if (row.slug) state.stageBySlug.set(row.slug, row);
      (row.names || [row.name]).forEach((n) => state.stageByName.set(String(n).toLowerCase(), row));
    });
    sortedCities().forEach((c) => { if (points(c.slug).length) state.chartOn.add(c.slug); });
    const hash = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    const fromHash = cityBySlug(hash);
    state.selected = (fromHash || sortedCities()[0]).slug;
    state.mapFocusKey = state.selected;
    bindStatic();
    renderOverview();
    renderMap();
    renderCities();
    renderCity();
    renderGrowth();
    renderLaws();
    $("status").textContent = `Data as of ${history.as_of} for counts. ${cards.card_version} card images.`;
    if (!fromHash) {
      const url = new URL(location.href);
      url.hash = state.selected;
      window.history.replaceState(null, "", url);
    }
  }

  boot().catch((err) => {
    const status = $("status");
    status.classList.add("error");
    status.textContent = `Could not load data files (${err.message}). Open this page from the site root so v2 can read ../geofences/data/.`;
  });
})();
