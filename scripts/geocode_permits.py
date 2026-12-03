#!/usr/bin/env python3
"""
Build the modern filming-permit density layer for "New York City on screen".

Pulls New York City Film Permits (Shooting Permit type) since 2024 from NYC Open
Data, parses the first street segment of each permit, deduplicates to unique
intersections, geocodes them with the free U.S. Census geocoder (no key, no cost),
and aggregates permit counts per point into data/permits.json.

All data sources used here are free. There is no paid API in this pipeline.
"""

import urllib.request, urllib.parse, json, re, os, sys, time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
CACHE_PATH = os.path.join(DATA, "permit-geocode-cache.json")
OUT_PATH = os.path.join(DATA, "permits.json")

SODA = "https://data.cityofnewyork.us/resource/tg4x-b46p.json"
CENSUS = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
SINCE = "2024-01-01T00:00:00"

# Borough outlines (NYC Open Data gthc-hcne, simplified). Every geocode must land
# inside the permit's own borough, with a ~300m margin for waterfront streets.
# Without this check the Census geocoder put "West 48 Street & 6 Avenue, Manhattan"
# in Sunset Park, Brooklyn, among 76 other cross-borough misses.
from shapely.geometry import shape, Point
_B = {f["properties"]["boro"]: shape(f["geometry"]).buffer(0.003)
      for f in json.load(open(os.path.join(HERE, "boroughs.geojson")))["features"]}
CITY = {"Manhattan": "New York", "Brooklyn": "Brooklyn", "Bronx": "Bronx",
        "Queens": "Queens", "Staten Island": "Staten Island"}


def in_borough(lat, lng, borough):
    b = _B.get(borough)
    return bool(b) and b.contains(Point(lng, lat))


def _ordinal(n):
    n = int(n)
    suf = "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suf}"


def normalize(street):
    """'West 48 Street' -> 'W 48th St'; '6 Avenue' -> '6th Ave'."""
    s = re.sub(r"\b(\d+)\b(?=\s+(Street|Avenue|Road|Place|Drive|Terrace|Lane|Court))",
               lambda m: _ordinal(m.group(1)), street, flags=re.I)
    for a, b in [("West ", "W "), ("East ", "E "), ("North ", "N "), ("South ", "S "),
                 ("Street", "St"), ("Avenue", "Ave"), ("Road", "Rd"), ("Place", "Pl"),
                 ("Boulevard", "Blvd"), ("Parkway", "Pkwy")]:
        s = re.sub(r"\b" + a.strip() + r"\b", b.strip(), s, flags=re.I)
    return s


def soda(params):
    url = SODA + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "nyc-on-screen/1.0"})
    return json.load(urllib.request.urlopen(req, timeout=120))


def first_segment(parkingheld):
    if not parkingheld:
        return None
    seg = parkingheld.split(",")[0].strip()
    m = re.match(r"(.+?)\s+between\s+(.+?)\s+and\s+(.+)$", seg, re.I)
    if not m:
        return None
    street = re.sub(r"\s+", " ", m.group(1).strip())
    cross = re.sub(r"\s+", " ", m.group(2).strip())
    return street, cross


def geocode(street, cross, borough):
    """Try the raw names, then normalized names with the postal city. Keep the
    first result that falls inside the permit's borough; otherwise give up."""
    ns, nc = normalize(street), normalize(cross)
    tries = [f"{street} & {cross}, {borough}, NY",
             f"{ns} & {nc}, {CITY.get(borough, borough)}, NY"]
    if borough == "Manhattan":  # the Census file names Sixth Avenue only by its formal name
        fix = lambda x: re.sub(r"^6th Ave$", "Avenue of the Americas", x)
        if (fix(ns), fix(nc)) != (ns, nc):
            tries.append(f"{fix(ns)} & {fix(nc)}, New York, NY")
    for addr in tries:
        hit = _census(addr)
        if hit and in_borough(hit[0], hit[1], borough):
            return hit
    return None


def _census(addr):
    params = {"address": addr, "benchmark": "Public_AR_Current", "format": "json"}
    url = CENSUS + "?" + urllib.parse.urlencode(params)
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "nyc-on-screen/1.0"})
            data = json.load(urllib.request.urlopen(req, timeout=30))
            matches = data.get("result", {}).get("addressMatches", [])
            if not matches:
                return None
            c = matches[0]["coordinates"]
            lat, lng = float(c["y"]), float(c["x"])
            return round(lat, 5), round(lng, 5)
        except Exception:
            time.sleep(0.6 * (attempt + 1))
    return None


def main():
    print("Fetching shooting permits since", SINCE, "...")
    rows = soda({
        "$where": f"eventtype='Shooting Permit' and startdatetime > '{SINCE}'",
        "$limit": "60000",
        "$select": "parkingheld,borough,category,startdatetime",
    })
    print("  got", len(rows), "permits")

    # Aggregate permit counts per unique intersection.
    agg = defaultdict(lambda: {"count": 0, "cats": defaultdict(int)})
    for r in rows:
        fs = first_segment(r.get("parkingheld", ""))
        if not fs:
            continue
        key = (fs[0], fs[1], r.get("borough", ""))
        agg[key]["count"] += 1
        agg[key]["cats"][r.get("category", "Other")] += 1
    print("  unique intersections:", len(agg))

    cache = {}
    if os.path.exists(CACHE_PATH):
        cache = json.load(open(CACHE_PATH))
        print("  loaded", len(cache), "cached geocodes")

    # Re-check every cached geocode against the borough outlines; bad ones are redone.
    for k in list(cache):
        v = cache[k]
        if v and not in_borough(v[0], v[1], k.split("|")[2]):
            del cache[k]
    todo = [k for k in agg if "|".join(k) not in cache]
    print("  to geocode:", len(todo))

    done = 0
    lock_writes = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(geocode, k[0], k[1], k[2]): k for k in todo}
        for fut in as_completed(futs):
            k = futs[fut]
            cache["|".join(k)] = fut.result()
            done += 1
            if done % 100 == 0:
                print(f"    geocoded {done}/{len(todo)}")
                json.dump(cache, open(CACHE_PATH, "w"))
    json.dump(cache, open(CACHE_PATH, "w"))

    # Build output points.
    points = []
    hit = 0
    for k, v in agg.items():
        coord = cache.get("|".join(k))
        if not coord:
            continue
        hit += 1
        top = max(v["cats"].items(), key=lambda kv: kv[1])[0]
        points.append({
            "lat": coord[0], "lng": coord[1],
            "n": v["count"],
            "cat": top,
            "street": k[0].title(), "cross": k[1].title(), "boro": k[2],
        })
    points.sort(key=lambda p: p["n"], reverse=True)

    out = {
        "meta": {
            "source": "NYC Open Data, Film Permits (dataset tg4x-b46p), Shooting Permits since 2024-01-01",
            "geocoder": "U.S. Census Bureau geocoder (free, no key)",
            "permits_total": len(rows),
            "intersections_total": len(agg),
            "intersections_geocoded": hit,
            "latest_permit": max((r.get("startdatetime", "") for r in rows), default="")[:10],
            "generated": time.strftime("%Y-%m-%d"),
        },
        "points": points,
    }
    json.dump(out, open(OUT_PATH, "w"))
    print(f"Wrote {OUT_PATH}: {hit}/{len(agg)} intersections geocoded, {len(rows)} permits.")


if __name__ == "__main__":
    main()
