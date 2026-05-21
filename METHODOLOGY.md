# New York City on screen — methodology

A plain-language account of where the data comes from, how it was built, what is included and excluded, and where the limits are. Nothing here is a black box.

## What this project is

A searchable map of canonical movie and television filming locations in New York City, spanning from the silent-era *Speedy* (1928) to the present, with a timeline that lets you scrub through the decades and watch where the camera pointed move across the city.

It is a curated, hand-built selection of well-documented, iconic locations. It is not a complete index of every production ever shot in the city.

## Why a complete historical film map does not already exist

Two kinds of New York film maps exist today, and neither is what this project is:

1. **Curated greatest-hits maps** (walking-tour blogs, classic-cinema sites). Lovely but hand-built, finite and tourist-facing. A couple hundred iconic spots, not searchable, not complete.
2. **Permit-data maps.** These plot New York City's open Film Permits dataset. The catch: that dataset only begins around 2011. It cannot see *The French Connection* (1971), *The Apartment* (1960), *On the Town* (1949) or anything earlier.

So a deep, complete, searchable historical film map genuinely does not exist, because the history is hard. There is no single dataset. Pre-2011 locations are scattered across crowd-sourced filming-location pages, Wikidata, fan sites, the American Film Institute Catalog and books. The value of this project is the assembly: stitching that history into one searchable place.

## Data sources

### The curated layer (this version)

The 159 locations in `data/locations.json` were assembled by hand from widely documented film and television history. Each entry records:

- **title** and **year** — the production and its release year
- **type** — film or television
- **place** — the venue or landmark (for example "Katz's Delicatessen")
- **address**, **neighborhood**, **borough** — where it sits
- **lat** / **lng** — coordinates, hand-geocoded to the block or building
- **scene** — a short description of what was filmed there
- **note** — an optional flag for approximate or unusual cases

### Images

Each location popup shows a promotional poster or backdrop from The Movie Database (TMDB). These are studio promotional images that TMDB makes available for application use; they are **not** frames of the actual filmed location. Images are matched once at build time by `scripts/enrich_tmdb.py`, which writes the public image URLs into `data/locations.json`. No application key is stored in the repository or exposed to visitors, and the images load from TMDB's keyless public image service. This product uses the TMDB interface but is not endorsed or certified by TMDB.

### Geocoding

Coordinates were placed by hand against known addresses and landmarks, accurate to the block or building. For a small number of early or demolished locations the exact streetscape no longer exists (for example the *West Side Story* tenements cleared to build Lincoln Center); these are marked approximate and carry a note in their map popup.

The free New York City GeoSearch geocoder (`geosearch.planninglabs.nyc`) was used to verify street addresses. It resolves street addresses cleanly but does not resolve intersections, which matters for the planned permit layer (see below).

## What is included and excluded

**Included:** locations physically filmed within the five boroughs of New York City.

**Excluded, and why:**

- Productions famously *set* in New York City but *shot* elsewhere. For example *On the Waterfront* (Hoboken, New Jersey), *Gangs of New York* (built at Cinecitta in Rome) and most of *Mad Men* (Los Angeles soundstages). These belong to the city's imagination, not its streets, so they are left off the map.
- Films shot almost entirely on soundstages with only incidental New York exteriors are included only where a real, documented location exists (for example *The Apartment*, flagged accordingly).

## Known limits

- **Curated, not complete.** This is a selection of iconic, well-sourced locations. Many real filming sites are not yet on the map.
- **Manhattan-weighted.** Film history itself skews to Manhattan, and so does this set. The outer boroughs are represented but under-represented relative to their actual filming history; widening that coverage is a priority for the next pass.
- **Block-level precision.** Coordinates locate the block or building, not the exact camera position.
- **Release year, not shoot year.** The timeline buckets each location by the production's release year, which can trail the actual filming by a year or more.

## Planned next (not yet built)

- **The modern permit layer.** New York City's open Film Permits dataset (roughly 17,000 records from about 2011 to the present) plotted as a density layer. The dataset records street segments as text ("7 AVENUE between WEST 56 STREET and WEST 57 STREET") rather than coordinates, and it does not name the production, so it needs a geocoding pipeline and will appear as anonymous filming activity by category rather than titled points.
- **A wider historical net.** Pulling and cleaning location data from crowd-sourced and reference sources to expand well beyond the canonical set.

## Reproducibility

The map is a static site: `index.html`, `styles.css`, `app.js` and `data/locations.json`. It uses Leaflet for mapping and free OpenStreetMap and CARTO tiles. There is no build step, no API key and no server. Open `index.html` through any web server to run it.

*Last updated: 2026-05-20*
