#!/usr/bin/env python3
"""Download public inputs and write the raw CSVs that build_dalma.py reads.

Nothing here is imputed. A city with no heavy-rail, light-rail, or commuter-rail
station inside its Census place boundary gets a station count of 0.
"""

from __future__ import annotations

import csv
import gzip
import io
import json
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

import pandas as pd
import pyogrio
from shapely import from_wkb
from shapely.geometry import Point
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "raw"
REPO = ROOT.parents[1]

CENSUS_PLACES = (
    "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/cities/totals/sub-est2025.csv"
)
ACS_COMMUTE = (
    "https://www2.census.gov/programs-surveys/acs/data/2024/1_year_geographic_comparison_tables/GCT0801.csv"
)
TTI_XLSX = "https://tti.tamu.edu/documents/umr/data/complete-data-2025-umr-by-tti.xlsx"
PLACE_SHP = "https://www2.census.gov/geo/tiger/GENZ2022/shp/cb_2022_us_place_500k.zip"
IPCD_QUERY = (
    "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/"
    "NTAD_Intermodal_Passenger_Connectivity_Database/FeatureServer/0/query"
)
LODES = "https://lehd.ces.census.gov/data/lodes/LODES8/{st}"

# TTI reports one urban area for the whole region. These cities are not the
# first name in that area's label, so the name match below would miss them.
URBAN_AREA_OVERRIDE = {
    "Oakland": "San Francisco-Oakland CA",
    "Fort Worth": "Dallas-Fort Worth-Arlington TX",
    "Long Beach": "Los Angeles-Long Beach-Anaheim CA",
    "Aurora": "Denver-Aurora CO",
    "Mesa": "Phoenix-Mesa AZ",
}

FIPS_USPS = {
    "01": "al", "02": "ak", "04": "az", "05": "ar", "06": "ca", "08": "co", "09": "ct",
    "10": "de", "11": "dc", "12": "fl", "13": "ga", "15": "hi", "16": "id", "17": "il",
    "18": "in", "19": "ia", "20": "ks", "21": "ky", "22": "la", "23": "me", "24": "md",
    "25": "ma", "26": "mi", "27": "mn", "28": "ms", "29": "mo", "30": "mt", "31": "ne",
    "32": "nv", "33": "nh", "34": "nj", "35": "nm", "36": "ny", "37": "nc", "38": "nd",
    "39": "oh", "40": "ok", "41": "or", "42": "pa", "44": "ri", "45": "sc", "46": "sd",
    "47": "tn", "48": "tx", "49": "ut", "50": "vt", "51": "va", "53": "wa", "54": "wv",
    "55": "wi", "56": "wy",
}

STATE_ABBR = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA",
    "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE", "District of Columbia": "DC",
    "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL",
    "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA",
    "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI",
    "Minnesota": "MN", "Mississippi": "MS", "Missouri": "MO", "Montana": "MT",
    "Nebraska": "NE", "Nevada": "NV", "New Hampshire": "NH", "New Jersey": "NJ",
    "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND",
    "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA",
    "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", "Tennessee": "TN",
    "Texas": "TX", "Utah": "UT", "Vermont": "VT", "Virginia": "VA", "Washington": "WA",
    "West Virginia": "WV", "Wisconsin": "WI", "Wyoming": "WY",
}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "dalma-coefficient/1.0"})
    with urllib.request.urlopen(req, timeout=180) as response:
        return response.read()


def short_name(census_name: str) -> str:
    name = census_name
    for suffix in (
        " city (balance)",
        " metropolitan government (balance)",
        " metro government (balance)",
        " city",
        " CDP",
    ):
        if name.endswith(suffix):
            name = name[: -len(suffix)]
            break
    return (
        name.replace("Nashville-Davidson", "Nashville")
        .replace("Louisville/Jefferson County", "Louisville")
    )


