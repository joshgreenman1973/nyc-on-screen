#!/usr/bin/env python3
"""
Connect three sibling maps that share one origin (joshgreenman1973.github.io):

  nyc-fictional-homes  where the characters lived
  nyc-on-screen        where the cameras stood
  movie-theaters-nyc   where New Yorkers watched

Reads each repo's own data and writes a small data/links.json into each one, so
every page can point to the other two without loading their full datasets.
Rerun after changing any of the three datasets:

    python3 nyc-on-screen/scripts/build_links.py

Titles are matched by normalized name (lowercase, leading "the/a/an" dropped,
punctuation removed). The JavaScript on each page uses the same rule.
"""
import json, os, re
from collections import defaultdict

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
HOMES = os.path.join(ROOT, "nyc-fictional-homes")
SCREEN = os.path.join(ROOT, "nyc-on-screen")
CINEMAS = os.path.join(ROOT, "movie-theaters-nyc")

# Filming locations that are themselves theaters on the cinemas map. Matched by
# hand (place name and address), not by distance: Times Square has dozens of
# theaters within a block of any camera position.
SETS = {
    25: "306",   # Annie Hall, Beekman Theatre, 1254 Second Avenue
    69: "44",    # In the Heights, United Palace, 4140 Broadway
}


def norm(s):
    s = (s or "").lower().strip()
    s = re.sub(r"^(the|a|an)\s+", "", s)
    return re.sub(r"[^a-z0-9]", "", s)


def main():
    homes = json.load(open(os.path.join(HOMES, "data", "homes.json")))
    locs = json.load(open(os.path.join(SCREEN, "data", "locations.json")))["locations"]
    theaters = json.load(open(os.path.join(CINEMAS, "data", "theaters.json")))["theaters"]
    th_by_id = {t["id"]: t for t in theaters}

    # Movie theaters showing films in each year, using the cinemas map's own rule:
    # on the timeline, opened by that year and not yet closed.
    tl = [t for t in theaters if t.get("timeline")]
    lit = {}
    for y in range(1905, 2027):
        lit[y] = sum(1 for t in tl if t["opened"] <= y and not (t.get("gone") is not None and t["gone"] <= y))

    by_title = defaultdict(list)
    for l in locs:
        by_title[norm(l["title"])].append(l)
    by_work = defaultdict(list)
    for h in homes:
        if h.get("lat") is not None:
            by_work[norm(h["work"])].append(h)
    shared = sorted(set(by_title) & set(by_work))

    # 1. Fictional homes: where each work was filmed.
    filmed = {}
    for k in shared:
        ls = by_title[k]
        filmed[k] = {
            "title": ls[0]["title"], "year": ls[0]["year"],
            "pts": [[l["lat"], l["lng"], l["place"]] for l in ls],
        }
    out_h = {"filmed": filmed}

    # 2. On screen: the characters' homes for each title, theaters lit by year,
    #    and filming locations that are theaters.
    lived = {}
    for k in shared:
        hs = by_work[k]
        lived[k] = {
            "work": hs[0]["work"],
            "homes": [{"id": h["id"], "who": h["character"], "lat": h["lat"], "lon": h["lon"],
                       "kind": h["kind"], "prec": h["precision"], "addr": h.get("address", "")}
                      for h in hs],
        }
    sets_s = {str(lid): {"id": tid, "name": th_by_id[tid]["name"]} for lid, tid in SETS.items()}
    out_s = {"lived": lived, "lit": lit, "lit_now": lit[2026], "sets": sets_s}

    # 3. Cinemas: filmed-in-New-York releases by year, and theaters that were sets.
    films = defaultdict(list)
    seen = set()
    for l in sorted(locs, key=lambda l: (l["year"], l["title"])):
        key = (l["year"], l["title"])
        if key in seen:
            continue
        seen.add(key)
        films[str(l["year"])].append({"t": l["title"], "type": l["type"],
                                      "lived": norm(l["title"]) in lived})
    sets_c = defaultdict(list)
    loc_by_id = {l["id"]: l for l in locs}
    for lid, tid in SETS.items():
        l = loc_by_id[lid]
        sets_c[tid].append({"t": l["title"], "year": l["year"], "scene": l["scene"]})
    out_c = {"films": films, "sets": sets_c}

    for repo, data in ((HOMES, out_h), (SCREEN, out_s), (CINEMAS, out_c)):
        p = os.path.join(repo, "data", "links.json")
        json.dump(data, open(p, "w"), ensure_ascii=False, separators=(",", ":"))
        print(f"wrote {p} ({os.path.getsize(p):,} bytes)")
    print(f"{len(shared)} titles appear on both the homes map and the filming map")


if __name__ == "__main__":
    main()
