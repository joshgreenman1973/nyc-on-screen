#!/usr/bin/env python3
"""
Enrich data/locations.json with TMDB poster and backdrop image URLs.

Looks up each unique (title, year, type) once on The Movie Database, then writes
the public image-CDN URLs into each location. The API key is read from the
TMDB_API_KEY environment variable and is NEVER written to the data file or the
repo. The client only ever loads images from TMDB's keyless public image CDN.

Usage:
  TMDB_API_KEY=xxxx python3 scripts/enrich_tmdb.py
"""

import urllib.request, urllib.parse, json, os, re, time, sys

HERE = os.path.dirname(os.path.abspath(__file__))
LOC_PATH = os.path.join(HERE, "..", "data", "locations.json")
API = "https://api.themoviedb.org/3"
IMG = "https://image.tmdb.org/t/p"
POSTER_SIZE = "w342"
BACKDROP_SIZE = "w780"

KEY = os.environ.get("TMDB_API_KEY", "").strip()
if not KEY:
    sys.exit("Set TMDB_API_KEY in the environment.")


def get(path, params):
    params = dict(params)
    params["api_key"] = KEY
    url = f"{API}{path}?" + urllib.parse.urlencode(params)
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "nyc-on-screen/1.0"})
            return json.load(urllib.request.urlopen(req, timeout=20))
        except Exception:
            time.sleep(0.5 * (attempt + 1))
    return {}


def clean_query(title):
    # Drop parentheticals like "Q (The Winged Serpent)" -> "Q The Winged Serpent"
    t = re.sub(r"[()]", " ", title)
    return re.sub(r"\s+", " ", t).strip()


def year_of(rec, kind):
    d = rec.get("release_date" if kind == "movie" else "first_air_date", "") or ""
    return int(d[:4]) if d[:4].isdigit() else None


def norm(s):
    return re.sub(r"[^a-z0-9 ]", "", (s or "").lower()).strip()


def best_match(results, kind, want_year, want_title):
    if not results:
        return None
    qn = norm(clean_query(want_title))
    # Title exactness dominates, then year closeness, then having an image, then popularity.
    def score(r):
        rt = norm(r.get("title") if kind == "movie" else r.get("name"))
        exact = 2 if rt == qn else (1 if (rt.startswith(qn) or qn.startswith(rt)) else 0)
        ry = year_of(r, kind)
        ydiff = abs(ry - want_year) if (ry and want_year) else 50
        has_img = 1 if (r.get("backdrop_path") or r.get("poster_path")) else 0
        return (exact, -ydiff, has_img, r.get("popularity", 0))
    return sorted(results, key=score, reverse=True)[0]


def lookup(title, year, kind):
    """kind: 'movie' or 'tv'"""
    q = clean_query(title)
    year_param = "year" if kind == "movie" else "first_air_date_year"
    # First try with the year, then without.
    for params in ({"query": q, year_param: year}, {"query": q}):
        data = get(f"/search/{kind}", params)
        m = best_match(data.get("results", []), kind, year, title)
        if m and (m.get("backdrop_path") or m.get("poster_path")):
            return m
    return None


def main():
    doc = json.load(open(LOC_PATH))
    locs = doc["locations"]
    cache = {}
    enriched = 0
    misses = []

    for l in locs:
        kind = "tv" if l.get("type") == "tv" else "movie"
        key = f"{l['title']}|{l['year']}|{kind}"
        if key not in cache:
            cache[key] = lookup(l["title"], l["year"], kind)
            time.sleep(0.08)
        m = cache[key]
        if not m:
            misses.append(f"{l['title']} ({l['year']})")
            continue
        if m.get("poster_path"):
            l["poster"] = f"{IMG}/{POSTER_SIZE}{m['poster_path']}"
        if m.get("backdrop_path"):
            l["backdrop"] = f"{IMG}/{BACKDROP_SIZE}{m['backdrop_path']}"
        l["tmdb_matched"] = m.get("title") or m.get("name")
        enriched += 1

    doc["meta"]["images"] = {
        "source": "The Movie Database (TMDB) — promotional posters and backdrops, not exact filmed frames",
        "loaded_from": "image.tmdb.org public CDN (no API key required to display)",
    }
    json.dump(doc, open(LOC_PATH, "w"), indent=2, ensure_ascii=False)

    uniq = len([k for k, v in cache.items() if v])
    print(f"Enriched {enriched}/{len(locs)} locations from {uniq} unique TMDB matches.")
    if misses:
        print("No image found for:")
        for m in sorted(set(misses)):
            print("  -", m)


if __name__ == "__main__":
    main()