def top_places() -> list[dict]:
    frame = pd.read_csv(io.BytesIO(fetch(CENSUS_PLACES)), encoding="latin-1", dtype=str)
    places = frame[(frame.SUMLEV == "162") & (frame.STATE != "72")].copy()
    places["pop"] = places.POPESTIMATE2025.astype(int)
    places["geoid"] = places.STATE + places.PLACE
    places = places.sort_values(["pop", "NAME"], ascending=[False, True]).head(50)
    rows = []
    for rank, record in enumerate(places.itertuples(index=False), start=1):
        rows.append(
            {
                "rank_pop": rank,
                "geoid": record.geoid,
                "city": short_name(record.NAME),
                "census_name": record.NAME,
                "state": STATE_ABBR[record.STNAME],
                "state_name": record.STNAME,
                "pop_vintage2025": int(record.pop),
            }
        )
    chicago = next(row for row in rows if row["geoid"] == "1714000")
    if chicago["pop_vintage2025"] != 2_731_585:
        raise SystemExit(f"Chicago population changed: {chicago['pop_vintage2025']}")
    return rows


def urban_area(city: str, state: str, areas: set[str]) -> str:
    if city in URBAN_AREA_OVERRIDE:
        name = URBAN_AREA_OVERRIDE[city]
        if name not in areas:
            raise SystemExit(f"missing override area {name}")
        return name
    hits = sorted(
        area for area in areas if area.startswith(city + " ") or area.startswith(city + "-")
    )
    if len(hits) > 1:
        preferred = [area for area in hits if state in area.replace("-", " ").split()]
        if len(preferred) == 1:
            return preferred[0]
        if preferred:
            return sorted(preferred, key=len)[0]
    if len(hits) == 1:
        return hits[0]
    raise SystemExit(f"no 2024 TTI urban area for {city}, {state}: {hits}")


def write_delay(places: list[dict]) -> None:
    frame = pd.read_excel(io.BytesIO(fetch(TTI_XLSX)), sheet_name="urban areas", header=None)
    year = frame[frame[4].astype(str) == "2024"]
    delay = {str(area): int(hours) for area, hours in zip(year[1], year[23])}
    areas = set(delay)
    rows = []
    for place in places:
        area = urban_area(place["city"], place["state"], areas)
        rows.append(
            {
                "geoid": place["geoid"],
                "tti_urban_area": area,
                "peak_delay_hrs_per_commuter": delay[area],
                "delay_year": 2024,
            }
        )
    chicago = next(row for row in rows if row["geoid"] == "1714000")
    if chicago["peak_delay_hrs_per_commuter"] != 87:
        raise SystemExit(f"Chicago delay changed: {chicago}")
    write_csv(
        RAW / "tti_delay_2024.csv",
        ["geoid", "tti_urban_area", "peak_delay_hrs_per_commuter", "delay_year"],
        rows,
    )


def write_commute(places: list[dict]) -> None:
    frame = pd.read_csv(io.BytesIO(fetch(ACS_COMMUTE)), encoding="latin-1", dtype=str)
    frame = frame[(frame.TBLID == "GCT0801") & frame.GEOID.str.startswith("1600000US")]
    minutes = {geoid[-7:]: value for geoid, value in zip(frame.GEOID, frame.ESTIMATE)}
    moe = {geoid[-7:]: value for geoid, value in zip(frame.GEOID, frame.MG_ERROR)}
    rows = []
    for place in places:
        if place["geoid"] not in minutes:
            raise SystemExit(f"ACS commute missing for {place['city']}")
        rows.append(
            {
                "geoid": place["geoid"],
                "commute_min_acs": minutes[place["geoid"]],
                "margin_of_error": moe[place["geoid"]],
            }
        )
    chicago = next(row for row in rows if row["geoid"] == "1714000")
    if chicago["commute_min_acs"] != "33.5":
        raise SystemExit(f"Chicago commute changed: {chicago}")
    write_csv(RAW / "acs_commute_2024.csv", ["geoid", "commute_min_acs", "margin_of_error"], rows)


