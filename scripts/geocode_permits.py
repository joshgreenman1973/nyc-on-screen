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

# Rough five-borough bounding box, used to reject bad geocodes.
NYC_BOUNDS = (40.49, 40.92, -74.27, -73.68)  # lat_min, lat_max, lng_min, lng_max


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
    addr = f"{street} & {cross}, {borough}, NY"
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
            if NYC_BOUNDS[0] <= lat <= NYC_BOUNDS[1] and NYC_BOUNDS[2] <= lng <= NYC_BOUNDS[3]:
                return round(lat, 5), round(lng, 5)
            return None
        except Exception:
            time.sleep(0.6 * (attempt + 1))
    return None


def main():
    print("Fetching shooting permits since", SINCE, "...")
    rows = soda({
        "$where": f"eventtype='Shooting Permit' and startdatetime > '{SINCE}'",
        "$limit": "60000",
        "$select": "parkingheld,borough,category",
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

    todo = [k for k in agg if "|".join(k) not in cache]
    print("  to geocode:", len(todo))

    done = 0
    lock_writes = 0
    with ThreadPoolExecutor(max_workers=6) as ex:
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
            "generated": time.strftime("%Y-%m-%d"),
        },
        "points": points,
    }
    json.dump(out, open(OUT_PATH, "w"))
    print(f"Wrote {OUT_PATH}: {hit}/{len(agg)} intersections geocoded, {len(rows)} permits.")


if __name__ == "__main__":
    main()
