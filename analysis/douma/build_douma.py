#!/usr/bin/env python3
"""Build the Douma coefficient table from the raw CSVs in raw/.

Chicago is the anchor: every coefficient is the city's metric divided by
Chicago's metric, and Chicago's composite is 1. The geometric mean uses the
unrounded ratios. A rail coefficient of exactly 0 is stored as 0 and left out
of the mean, because log(0) is undefined; those cities are marked with a dagger
in the markdown table.

Run fetch_inputs.py first if raw/ is empty. Then:

    python3 analysis/douma/build_douma.py
"""

from __future__ import annotations

import csv
import math
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "raw"
OUT_CSV = ROOT / "douma_coefficients.csv"
OUT_MD = ROOT / "douma_table.md"

# Seven scaling metrics. Empty miles and wait time have no coefficient.
# The fleet column is computed from the composite, so it is not an eighth input.
SCALING_METRICS = 7
THIN_K = 3
CHICAGO_FLEET = 10_000

CSV_FIELDS = [
    "rank",
    "city",
    "state",
    "geoid",
    "pop_vintage2025",
    "tti_urban_area",
    "peak_delay_hrs_per_commuter",
    "coef_peak",
    "empty_miles",
    "coef_empty",
    "wait_min",
    "coef_wait",
    "commute_min_acs",
    "coef_minutes",
    "rail_stations",
    "rail_heavy",
    "rail_light",
    "rail_commuter",
    "rail_per_100k",
    "rail_per_1M",
    "coef_rail",
    "jobs",
    "lodes_year",
    "jobs_per_100k",
    "jobs_per_1M",
    "coef_jobs",
    "coef_jobs_transit",
    "composite",
    "k",
    "k_of_7",
    "zero_rail_excluded",
    "thin",
    "composite_excl_rail",
    "implied_fleet_per_1M_est",
    "implied_fleet_per_100k_est",
    "implied_fleet_total_est",
    "tesla_robotaxis",
    "tesla_per_1M",
    "tesla_per_100k",
]


def read_csv(name: str) -> list[dict]:
    with (RAW / name).open(newline="") as handle:
        return list(csv.DictReader(handle))


def round_half_up(value: float, places: int) -> Decimal:
    quantizer = Decimal("1") if places == 0 else Decimal("1").scaleb(-places)
    return Decimal(str(value)).quantize(quantizer, rounding=ROUND_HALF_UP)


def geometric_mean(values: list[float]) -> float:
    positive = [value for value in values if value > 0]
    if not positive:
        raise ValueError("geometric mean of an empty set")
    return math.exp(sum(math.log(value) for value in positive) / len(positive))


def load() -> list[dict]:
    places = {row["geoid"]: row for row in read_csv("places_vintage2025.csv")}
    delay = {row["geoid"]: row for row in read_csv("tti_delay_2024.csv")}
    commute = {row["geoid"]: row for row in read_csv("acs_commute_2024.csv")}
    jobs = {row["geoid"]: row for row in read_csv("lodes_jobs.csv")}
    rail = {row["geoid"]: row for row in read_csv("rail_stations_ipcd2022.csv")}
    tesla = {row["city"]: row for row in read_csv("tesla_robotaxis.csv")}
    rows = []
    for geoid, place in places.items():
        fleet = tesla.get(place["city"])
        rows.append(
            {
                **place,
                **delay[geoid],
                **commute[geoid],
                **jobs[geoid],
                **rail[geoid],
                "tesla_robotaxis": None if fleet is None else int(fleet["robotaxis"]),
            }
        )
    if len(rows) != 50:
        raise SystemExit(f"expected 50 places, found {len(rows)}")
    return rows


