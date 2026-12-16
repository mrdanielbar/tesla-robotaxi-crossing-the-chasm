# Douma coefficient

The Douma coefficient scales a city's metrics into Chicago terms. Chicago is 1.00. "Douma" refers to James Douma's Chicago robotaxi model, which sizes that city at 10,000 cars.

This folder does not change the map site. The site's rounded target is 400 cars per 100,000 residents (one per 250). The anchor here is Douma's 10,000 cars divided by Chicago's Vintage 2025 population of 2,731,585, which is 3,660.88 cars per million residents, rounded half-up to **3,661 per million** (366.1 per 100,000, one car per 273 residents).

Per million residents is the primary scale. Per 100,000 is a secondary column on the count metrics and on the fleet.

## Rebuild

`build_douma.py` uses only the Python standard library and regenerates `douma_coefficients.csv` and `douma_table.md` from `raw/`:

```bash
python3 analysis/douma/build_douma.py
```

`fetch_inputs.py` re-downloads the public files and rewrites `raw/`. It needs the packages in `requirements.txt`. The repository gitignore ignores every `raw/` directory, so these small extracts are tracked with `git add -f analysis/douma/raw`.

```bash
python3 analysis/douma/fetch_inputs.py
python3 analysis/douma/build_douma.py
```

A second run of `build_douma.py` reproduces the same two output files.

## Definition

For each city and each metric, the coefficient is the city's value divided by Chicago's value. Count metrics (rail stations, jobs, fleet) are divided by population first, so the ratio is per million residents. Intensity metrics (delay hours per auto commuter, mean commute minutes) are a plain ratio.

The **composite** is the geometric mean of the unrounded coefficients that are strictly positive. Displayed coefficients are then rounded half-up to three decimals. Chicago's composite is 1.000.

`k/7` is how many of the seven scaling metrics entered that mean. The seven are peak delay, empty miles, wait time, commute minutes, rail stations, jobs, and jobs+transit. Empty miles and wait time are n/a for every city, so the highest `k` in this table is 5. A composite built from 3 or fewer metrics would be marked `thin`. None are: 33 cities are 5/7 and 17 are 4/7.

The fleet column is not an input. Implied fleet per million (est.) = 3,661 × composite. Implied total fleet (est.) = that rate times the city's Vintage 2025 population. Both are rounded half-up.

**Excl. rail** is a separate geometric mean of peak delay, commute minutes, and jobs only.

## Metrics

| Metric | Coverage | Rule |
|---|---:|---|
| Peak delay | 50/50 | TTI 2025 Urban Mobility Report, 2024 annual hours of delay per auto commuter |
| Empty miles | 0/50, thin coverage | No coefficient. See below |
| Wait time | 0/50, thin coverage | No coefficient. See below |
| Commute minutes | 50/50 | ACS 2024 1-year mean travel time to work |
| Rail stations | 50/50 | BTS IPCD 2022 stations inside the city boundary. 17 cities are 0, which is a count, not a missing value |
| Jobs | 50/50 | LODES WAC jobs per million residents. Michigan is 2021; every other state is 2022 |
| Jobs+transit | 50/50 | Arithmetic mean of the rail coefficient and the jobs coefficient |
| Tesla robotaxis, current | 7/50, thin coverage | Counts stored in `geofences/data/cards.json`, per million city residents |

Cities, in population order, are the 50 largest incorporated places in the Vintage 2025 estimates (summary level 162, Puerto Rico excluded). Orlando is 58th (333,888) and is not in the table. The card file's Orlando count of 15 is kept in `raw/tesla_robotaxis.csv` only.

Dallas and Fort Worth share the Dallas–Fort Worth–Arlington delay figure, and the same is true for the other paired cities in `raw/tti_delay_2024.csv` (Oakland with San Francisco–Oakland, Long Beach with Los Angeles–Long Beach–Anaheim, Aurora with Denver–Aurora, Mesa with Phoenix–Mesa). That is the published urban-area value, not a filled-in city value.

## Known issues

Jobs+transit double-counts the rail and jobs coefficients. It is their average, and that average then enters the geometric mean beside the rail coefficient and the jobs coefficient, so those two metrics are in the composite twice.

Leaving a zero rail coefficient out of the geometric mean nudges those cities up. A small positive rail coefficient stays in the mean and pulls it down, which is why Albuquerque (one commuter station) and Mesa (one light-rail station) rank at the bottom, below many cities with no rail at all. The dagger (†) in `douma_table.md` marks every city whose rail coefficient was dropped. The zero still affects jobs+transit, because that term averages the zero with the jobs coefficient. `Excl. rail` is the column that drops both the rail coefficient and the jobs+transit term.