def write_jobs(places: list[dict]) -> None:
    by_state: dict[str, list[dict]] = defaultdict(list)
    for place in places:
        by_state[place["geoid"][:2]].append(place)
    rows = []
    for fips, group in sorted(by_state.items()):
        usps = FIPS_USPS[fips]
        year, wac_bytes = None, None
        for candidate in ("2022", "2021"):
            url = f"{LODES.format(st=usps)}/wac/{usps}_wac_S000_JT00_{candidate}.csv.gz"
            try:
                wac_bytes = fetch(url)
                year = candidate
                break
            except urllib.error.HTTPError as error:
                if error.code != 404:
                    raise
        if wac_bytes is None or year is None:
            raise SystemExit(f"no LODES WAC file for {usps}")
        xwalk_bytes = fetch(f"{LODES.format(st=usps)}/{usps}_xwalk.csv.gz")
        names: dict[str, str] = {}
        block_place: dict[str, str] = {}
        wanted = {place["geoid"] for place in group}
        # Louisville's Vintage place is the consolidated-government balance, but
        # the LODES crosswalk still splits those blocks across the balance code
        # and a legacy "Louisville city" code. The two sets do not overlap.
        legacy: dict[str, str] = {}
        with gzip.open(io.BytesIO(xwalk_bytes), "rt", newline="") as handle:
            for record in csv.DictReader(handle):
                names.setdefault(record["stplc"], record["stplcname"])
        for place in group:
            if "balance" not in place["census_name"].lower():
                continue
            legacy_name = f"{place['city']} city, {place['state']}"
            for code, label in names.items():
                if label == legacy_name and code != place["geoid"] and code not in wanted:
                    legacy[code] = place["geoid"]
        accept = set(wanted) | set(legacy)
        with gzip.open(io.BytesIO(xwalk_bytes), "rt", newline="") as handle:
            for record in csv.DictReader(handle):
                code = record["stplc"]
                if code in accept:
                    block_place[record["tabblk2020"]] = legacy.get(code, code)
        jobs: dict[str, int] = defaultdict(int)
        with gzip.open(io.BytesIO(wac_bytes), "rt", newline="") as handle:
            for record in csv.DictReader(handle):
                geoid = block_place.get(record["w_geocode"])
                if geoid:
                    jobs[geoid] += int(record["C000"])
        for place in group:
            if jobs[place["geoid"]] <= 0:
                raise SystemExit(f"no LODES jobs for {place['city']}")
            note = ""
            if place["geoid"] == "2148006":
                note = "sum of stplc 2148006 and legacy stplc 2148000"
            rows.append(
                {
                    "geoid": place["geoid"],
                    "jobs": jobs[place["geoid"]],
                    "lodes_year": year,
                    "note": note,
                }
            )
        print(f"  lodes {usps} {year}")
    by_geoid = {row["geoid"]: row for row in rows}
    if by_geoid["1714000"]["jobs"] != 1_409_411:
        raise SystemExit(f"Chicago jobs changed: {by_geoid['1714000']}")
    if by_geoid["2622000"]["jobs"] != 228_761 or by_geoid["2622000"]["lodes_year"] != "2021":
        raise SystemExit(f"Detroit jobs changed: {by_geoid['2622000']}")
    if by_geoid["2148006"]["jobs"] != 352_984:
        raise SystemExit(f"Louisville jobs changed: {by_geoid['2148006']}")
    write_csv(RAW / "lodes_jobs.csv", ["geoid", "jobs", "lodes_year", "note"], rows)