def build(rows: list[dict]) -> list[dict]:
    chicago = next(row for row in rows if row["geoid"] == "1714000")
    pop_c = int(chicago["pop_vintage2025"])
    delay_c = int(chicago["peak_delay_hrs_per_commuter"])
    minutes_c = float(chicago["commute_min_acs"])
    rail_c = int(chicago["rail_stations"]) / pop_c
    jobs_c = int(chicago["jobs"]) / pop_c
    anchor = int(round_half_up(CHICAGO_FLEET / pop_c * 1_000_000, 0))
    if anchor != 3661:
        raise SystemExit(f"fleet anchor changed: {anchor}")

    built = []
    for row in rows:
        pop = int(row["pop_vintage2025"])
        delay = int(row["peak_delay_hrs_per_commuter"])
        minutes = float(row["commute_min_acs"])
        stations = int(row["rail_stations"])
        job_count = int(row["jobs"])
        coef_peak = delay / delay_c
        coef_minutes = minutes / minutes_c
        coef_rail = (stations / pop) / rail_c
        coef_jobs = (job_count / pop) / jobs_c
        # Arithmetic mean, including a rail coefficient of 0.
        coef_jobs_transit = (coef_rail + coef_jobs) / 2
        parts = [coef_peak, coef_minutes, coef_jobs, coef_jobs_transit]
        zero_rail = coef_rail == 0
        if not zero_rail:
            parts.append(coef_rail)
        composite = geometric_mean(parts)
        composite_excl_rail = geometric_mean([coef_peak, coef_minutes, coef_jobs])
        k = len(parts)
        fleet_per_m = int(round_half_up(anchor * composite, 0))
        fleet_total = int(round_half_up(fleet_per_m * pop / 1_000_000, 0))
        tesla = row["tesla_robotaxis"]
        built.append(
            {
                "city": row["city"],
                "state": row["state"],
                "geoid": row["geoid"],
                "pop_vintage2025": pop,
                "tti_urban_area": row["tti_urban_area"],
                "peak_delay_hrs_per_commuter": delay,
                "coef_peak": coef_peak,
                "empty_miles": "n/a",
                "coef_empty": "n/a",
                "wait_min": "n/a",
                "coef_wait": "n/a",
                "commute_min_acs": minutes,
                "coef_minutes": coef_minutes,
                "rail_stations": stations,
                "rail_heavy": int(row["rail_heavy"]),
                "rail_light": int(row["rail_light"]),
                "rail_commuter": int(row["rail_commuter"]),
                "rail_per_100k": stations / pop * 100_000,
                "rail_per_1M": stations / pop * 1_000_000,
                "coef_rail": coef_rail,
                "jobs": job_count,
                "lodes_year": row["lodes_year"],
                "jobs_per_100k": job_count / pop * 100_000,
                "jobs_per_1M": job_count / pop * 1_000_000,
                "coef_jobs": coef_jobs,
                "coef_jobs_transit": coef_jobs_transit,
                "composite": composite,
                "k": k,
                "k_of_7": f"{k}/{SCALING_METRICS}",
                "zero_rail_excluded": int(zero_rail),
                "thin": "thin" if k <= THIN_K else "",
                "composite_excl_rail": composite_excl_rail,
                "implied_fleet_per_1M_est": fleet_per_m,
                "implied_fleet_per_100k_est": fleet_per_m / 10,
                "implied_fleet_total_est": fleet_total,
                "tesla_robotaxis": "" if tesla is None else tesla,
                "tesla_per_1M": "" if tesla is None else tesla / pop * 1_000_000,
                "tesla_per_100k": "" if tesla is None else tesla / pop * 100_000,
                "anchor_per_1M": anchor,
            }
        )
    built.sort(key=lambda item: (-item["composite"], item["city"]))
    for rank, item in enumerate(built, start=1):
        item["rank"] = rank
    chicago_out = next(item for item in built if item["geoid"] == "1714000")
    if abs(chicago_out["composite"] - 1) > 1e-12:
        raise SystemExit(f"Chicago composite is {chicago_out['composite']}")
    if chicago_out["implied_fleet_total_est"] != CHICAGO_FLEET:
        raise SystemExit(f"Chicago fleet is {chicago_out['implied_fleet_total_est']}")
    return built