## Sources

Population: U.S. Census Bureau, Population Estimates Program, Vintage 2025 incorporated-place totals, 1 July 2025, [sub-est2025.csv](https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/cities/totals/sub-est2025.csv). Chicago 2,731,585, Austin 1,002,632, Miami 489,812.

Peak delay: Texas A&M Transportation Institute, 2025 Urban Mobility Report, [complete-data-2025-umr-by-tti.xlsx](https://tti.tamu.edu/documents/umr/data/complete-data-2025-umr-by-tti.xlsx), sheet `urban areas`, year 2024, annual hours of delay per auto commuter. Chicago is 87.

Commute minutes: U.S. Census Bureau, American Community Survey 2024 1-year, geographic comparison table [GCT0801](https://www2.census.gov/programs-surveys/acs/data/2024/1_year_geographic_comparison_tables/GCT0801.csv), mean travel time to work of workers 16 and over who did not work from home. Chicago is 33.5 minutes. This is the minutes proxy. It is not rideshare trip duration. The Massachusetts DPU [2024 Rideshare Data Report](https://www.mass.gov/info-details/2024-rideshare-data-report) puts Boston rideshare trips at 17.2 minutes, and a national rideshare figure often cited from Schaller (2018) is about 23 minutes and 6.1 miles. Those are different measures and are not coefficients here.

Rail: Bureau of Transportation Statistics, Intermodal Passenger Connectivity Database, 2022 edition, from the National Transportation Atlas Database feature service `NTAD_Intermodal_Passenger_Connectivity_Database`. A station counts when it falls inside the Census Bureau's 2022 cartographic place boundary (`cb_2022_us_place_500k`) and is a heavy-rail station (facility type 9, `RAIL_H` = 1), a light-rail station (facility type 8, `RAIL_LIGHT` = 1), or a commuter-rail station (facility type 11, `RAIL_C` = 1). Intercity rail, airports, bus, and ferry terminals are not counted. Chicago is 123 heavy + 74 commuter = 197. The same 197 falls inside the detailed 2022 TIGER place boundary. Streetcar systems that IPCD does not class as those three facility types, including Kansas City, Milwaukee, Oklahoma City, and El Paso, are 0.

Jobs: U.S. Census Bureau, LEHD Origin-Destination Employment Statistics (LODES), version 8, workplace-area characteristics file `wac_S000_JT00`, total jobs (`C000`), assigned to places with the LODES block crosswalk (`stplc` = 2020 place GEOID). The 2022 workplace file is used for every state except Michigan, whose 2022 file is not published; Detroit uses 2021. Louisville's Vintage place is the consolidated-government balance (`2148006`). The crosswalk still splits that area's blocks between `2148006` and a legacy `2148000` (Louisville city). The blocks do not overlap, and the job count is their sum, 352,984. Chicago is 1,409,411 workplace jobs.

The jobs+transit term is included because, in Chicago, jobs and L-station entries both track rideshare pickups across the 77 community areas (r = 0.73 and r = 0.77), and jobs plus L entries fit pickups outside the core at R² = 0.888. Those fits are the reason for the term. This table does not re-estimate them. The term itself is the arithmetic mean of the two coefficients.

Empty miles and wait time do not have coefficients (0/50). A published San Francisco comparison lists average waits of UberX 3.2, Lyft 5.1, and Waymo 5.7 minutes ([robotaxiatlas.com/waymo-vs-uber-price](https://robotaxiatlas.com/waymo-vs-uber-price)); there is no Chicago figure to divide by. Fehr & Peers, in the 6 August 2019 memo "Estimated TNC Share of VMT in Six US Metropolitan Regions," does report September 2018 TNC miles by phase for Boston, Chicago, Los Angeles, San Francisco, Seattle, and Washington, and the Boston Region MPO's TDM23 calibrates ride-source deadheading to about 40–47% of ride-source VMT. Neither series is used, so those two columns stay n/a and do not enter `k`.

Current Tesla counts: the `robotaxis` field in `geofences/data/cards.json` (card version v4.22). Austin's note in that file dates 849 cars to 13 December 2026. The other six counts are the numbers stored in the same file. They are service-area counts, divided here by the incorporated-city population. The Bay Area card has no count, so San Francisco, San Jose, and Oakland are n/a.

## Cross-check

An independent computation with these same definitions matches the displayed composite within 0.001 for 49 of the 50 cities, and the implied fleet within 3 cars per million. Atlanta is the exception. This table counts 24 heavy-rail stations inside the city boundary; that computation has 23. Atlanta's composite here is 1.035, against 1.025 there, and the implied fleet is 3,791 per million against 3,751.
