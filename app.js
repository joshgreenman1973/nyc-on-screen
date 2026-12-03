/* New York City on screen — a century of filming locations */

const DECADES = [1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];

const ERAS = {
  all: {
    title: "Every era",
    blurb: "Nearly a century of New York filming locations, mapped to the block. Scrub the timeline below to see where the camera pointed, decade by decade.",
  },
  1930: {
    title: "The skyline speaks",
    blurb: "Sound is new and cameras are heavy, so the city mostly arrives as a backdrop or a model. King Kong climbs a Hollywood model of the two-year-old Empire State Building. The real streets stay largely off limits.",
  },
  1940: {
    title: "The location revolution",
    blurb: "The Naked City drags the camera out of the studio and onto real streets and bridges. Postwar New York becomes a documentary subject, from the Macy's parade to the Lower East Side.",
  },
  1950: {
    title: "Neon and shadow",
    blurb: "Times Square noir and Midtown power lunches, from Sweet Smell of Success to a billowing white dress over a subway grate.",
  },
  1960: {
    title: "Uptown glamour, first cracks",
    blurb: "Holly Golightly window-shops at Tiffany's while West Side Story dances through tenements being torn down for Lincoln Center.",
  },
  1970: {
    title: "The dangerous city",
    blurb: "Fiscal crisis, graffiti and grindhouse. The French Connection, Taxi Driver, Dog Day Afternoon and Saturday Night Fever are shot on the streets of a broke, gritty city.",
  },
  1980: {
    title: "Money and the margins",
    blurb: "Wall Street greed and Bedford-Stuyvesant heat. As Gordon Gekko works the Financial District, hip-hop is born in the Bronx and Do the Right Thing plays out on a single Brooklyn block.",
  },
  1990: {
    title: "The rom-com city",
    blurb: "Crime falls and the camera relaxes. Nora Ephron's Upper West Side, Katz's Deli and a Friends stoop in the West Village show a warmer, safer city.",
  },
  2000: {
    title: "After the towers",
    blurb: "Spider-Man swings over a tourist Manhattan while 25th Hour dwells on ground zero.",
  },
  2010: {
    title: "Prestige and tax credits",
    blurb: "Production booms on the back of state incentives, and television moves into the outer boroughs. Succession's glass towers, the Joker's Bronx staircase and Uncut Gems' Diamond District define the look.",
  },
  2020: {
    title: "The streaming city",
    blurb: "In the Heights fills a Washington Heights pool and Only Murders haunts an Upper West Side co-op as prestige series treat the whole city as a standing set.",
  },
};

const TILE_URL = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_2r82_1_ae4e70b6166057bc41b89638";
const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

const state = { decade: "all", type: "all", query: "", playing: false, playTimer: null, permits: false };
let LOCS = [];
let LINKS = { lived: {}, lit: {}, lit_now: null, sets: {} }; // from scripts/build_links.py
let linkLayer;
const HOMES_URL = "https://joshgreenman1973.github.io/nyc-fictional-homes/";
const CINEMAS_URL = "https://joshgreenman1973.github.io/movie-theaters-nyc/";
// Same rule as build_links.py: lowercase, drop a leading article, keep letters and digits.
const norm = (s) => String(s || "").toLowerCase().trim().replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9]/g, "");
const miles = (a, b, c, d) => {
  const R = 3958.8, r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
const fmtMi = (m) => (m < 0.1 ? "less than a tenth of a mile" : `${m < 10 ? m.toFixed(1) : Math.round(m)} mile${m.toFixed(1) === "1.0" ? "" : "s"}`);
let PERMITS = null;
let map, markerLayer, permitLayer;
const markerById = new Map();

const $ = (sel) => document.querySelector(sel);

init();

async function init() {
  map = L.map("map", { zoomControl: false, attributionControl: true }).setView([40.728, -73.965], 12);
  L.control.zoom({ position: "bottomleft" }).addTo(map);
  L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19, subdomains: "abcd" }).addTo(map);
  permitLayer = L.layerGroup().addTo(map); // below the curated pins
  linkLayer = L.layerGroup().addTo(map);
  markerLayer = L.layerGroup().addTo(map);
  setTimeout(() => map.invalidateSize(), 250);

  try {
    const res = await fetch("data/locations.json");
    const data = await res.json();
    LOCS = data.locations.filter((l) => l.lat != null && l.lng != null);
    window.__META = data.meta;
  } catch (e) {
    $("#era-blurb").textContent = "Could not load location data.";
    return;
  }

  try {
    const r = await fetch("data/links.json");
    if (r.ok) LINKS = await r.json();
  } catch (e) { /* the map works without the cross-links */ }

  buildScrubber();
  buildAboutContent();
  wireControls();
  render();
  readHash();
  window.addEventListener("hashchange", readHash);
}

