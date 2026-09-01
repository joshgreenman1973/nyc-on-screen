/* New York City on screen — a century of filming locations */

const DECADES = [1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];

const ERAS = {
  all: {
    title: "Every era",
    blurb: "More than a century of New York stories, mapped to the block. Scrub the timeline below to watch where the camera pointed move across the city, decade by decade.",
  },
  1930: {
    title: "The skyline speaks",
    blurb: "Sound is new and cameras are heavy, so the city mostly arrives as a backdrop or a model. King Kong climbs a year-old Empire State Building. The real streets stay largely off limits.",
  },
  1940: {
    title: "The location revolution",
    blurb: "The Naked City drags the camera out of the studio and onto real streets and bridges. Postwar New York becomes a documentary subject, from the Macy's parade to the Lower East Side.",
  },
  1950: {
    title: "Neon and shadow",
    blurb: "Times Square noir and Midtown power lunches. Sweet Smell of Success and a billowing white dress over a subway grate fix the city as a place of glamour edged with menace.",
  },
  1960: {
    title: "Uptown glamour, first cracks",
    blurb: "Holly Golightly window-shops at Tiffany's while West Side Story dances through tenements being torn down for Lincoln Center. The polished city and the disappearing one share the frame.",
  },
  1970: {
    title: "The dangerous city",
    blurb: "Fiscal crisis, graffiti and grindhouse. The French Connection, Taxi Driver, Dog Day Afternoon and Saturday Night Fever find their charge in a broke, gritty New York the camera cannot stop watching.",
  },
  1980: {
    title: "Money and the margins",
    blurb: "Wall Street greed and Bedford-Stuyvesant heat. As Gordon Gekko works the Financial District, hip-hop is born in the Bronx and Do the Right Thing turns one Brooklyn block into the whole country.",
  },
  1990: {
    title: "The rom-com city",
    blurb: "Crime falls and the camera relaxes. Nora Ephron's Upper West Side, Katz's Deli and a Friends stoop in the West Village recast New York as warm, walkable and safe enough to fall in love in.",
  },
  2000: {
    title: "After the towers",
    blurb: "Spider-Man swings over a tourist Manhattan while 25th Hour mourns the wound downtown. The decade looks at the skyline and sees both a playground and an elegy.",
  },
  2010: {
    title: "Prestige and tax credits",
    blurb: "Production booms on the back of state incentives, and television moves into the outer boroughs. Succession's glass towers, the Joker's Bronx staircase and Uncut Gems' Diamond District define the look.",
  },
  2020: {
    title: "The streaming city",
    blurb: "The camera keeps multiplying. In the Heights fills a Washington Heights pool and Only Murders haunts an Upper West Side co-op as prestige series treat the whole city as a standing set.",
  },
};

const TILE_URL = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_2r82_1_ae4e70b6166057bc41b89638";
const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

const state = { decade: "all", type: "all", query: "", playing: false, playTimer: null, permits: false };
let LOCS = [];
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

  buildScrubber();
  buildAboutContent();
  wireControls();
  render();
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
    </div>`;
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
         <p class="popup-scene"><b>${p.n}</b> shooting permit${p.n === 1 ? "" : "s"} since 2024, mostly ${esc(String(p.cat).toLowerCase())}.</p></div>`,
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

function buildAboutContent() {
  const total = LOCS.length;
  $("#about-body").innerHTML = `
    <p>This is a hand-built, searchable map of where movies and television have filmed in New York City, from the silent-era <em>Speedy</em> (1928) to the present. The timeline at the bottom lets you scrub through the decades and watch where the camera pointed migrate across the five boroughs.</p>
    <h3>What you are looking at</h3>
    <p>${total} canonical filming locations, each researched and geocoded to the block or building. Press play to move through the eras automatically, search for a title or neighborhood, or filter to film or television.</p>
    <h3>Why this is hard</h3>
    <p>New York City's open Film Permits dataset only goes back to about 2011, so it cannot see <em>The French Connection</em>, <em>Breakfast at Tiffany's</em> or the postwar location pictures that made the city a film set. The pre-2011 history is scattered across crowd-sourced databases, fan sites and books. This map's value is the assembly: stitching that history into one place.</p>
    <h3>Method and limits</h3>
    <ul>
      <li>Coordinates are accurate to the block or building. A few early or demolished locations are approximate and flagged in their popups.</li>
      <li>Only the five boroughs are included. Productions famously set in New York City but shot elsewhere are left off the map.</li>
      <li>This is a curated selection of well-documented, iconic locations, not a complete index. A wider historical net and the modern permit layer are planned next.</li>
      <li>The images in each popup are promotional posters and backdrops from The Movie Database, not frames of the actual filmed location. They are loaded from the public image service.</li>
    </ul>
    <p>Full sources and assumptions are in the project's methodology document.</p>
  `;
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