def fmt_coef(value: float) -> str:
    return f"{round_half_up(value, 3):.3f}"


def fmt_num(value: int) -> str:
    return f"{value:,}"


def write_outputs(rows: list[dict]) -> None:
    with OUT_CSV.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=CSV_FIELDS, lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow(
                {
                    "rank": row["rank"],
                    "city": row["city"],
                    "state": row["state"],
                    "geoid": row["geoid"],
                    "pop_vintage2025": row["pop_vintage2025"],
                    "tti_urban_area": row["tti_urban_area"],
                    "peak_delay_hrs_per_commuter": row["peak_delay_hrs_per_commuter"],
                    "coef_peak": fmt_coef(row["coef_peak"]),
                    "empty_miles": "n/a",
                    "coef_empty": "n/a",
                    "wait_min": "n/a",
                    "coef_wait": "n/a",
                    "commute_min_acs": f"{row['commute_min_acs']:.1f}",
                    "coef_minutes": fmt_coef(row["coef_minutes"]),
                    "rail_stations": row["rail_stations"],
                    "rail_heavy": row["rail_heavy"],
                    "rail_light": row["rail_light"],
                    "rail_commuter": row["rail_commuter"],
                    "rail_per_100k": f"{round_half_up(row['rail_per_100k'], 2):.2f}",
                    "rail_per_1M": f"{round_half_up(row['rail_per_1M'], 1):.1f}",
                    "coef_rail": fmt_coef(row["coef_rail"]),
                    "jobs": row["jobs"],
                    "lodes_year": row["lodes_year"],
                    "jobs_per_100k": int(round_half_up(row["jobs_per_100k"], 0)),
                    "jobs_per_1M": int(round_half_up(row["jobs_per_1M"], 0)),
                    "coef_jobs": fmt_coef(row["coef_jobs"]),
                    "coef_jobs_transit": fmt_coef(row["coef_jobs_transit"]),
                    "composite": fmt_coef(row["composite"]),
                    "k": row["k"],
                    "k_of_7": row["k_of_7"],
                    "zero_rail_excluded": row["zero_rail_excluded"],
                    "thin": row["thin"],
                    "composite_excl_rail": fmt_coef(row["composite_excl_rail"]),
                    "implied_fleet_per_1M_est": row["implied_fleet_per_1M_est"],
                    "implied_fleet_per_100k_est": f"{round_half_up(row['implied_fleet_per_100k_est'], 1):.1f}",
                    "implied_fleet_total_est": row["implied_fleet_total_est"],
                    "tesla_robotaxis": row["tesla_robotaxis"] if row["tesla_robotaxis"] != "" else "n/a",
                    "tesla_per_1M": (
                        "n/a"
                        if row["tesla_per_1M"] == ""
                        else f"{round_half_up(row['tesla_per_1M'], 1):.1f}"
                    ),
                    "tesla_per_100k": (
                        "n/a"
                        if row["tesla_per_100k"] == ""
                        else f"{round_half_up(row['tesla_per_100k'], 2):.2f}"
                    ),
                }
            )

    zero_rail = sum(row["zero_rail_excluded"] for row in rows)
    tesla_n = sum(row["tesla_robotaxis"] != "" for row in rows)
    thin_n = sum(row["thin"] == "thin" for row in rows)
    lines = [
        "# Douma coefficient",
        "",
        "Chicago = 1.00. Cities are sorted by the composite, high to low.",
        "",
        "The composite is the geometric mean of the peak-delay, commute-minute, jobs, and jobs+transit coefficients, plus the rail coefficient when it is positive. A rail coefficient of 0 is left out of that mean and marked †. `k/7` counts the scaling metrics that entered the mean. Empty miles and wait time are n/a for every city, so they never enter `k`. The fleet columns are 3,661 cars per million residents times the composite (est.). Per 100k is that figure divided by 10.",
        "",
        f"Coverage of coefficients: peak delay 50/50, commute minutes 50/50, rail stations 50/50 ({zero_rail} of them are 0), jobs 50/50, jobs+transit 50/50, empty miles 0/50 (thin coverage), wait time 0/50 (thin coverage). Current Tesla robotaxi counts are filled for {tesla_n}/50 cities (thin coverage). Composites built from 3 or fewer metrics: {thin_n}.",
        "",
        "| Rank | City | Composite | k/7 | Peak | Minutes | Rail | Jobs | Jobs+transit | Excl. rail | Fleet per million (est.) | Fleet per 100k (est.) | Total fleet (est.) | Tesla per million |",
        "|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for row in rows:
        mark = "†" if row["zero_rail_excluded"] else ""
        tesla = "n/a" if row["tesla_per_1M"] == "" else f"{round_half_up(row['tesla_per_1M'], 1):.1f}"
        lines.append(
            "| {rank} | {city}, {state} | {comp}{mark} | {k} | {peak} | {minutes} | {rail} | {jobs} | {jt} | {excl} | {fleet} | {per100k} | {total} | {tesla} |".format(
                rank=row["rank"],
                city=row["city"],
                state=row["state"],
                comp=fmt_coef(row["composite"]),
                mark=mark,
                k=row["k_of_7"],
                peak=fmt_coef(row["coef_peak"]),
                minutes=fmt_coef(row["coef_minutes"]),
                rail=fmt_coef(row["coef_rail"]),
                jobs=fmt_coef(row["coef_jobs"]),
                jt=fmt_coef(row["coef_jobs_transit"]),
                excl=fmt_coef(row["composite_excl_rail"]),
                fleet=fmt_num(row["implied_fleet_per_1M_est"]),
                per100k=f"{round_half_up(row['implied_fleet_per_100k_est'], 1):.1f}",
                total=fmt_num(row["implied_fleet_total_est"]),
                tesla=tesla,
            )
        )
    lines.extend(
        [
            "",
            "† Rail coefficient is 0 (no heavy-rail, light-rail, or commuter-rail station inside the city boundary). That 0 is omitted from the geometric mean. Jobs+transit is still the average of the rail coefficient and the jobs coefficient, so the 0 remains inside that term.",
            "",
            "`Excl. rail` is the geometric mean of the peak, commute-minute, and jobs coefficients only. It drops both the rail coefficient and the jobs+transit coefficient.",
            "",
            "Population, station counts, job counts, and the per-million rates are in `douma_coefficients.csv`. Sources and the two known issues with this composite are in `README.md`.",
            "",
        ]
    )
    OUT_MD.write_text("\n".join(lines))


def coverage(rows: list[dict]) -> dict[str, int]:
    return {
        "cities": len(rows),
        "peak": 50,
        "empty": 0,
        "wait": 0,
        "minutes": sum(row["coef_minutes"] > 0 for row in rows),
        "rail": sum(1 for row in rows if row["coef_rail"] >= 0),
        "rail_zero": sum(row["zero_rail_excluded"] for row in rows),
        "jobs": sum(row["coef_jobs"] > 0 for row in rows),
        "jobs_transit": sum(row["coef_jobs_transit"] > 0 for row in rows),
        "tesla": sum(row["tesla_robotaxis"] != "" for row in rows),
        "thin_cities": sum(row["thin"] == "thin" for row in rows),
        "k4": sum(row["k"] == 4 for row in rows),
        "k5": sum(row["k"] == 5 for row in rows),
    }


def main() -> None:
    rows = build(load())
    write_outputs(rows)
    print(coverage(rows))
    top = rows[0]
    print(
        f"highest {top['city']} {fmt_coef(top['composite'])}; "
        f"Chicago rank {next(row['rank'] for row in rows if row['city'] == 'Chicago')}"
    )


if __name__ == "__main__":
    main()