def write_rail(places: list[dict]) -> None:
    fields = "FAC_TYPE,RAIL_H,RAIL_LIGHT,RAIL_C,LATITUDE,LONGITUDE"
    offset = 0
    points = []
    while True:
        params = {
            "where": "FAC_TYPE IN (8,9,11)",
            "outFields": fields,
            "returnGeometry": "false",
            "resultRecordCount": "2000",
            "resultOffset": str(offset),
            "orderByFields": "OBJECTID",
            "f": "json",
        }
        payload = json.loads(fetch(IPCD_QUERY + "?" + urllib.parse.urlencode(params)))
        if payload.get("error"):
            raise SystemExit(payload["error"])
        batch = payload.get("features") or []
        for feature in batch:
            points.append(feature["attributes"])
        if not payload.get("exceededTransferLimit") or not batch:
            break
        offset += len(batch)
    with tempfile.TemporaryDirectory() as temp:
        archive = Path(temp) / "places.zip"
        archive.write_bytes(fetch(PLACE_SHP))
        with zipfile.ZipFile(archive) as zipped:
            zipped.extractall(temp)
        shapefile = next(Path(temp).glob("*.shp"))
        meta, _fids, geometry, columns = pyogrio.raw.read(shapefile, columns=["GEOID"])
        del meta
        geoids = [str(value).zfill(7) for value in columns[0]]
        shapes = from_wkb(geometry)
        wanted = {place["geoid"] for place in places}
        chosen = [index for index, geoid in enumerate(geoids) if geoid in wanted]
        if len(chosen) != 50:
            raise SystemExit(f"place polygons matched {len(chosen)}")
        tree = STRtree([shapes[index] for index in chosen])
        order = [geoids[index] for index in chosen]
        counts = {geoid: Counter() for geoid in order}
        for point in points:
            facility = int(point["FAC_TYPE"])
            if facility == 9 and int(point["RAIL_H"]) == 1:
                bucket = "heavy"
            elif facility == 8 and int(point["RAIL_LIGHT"]) == 1:
                bucket = "light"
            elif facility == 11 and int(point["RAIL_C"]) == 1:
                bucket = "commuter"
            else:
                continue
            if point["LONGITUDE"] is None or point["LATITUDE"] is None:
                continue
            hit = tree.query(Point(float(point["LONGITUDE"]), float(point["LATITUDE"])), predicate="intersects")
            for index in hit:
                counts[order[int(index)]][bucket] += 1
    chicago = counts["1714000"]
    if (chicago["heavy"], chicago["light"], chicago["commuter"]) != (123, 0, 74):
        raise SystemExit(f"Chicago station count changed: {chicago}")
    rows = []
    for place in places:
        count = counts[place["geoid"]]
        rows.append(
            {
                "geoid": place["geoid"],
                "rail_heavy": count["heavy"],
                "rail_light": count["light"],
                "rail_commuter": count["commuter"],
                "rail_stations": count["heavy"] + count["light"] + count["commuter"],
            }
        )
    write_csv(
        RAW / "rail_stations_ipcd2022.csv",
        ["geoid", "rail_heavy", "rail_light", "rail_commuter", "rail_stations"],
        rows,
    )


def write_tesla() -> None:
    cards = json.loads((REPO / "geofences" / "data" / "cards.json").read_text())
    rows = []
    for city in cards["cities"]:
        if city["robotaxis"] is None:
            continue
        # Orlando is outside the top 50. San Francisco, San Jose, and Oakland
        # are not given separate counts; the Bay Area card has no count.
        rows.append(
            {
                "city": city["short_name"],
                "robotaxis": int(city["robotaxis"]),
                "card_slug": city["slug"],
                "card_version": cards["card_version"],
            }
        )
    write_csv(
        RAW / "tesla_robotaxis.csv",
        ["city", "robotaxis", "card_slug", "card_version"],
        rows,
    )


def write_csv(path: Path, fields: list[str], rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow(row)


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    places = top_places()
    write_csv(
        RAW / "places_vintage2025.csv",
        ["rank_pop", "geoid", "city", "census_name", "state", "state_name", "pop_vintage2025"],
        places,
    )
    print(f"places {len(places)}")
    write_delay(places)
    print("tti")
    write_commute(places)
    print("acs")
    write_jobs(places)
    print("jobs")
    write_rail(places)
    print("rail")
    write_tesla()
    print("tesla")
    print(f"wrote {RAW}")


if __name__ == "__main__":
    main()
