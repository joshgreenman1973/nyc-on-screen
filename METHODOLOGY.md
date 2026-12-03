# New York City on screen — methodology

A plain-language account of where the data comes from, how it was built, what is included and excluded and where the limits are.

## What this project is

A searchable map of canonical movie and television filming locations in New York City, spanning from the silent-era *Speedy* (1928) to the present, with a timeline that lets you scrub through the decades and watch where the camera pointed move across the city.

It is a curated, hand-built selection of well-documented, well-known locations. It is not a complete index of every production ever shot in the city.

## Why a complete historical film map does not already exist

Two kinds of New York film maps exist today, and neither is what this project is:

1. **Curated greatest-hits maps** (walking-tour blogs, classic-cinema sites). Lovely but hand-built, finite and tourist-facing. A couple hundred iconic spots, not searchable, not complete.
2. **Permit-data maps.** These plot New York City's open Film Permits dataset. That dataset only begins around 2011. It cannot see *The French Connection* (1971), *The Apartment* (1960), *On the Town* (1949) or anything earlier.

So no complete, searchable historical film map exists: there is no single dataset. Pre-2011 locations are scattered across crowd-sourced filming-location pages, Wikidata, fan sites, the American Film Institute Catalog and books. This project assembles that history in one searchable place.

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

The free New York City GeoSearch geocoder (`geosearch.planninglabs.nyc`) was used to verify street addresses. It resolves street addresses cleanly but does not resolve intersections, so the permit layer uses a different geocoder (see below).

## What is included and excluded

**Included:** locations physically filmed within the five boroughs of New York City.

**Excluded, and why:**

- Productions famously *set* in New York City but *shot* elsewhere. For example *On the Waterfront* (Hoboken, New Jersey), *Gangs of New York* (built at Cinecitta in Rome) and most of *Mad Men* (Los Angeles soundstages). They are left off the map.
- Films shot almost entirely on soundstages with only incidental New York exteriors are included only where a real, documented location exists (for example *The Apartment*, flagged accordingly).

## Known limits

- **Curated, not complete.** This is a selection of well-known, well-sourced locations. Many real filming sites are not yet on the map.
- **Manhattan-weighted.** Film history itself skews to Manhattan, and so does this set. The outer boroughs are represented but under-represented relative to their filming history; widening that coverage is a priority for the next pass.
- **Block-level precision.** Coordinates locate the block or building, not the exact camera position.
- **Release year, not shoot year.** The timeline buckets each location by the production's release year, which can trail the filming by a year or more.

## Layers (Dec. 3, 2026)

This map is now the hub for three sibling maps. Five layers can be turned on and off:

1. **Where it was filmed**: the curated filming locations described above. On by default.
2. **Where film and TV characters lived**: 402 film and TV homes from [Fictional New Yorkers at home](https://joshgreenman1973.github.io/nyc-fictional-homes/), each with a cited source there. A ring marks the home the story gives; a filled ring marks the real building shown on screen as the home; a dashed ring marks a home known only to the street or neighborhood, or an invented address. On by default.
3. **Where characters in books, plays and comics lived**: the other 464 homes from the same map. Off by default.
4. **Movie theaters**: the 878 dated theaters from [When the lights went out](https://joshgreenman1973.github.io/movie-theaters-nyc/). In a decade view, a theater shows if it was showing films at any point in that decade, using that map's opening and closing years (which were extracted by AI from Cinema Treasures descriptions; see its methodology). Undated theaters are left off.
5. **Shooting permits**: described below. Not tied to the timeline.

The film/TV switch applies to the first two layers. The timeline buckets homes by the year their work came out, so works from before 1930 appear only in the every-era view. `scripts/build_links.py` writes the slim layer file, `data/layers.json`.

## The "Filming now" permit layer

The toggle plots New York City's open Film Permits dataset (NYC Open Data `tg4x-b46p`): every shooting permit that starts on or after Jan. 1, 2024. The last refresh, on Dec. 3, 2026, found 12,258 permits; the latest starts Sept. 2, 2026, which is as far as the city has published.

- The dataset records street segments as text ("WEST 48 STREET between 6 AVENUE and 7 AVENUE") and does not name the production. Each permit is placed at the first corner of its first segment, so a dot means filming activity on that block, by category, not a titled shoot.
- Corners are geocoded with the free U.S. Census Bureau geocoder. Every result must fall inside the permit's own borough (city borough outlines, NYC Open Data `gthc-hcne`, with a margin of about 300 meters for waterfront streets). If the plain street names miss, the script retries with postal abbreviations and, in Manhattan, "Avenue of the Americas" for Sixth Avenue. A corner that still fails is left off.
- 4,328 of 4,654 corners (93 percent) are placed.
- Correction, Dec. 3, 2026: the first version of this layer (May 2026) had no borough check, and 76 corners, 509 permits, landed in the wrong borough. The busiest, West 48th Street and Sixth Avenue, was plotted at 48th Street and Sixth Avenue in Sunset Park, Brooklyn. All are fixed.
- To refresh: `python3 scripts/geocode_permits.py` (uses a geocode cache in `data/permit-geocode-cache.json`).

## Corrections, Dec. 3, 2026

A location-by-location check against published sources (AFI Catalog, Untapped Cities, movie-locations.com, On the Set of New York and others) found these errors, now fixed:

- Wrong place: In the Heights (the United Palace hosted its premiere, not its filming; now the bodega corner at 175th Street and Audubon Avenue), Barefoot in the Park (filmed at 111 Waverly Place; 49 West 10th Street is the address on the facade), The Taking of Pelham One Two Three (the closed Court Street station in Brooklyn, not Manhattan), A Bronx Tale (30th Avenue in Astoria, Queens, standing in for Belmont), Coming to America (392 South 5th Street, Williamsburg), Succession (28 Liberty Street, not Hudson Yards), Léon: The Professional (71 East 97th Street), Manhattan Murder Mystery (200 East 78th Street), Klute (441 West 43rd Street), Spider-Man: Homecoming (43-25 43rd Street, Sunnyside; Forest Hills was the 2002 film), Notorious (St. James Place is in Clinton Hill), The Godfather (Vito's house is 110 Longfellow Avenue, not 120).
- Wrong scene: Goodfellas at Neir's Tavern (the post-heist bar, not the Bamboo Lounge), Fame (the street dance is the title song, not "Hot Lunch Jam"), Crocodile Dundee (no fish tip), Midnight Cowboy ("improvised" is disputed).
- Mostly shot elsewhere, now noted in the popup: King Kong (1933), Sleepless in Seattle, The Seven Year Itch's subway grate, Cloverfield, World Trade Center, 54, American Psycho, Night at the Museum, An Affair to Remember.
- Pins more than 150 meters from their address, moved: 2001 Odyssey, the Manero house (221 79th Street), the French Connection chase (62nd Street on the West End line), the Tenenbaum house, Lenny's Pizza, Cafe Grumpy, Neir's, the Sophie's Choice house, the Castorini house, the Dog Day Afternoon bank, 135 and 55 Central Park West, the Bronx County Courthouse, Arlington Place, the Do the Right Thing block and the Beaver Building.

## Links to the sibling maps

This is one of three maps that share a top bar: [Fictional New Yorkers at home](https://joshgreenman1973.github.io/nyc-fictional-homes/) (where characters lived) and [When the lights went out](https://joshgreenman1973.github.io/movie-theaters-nyc/) (a century of the city's movie theaters). `scripts/build_links.py` reads all three datasets and writes a small `data/links.json` into each repo.

- **Titles on both this map and the homes map** (79 of them) are matched by name, ignoring a leading "The/A/An" and punctuation. A location's popup names the characters, draws their homes as white rings joined by dashed lines and gives the straight-line distance from the camera to the nearest home in the story.
- **Theaters lit that year.** Each popup gives the number of movie theaters showing films in the city in the production's release year, by the cinemas map's own rule (opened by that year and not yet closed). The cinemas map in turn lists the filmed-in-New-York releases for whatever year it is showing.
- **Theaters that were sets.** One filming location is itself on the cinemas map, matched by hand on name and address: the Beekman, where Alvy waits for Annie in Annie Hall.
- Rerun `python3 nyc-on-screen/scripts/build_links.py` from the folder that holds all three repos after changing any of the datasets.

## Planned next (not yet built)

- **A wider historical net.** Pulling and cleaning location data from crowd-sourced and reference sources to expand well beyond the canonical set.
- **Older permits.** The permit dataset reaches back to about 2011; the layer uses 2024 on.

## Reproducibility

The map is a static site: `index.html`, `styles.css`, `app.js` and `data/locations.json`. It uses Leaflet for mapping and free OpenStreetMap and CARTO tiles. There is no build step, no API key and no server. Open `index.html` through any web server to run it.

*Last updated: 2026-12-03*