// #q=Taxi%20Driver runs a search (links from the sibling maps land here)
function readHash() {
  const m = location.hash.match(/[#&]q=([^&]+)/);
  if (!m) return;
  const q = decodeURIComponent(m[1]);
  $("#search").value = q;
  state.query = q;
  state.decade = "all";
  highlightTicks();
  render();
  const hits = visibleLocs();
  if (hits.length === 1) flyTo(hits[0]);
  else if (hits.length) map.fitBounds(L.latLngBounds(hits.map((l) => [l.lat, l.lng])).pad(0.3), { maxZoom: 15 });
}

function decadeOf(year) { return Math.floor(year / 10) * 10; }

function countsByDecade() {
  const c = {};
  DECADES.forEach((d) => (c[d] = 0));
  LOCS.forEach((l) => { const d = decadeOf(l.year); if (c[d] != null) c[d]++; });
  return c;
}

function buildScrubber() {
  const track = $("#scrubber-track");
  const counts = countsByDecade();
  const max = Math.max(...Object.values(counts));

  // "All" tick first
  track.innerHTML = "";
  const allTick = makeTick("all", "All", 1, max, true);
  track.appendChild(allTick);

  DECADES.forEach((d) => {
    track.appendChild(makeTick(String(d), `'${String(d).slice(2)}`, counts[d], max, false));
  });
  highlightTicks();
}

function makeTick(value, label, count, max, isAll) {
  const tick = document.createElement("div");
  tick.className = "tick" + (isAll ? " all-tick" : "");
  tick.dataset.decade = value;
  const h = isAll ? 100 : 14 + Math.round((count / max) * 86);
  tick.innerHTML = `<div class="tick-bar" style="height:${h}%"></div><span class="tick-label">${label}</span>`;
  tick.title = isAll ? "All eras" : `${value}s — ${count} location${count === 1 ? "" : "s"}`;
  tick.addEventListener("click", () => { stopPlay(); setDecade(value); });
  return tick;
}

function highlightTicks() {
  document.querySelectorAll(".tick").forEach((t) => {
    t.classList.toggle("is-active", t.dataset.decade === String(state.decade));
  });
}

function setDecade(value) {
  state.decade = value;
  highlightTicks();
  render();
}

function visibleLocs() {
  return LOCS.filter((l) => {
    if (state.decade !== "all" && decadeOf(l.year) !== Number(state.decade)) return false;
    if (state.type !== "all" && l.type !== state.type) return false;
    if (state.query) {
      const q = state.query.toLowerCase();
      const hay = `${l.title} ${l.place} ${l.neighborhood} ${l.borough} ${l.address} ${l.year}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function render() {
  const locs = visibleLocs();
  markerLayer.clearLayers();
  markerById.clear();

  locs.forEach((l) => {
    const icon = L.divIcon({
      className: "",
      html: `<div class="loc-marker ${l.type}"></div>`,
      iconSize: [12, 12],
      iconAnchor: [6, 6],
    });
    const m = L.marker([l.lat, l.lng], { icon, title: `${l.title} (${l.year})` });
    m.bindPopup(popupHtml(l), { maxWidth: 300, minWidth: 230 });
    m.on("popupopen", () => drawLived(l));
    m.on("popupclose", clearLived);
    m.addTo(markerLayer);
    markerById.set(l.id, m);
  });

  updateEra(locs.length);
  updateReadout(locs.length);
  if (state.query) renderResults(locs);
}

function popupHtml(l) {
  const typeLabel = l.type === "tv" ? "Television" : "Film";
  const img = l.backdrop || l.poster;
  const imgHtml = img
    ? `<div class="popup-img"><img src="${esc(img)}" alt="${esc(l.title)} promotional image" loading="lazy" />
        <span class="popup-img-credit">Promotional image, The Movie Database</span></div>`
    : "";
  return `
    <div class="popup">
      ${imgHtml}
      <h3 class="popup-title">${esc(l.title)} <span class="popup-year">${l.year}</span><span class="popup-type">${typeLabel}</span></h3>
      <p class="popup-place">${esc(l.place)}</p>
      ${l.address ? `<p class="popup-addr">${esc(l.address)}${l.neighborhood ? ", " + esc(l.neighborhood) : ""} — ${esc(l.borough)}</p>` : ""}
      <p class="popup-scene">${esc(l.scene)}</p>
      ${l.note ? `<p class="popup-note">${esc(l.note)}</p>` : ""}
      ${linksHtml(l)}
    </div>`;
}

/* ---- Links to the two sibling maps ---- */
function linksHtml(l) {
  const out = [];
  const lived = LINKS.lived[norm(l.title)];
  if (lived) {
    const homes = lived.homes.filter((h) => h.kind !== "exterior");
    const h = (homes.length ? homes : lived.homes)
      .map((x) => ({ ...x, d: miles(l.lat, l.lng, x.lat, x.lon) }))
      .sort((a, b) => a.d - b.d)[0];
    const who = [...new Set(lived.homes.map((x) => x.who))];
    const whoTxt = who.length > 2 ? `${who.slice(0, 2).join(", ")} and ${who.length - 2} more` : who.join(" and ");
    out.push(`<p>Where the characters lived: ${esc(whoTxt)}. ${h.kind === "exterior" ? "The building filmed as home" : "The nearest home in the story"} is ${fmtMi(h.d)} from this spot <span class="mi">(the white rings on the map)</span>. <a href="${HOMES_URL}#${h.id}" target="_blank" rel="noopener">See it on the homes map</a></p>`);
  }
  const set = LINKS.sets[String(l.id)];
  if (set) out.push(`<p>This theater is on the cinemas map too. <a href="${CINEMAS_URL}#t=${encodeURIComponent(set.id)}" target="_blank" rel="noopener">See the ${esc(set.name)}</a></p>`);
  const lit = LINKS.lit[String(l.year)];
  if (lit != null && LINKS.lit_now != null) {
    const verb = l.type === "tv" ? "premiered" : "came out";
    out.push(`<p>When it ${verb} in ${l.year}, ${lit.toLocaleString("en-US")} movie theaters were showing films in New York City. ${l.year >= 2026 ? "" : `There are ${LINKS.lit_now} now. `}<a href="${CINEMAS_URL}#year=${l.year}" target="_blank" rel="noopener">See the city's screens in ${l.year}</a></p>`);
  }
  return out.length ? `<div class="popup-links">${out.join("")}</div>` : "";
}

function drawLived(l) {
  clearLived();
  const lived = LINKS.lived[norm(l.title)];
  if (!lived) return;
  lived.homes.forEach((h) => {
    L.polyline([[l.lat, l.lng], [h.lat, h.lon]], { color: "#f3f0e9", weight: 1.2, opacity: 0.55, dashArray: "2 5", interactive: false }).addTo(linkLayer);
    L.marker([h.lat, h.lon], {
      icon: L.divIcon({ className: "", html: '<div class="home-pin"></div>', iconSize: [12, 12], iconAnchor: [6, 6] }),
      title: `${h.who}: ${h.addr}`,
    })
      .on("click", () => window.open(`${HOMES_URL}#${h.id}`, "_blank", "noopener"))
      .addTo(linkLayer);
  });
  $("#home-legend").hidden = false;
}

function clearLived() {
  linkLayer.clearLayers();
  $("#home-legend").hidden = true;
}

function updateEra(count) {
  const era = ERAS[state.decade] || ERAS.all;
  $("#era-kicker") && ($("#era-kicker").textContent = "The camera's eye");
  $("#era-title").textContent = era.title;
  $("#era-blurb").textContent = era.blurb;
  const label = state.decade === "all" ? "the full century" : `the ${state.decade}s`;
  $("#era-stat").innerHTML = `<b>${count}</b> location${count === 1 ? "" : "s"} on the map for ${label}`;
}

function updateReadout(count) {
  $("#readout-decade").textContent = state.decade === "all" ? "All eras" : `${state.decade}s`;
  const filterNote = state.type === "all" ? "locations" : (state.type === "tv" ? "TV locations" : "film locations");
  $("#readout-sub").textContent = `${count} ${filterNote}${state.query ? ` matching "${state.query}"` : ""}`;
}

/* ---- Search results list ---- */
function renderResults(locs) {
  const box = $("#results");
  const list = $("#results-list");
  box.hidden = false;
  $("#results-count").textContent = `${locs.length} result${locs.length === 1 ? "" : "s"}`;
  list.innerHTML = "";
  locs.slice(0, 60).forEach((l) => {
    const li = document.createElement("li");
    li.className = "result-row";
    li.innerHTML = `<div class="r-title">${esc(l.title)}<span class="r-year">${l.year}</span></div>
      <div class="r-place">${esc(l.place)} — ${esc(l.neighborhood || l.borough)}</div>`;
    li.addEventListener("click", () => flyTo(l));
    list.appendChild(li);
  });
}

function flyTo(l) {
  map.flyTo([l.lat, l.lng], 15, { duration: 0.8 });
  const m = markerById.get(l.id);
  if (m) setTimeout(() => m.openPopup(), 650);
}

/* ---- Modern permit density layer ---- */
async function togglePermits() {
  state.permits = !state.permits;
  const btn = $("#permits-btn");
  btn.setAttribute("aria-pressed", String(state.permits));
  $("#permit-legend").hidden = !state.permits;

  if (state.permits && !PERMITS) {
    btn.classList.add("is-loading");
    try {
      const res = await fetch("data/permits.json");
      PERMITS = await res.json();
    } catch (e) {
      PERMITS = { points: [] };
    }
    btn.classList.remove("is-loading");
  }
  renderPermits();
}

function renderPermits() {
  permitLayer.clearLayers();
  if (!state.permits || !PERMITS) return;
  PERMITS.points.forEach((p) => {
    const r = Math.min(22, 3.5 + Math.sqrt(p.n) * 1.7);
    L.circleMarker([p.lat, p.lng], {
      radius: r,
      color: "#e2574c",
      weight: 0.6,
      opacity: 0.5,
      fillColor: "#e2574c",
      fillOpacity: 0.18,
    })
      .bindPopup(
        `<div class="popup"><h3 class="popup-title">${esc(p.street)} &amp; ${esc(p.cross)}</h3>
         <p class="popup-addr">${esc(p.boro)}</p>
         <p class="popup-scene"><b>${p.n}</b> shooting permit${p.n === 1 ? "" : "s"} from January 2024 through September 2026, mostly ${esc(String(p.cat).toLowerCase())}.</p></div>`,
        { maxWidth: 260 }
      )
      .addTo(permitLayer);
  });
}

/* ---- Playback ---- */
function togglePlay() { state.playing ? stopPlay() : startPlay(); }

function startPlay() {
  state.playing = true;
  $("#play-btn").classList.add("is-playing");
  // Begin from the first decade if currently on "all" or the last decade.
  if (state.decade === "all" || Number(state.decade) >= DECADES[DECADES.length - 1]) {
    setDecade(String(DECADES[0]));
  } else {
    advance();
  }
  state.playTimer = setInterval(advance, 1900);
}

function advance() {
  const i = DECADES.indexOf(Number(state.decade));
  if (i === -1) { setDecade(String(DECADES[0])); return; }
  if (i >= DECADES.length - 1) { stopPlay(); return; }
  setDecade(String(DECADES[i + 1]));
}

function stopPlay() {
  state.playing = false;
  $("#play-btn").classList.remove("is-playing");
  if (state.playTimer) clearInterval(state.playTimer);
  state.playTimer = null;
}

/* ---- Controls ---- */
function wireControls() {
  $("#play-btn").addEventListener("click", togglePlay);

  document.querySelectorAll("#type-filters .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#type-filters .chip").forEach((c) => c.classList.remove("is-active"));
      chip.classList.add("is-active");
      state.type = chip.dataset.type;
      render();
    });
  });

  let t;
  $("#search").addEventListener("input", (e) => {
    clearTimeout(t);
    t = setTimeout(() => {
      state.query = e.target.value.trim();
      if (state.query) {
        // Search spans the whole century, so reset the timeline to "All eras".
        stopPlay();
        state.decade = "all";
        highlightTicks();
      } else {
        $("#results").hidden = true;
      }
      render();
    }, 140);
  });

  $("#results-clear").addEventListener("click", () => {
    $("#search").value = "";
    state.query = "";
    $("#results").hidden = true;
    render();
  });

  $("#permits-btn").addEventListener("click", togglePermits);

  $("#about-btn").addEventListener("click", () => ($("#about-modal").hidden = false));
  $("#about-close").addEventListener("click", () => ($("#about-modal").hidden = true));
  $("#about-modal").addEventListener("click", (e) => { if (e.target.id === "about-modal") $("#about-modal").hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#about-modal").hidden = true; });
}

const PERMITS_NOTE = "New York City's shooting permits from January 2024 through Sept. 2, 2026, the latest the city has published (12,258 permits). Each permit is placed at the first street corner it lists, geocoded with the free U.S. Census Bureau geocoder and checked against the permit's borough; about 7 percent of corners could not be placed and are left off.";

function buildAboutContent() {
  const total = LOCS.length;
  $("#about-body").innerHTML = `
    <p>This is a hand-built, searchable map of where movies and television have filmed in New York City, from the silent-era <em>Speedy</em> (1928) to the present. The timeline at the bottom lets you scrub through the decades to see where the camera pointed in the five boroughs.</p>
    <h3>What you are looking at</h3>
    <p>${total} canonical filming locations, each researched and geocoded to the block or building. Press play to move through the eras automatically, search for a title or neighborhood, or filter to film or television.</p>
    <h3>Why this is hard</h3>
    <p>New York City's open Film Permits dataset only goes back to about 2011, so it cannot see <em>The French Connection</em>, <em>Breakfast at Tiffany's</em> or the postwar location pictures shot on its streets. The pre-2011 history is scattered across crowd-sourced databases, fan sites and books. This map assembles that history in one place.</p>
    <h3>Method and limits</h3>
    <ul>
      <li>Coordinates are accurate to the block or building. A few early or demolished locations are approximate and flagged in their popups.</li>
      <li>Only the five boroughs are included. Productions famously set in New York City but shot elsewhere are left off the map.</li>
      <li>This is a curated selection of well-documented, well-known locations, not a complete index.</li>
      <li>The "Filming now" layer plots ${PERMITS_NOTE}</li>
      <li>The images in each popup are promotional posters and backdrops from The Movie Database, not frames of the actual filmed location. They are loaded from the public image service.</li>
    </ul>
    <h3>Two sibling maps</h3>
    <p>Where a film or show also appears on <a href="${HOMES_URL}">Fictional New Yorkers at home</a>, its popup names the characters, draws their homes as white rings and gives the distance between the story's address and the camera. Every popup also says how many movie theaters were open in the city the year it came out, from <a href="${CINEMAS_URL}">When the lights went out</a>.</p>
    <p>Full sources and assumptions are in the project's methodology document.</p>
  `;
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
