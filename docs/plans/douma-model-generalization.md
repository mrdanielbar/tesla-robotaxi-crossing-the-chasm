# PLAN: Generalizing Douma's Chicago robotaxi model (Chicago → Austin → Miami)

Plan only. This document does not change site code, geofence polygons, or data files.

**Generalization split:** Population and urban-area vehicle-miles per person are widely published (50/50 of the largest U.S. cities). Rideshare trip volume, price per mile, deadhead share, trip length, peak shape, wait time, and center-versus-outskirts trip share are thin coverage (2/50 or 0/50), under about 25 of those 50 cities.

Source of the model: James Douma's public thread of 30 March 2024, https://x.com/jamesdouma/status/1774199547272851471. The figures below are the extracted calibration targets. They are not re-measured results. A later calibration either reproduces them from the Chicago trip file or records the gap.

Extracted targets:

- Demand: one week of Chicago rideshare trips, about 1.6 million rides, about 90 million rides a year.
- Fleet: 10,000 vehicles covering about 6,500 rides in progress at the peak.
- Revenue: $24 million that week on 10.8 million paid miles; $2.25 average per mile; about $4 per mile on an average trip.
- Deadheading: about 5 million unpaid miles that week. Average trip 18 minutes, median 14 minutes.
- Cost: $0.28 per mile for a $25,000 vehicle; $0.42 per fleet mile once deadheading is included.
- Service: more than 10 idle cars per square mile, then 30–60 second pickups off peak and under 2 minutes on Friday and Saturday nights.
- Per vehicle: about 55,000 miles a year and more than $100,000 a year. A $20,000 car over 10 years, present value about $800,000 at 5 percent.
- Chicago result: $1.25 billion revenue, $1 billion gross profit, 80 percent gross margin. Chicago treated as about 1 percent of the U.S. urban population.
- U.S. scale stated in the thread: about 1 million vehicles and about $100 billion gross profit a year, described as valid up to about 1 million vehicles. Ceiling stated there: a $0.40 per mile floor, 50 percent of U.S. vehicle-miles, $250 billion profit on $750 billion revenue.

The live site stores a rounded form of the people-per-car result: `douma_ratio` 250 and `avg_annual_mi_per_robotaxi` 49626 in `geofences/data/cards.json`. The 250 is a transferred constant. The 49,626 is a single Austin week of Tesla driverless miles (site method note), not a national rideshare measurement.

## Thin coverage

Coverage is counted against the 50 largest U.S. cities: incorporated places and consolidated cities ranked by Census population. In the Census 2020 place list of places with 50,000 or more people, the 50th row is Arlington, Texas, at 394,266 on 1 April 2020 (Census redistricting place file). Vintage 2025 still publishes every incorporated place, and its 15th city, Columbus, Ohio, is 938,396 on 1 July 2025 (Census Vintage 2025 release, 14 May 2026, Table 5). No place near the ACS 65,000 line can enter that top 50. A series published for every place, or every place of 65,000 or more, therefore covers 50/50.

A metric whose public coverage is under about 25 of those 50 cities is flagged thin coverage. The flag records the count. It does not drop the Chicago trip file as the calibration baseline, and it does not drop site geofence figures as local plug-ins. Each metric below states its count: 50/50, 2/50, 1/50, 0/50, or unverified.

Transferred model constants (the 250 ratio, the $0.28 per mile vehicle cost, the 5 percent discount rate) are assumptions. They are not data series and they do not receive a coverage count.

## 1. What generalizes, and the scaling input

These are the parts that can move to another large U.S. city from public inputs, with a working error target of 20–30 percent. Each row names the scaling input, the source, and the coverage count.

| Model part | Scaling input | Source | Coverage count | Error target |
|---|---|---|---|---|
| Saturation fleet, before a travel-intensity adjustment | Population of the geography being sized | U.S. Census Bureau, Population Estimates Program, Vintage 2025, all incorporated places. Chicago city is 2,731,585 on 1 July 2025 (same release, Table 5). Austin city is 1,002,632. Miami city is 489,812 (QuickFacts, Vintage 2025). | 50/50. The ranking itself is this series. | Population is a count, not a model error. The 20–30 percent target applies after the constant below is applied. |
| Same fleet, people-per-car constant | None. `douma_ratio` 250 is the site constant. Cross-check: 10,000 / 2,731,585 = 273 people per car (est., thread fleet divided by Vintage 2025 Chicago city population). 273 is 9 percent above 250 (est.). | Thread for 10,000; Census for population; `cards.json` for 250. | The constant was fit in one city. Population, the input it multiplies, is 50/50, and the Chicago cross-check is inside 20 percent (est.). | Keep 250 until the Chicago week is reproduced. Replacing 250 with the reproduced people-per-car figure is a calibration result, still (est.) until that week is published. |
| Travel intensity used to adjust the fleet | Daily vehicle-miles per person in the federal-aid urbanized area that contains the city, divided by the same rate for the Chicago, IL–IN urbanized area | FHWA Highway Statistics 2024, Table HM-71, 22 January 2026, https://www.fhwa.dot.gov/policyinformation/statistics/2024/hm71.cfm. Universe: federal-aid urbanized areas of 50,000 or more people. | 50/50 on that universe rule, because a top-50 city is larger than 50,000 people and sits in an urbanized area at least that large. The 2023 edition notes that a state can leave an area unreported. This plan confirmed the Chicago, Austin, and Miami–Fort Lauderdale rows in the 2024 table. A full name-join of all 50 cities was not done. Any later miss is recorded for that city and is not imputed. | The rate is measured. Using it as a stand-in for rideshare demand is the modeling step. See the band below. |
| National vehicle count implied by "Chicago is about 1 percent of U.S. urban population" | Chicago city population and the national urban population | Census 2020 urban population 265,149,027, 80.0 percent of 331,449,281 (Census urban-area facts, updated June 2023). Chicago city Census 2020 population 2,746,388. Share = 1.036 percent (est.). Inverse × 10,000 vehicles ≈ 965,000 vehicles (est.). | City population 50/50. National urban population is one national total. | The arithmetic is inside 20 percent of the thread's "about 1 million" (est.). It sizes a fleet. It does not size profit. |
| U.S. vehicle-miles in the ceiling case | National vehicle-miles, times an assumed share | FHWA VM-2, the national series this repo already uses (VM-2 2025 total stored in the site method notes). | Not a per-city series (one national total). Allocation to a top-50 city uses HM-71, which is 50/50. | The 50 percent share and the $0.40 per mile floor are thread assumptions, not published city metrics. Only the VMT denominator is a published series. |
| Land area for the idle-car count | Square miles of land | Census QuickFacts / Gazetteer land area for every place. Chicago city land area 227.73 square miles in 2020 (QuickFacts); 2024 Gazetteer `ALAND_SQMI` 227.748. | 50/50. | Area is measured. The "10 idle cars per square mile" multiplier is a thread constant. Wait times attached to that density are thin coverage (0/50) in section 2. |

### Fleet formula from the widely published inputs

For a geography whose population is `P`:

`fleet = (P / 250) × (VMT_per_person_in_its_urbanized_area / VMT_per_person_in_Chicago_IL-IN)`

Both factors are public. The product is (est.).

HM-71 2024 daily vehicle-miles per person (est., thousands of daily miles × 1,000 ÷ Census population in that table):

| Urbanized area | Population in HM-71 | Daily VMT (thousands) | Miles per person per day (est.) | Versus Chicago (est.) |
|---|---:|---:|---:|---:|
| Chicago, IL–IN | 8,671,746 | 167,787 | 19.35 | 1 |
| Austin, TX | 1,809,888 | 44,914 | 24.82 | +28% |
| Miami–Fort Lauderdale, FL | 6,077,522 | 146,045 | 24.03 | +24% |
| New York–Jersey City–Newark, NY–NJ | 19,426,449 | 281,852 | 14.51 | −25% |
| Dallas–Fort Worth–Arlington, TX | 5,732,354 | 157,387 | 27.46 | +42% |
| Atlanta, GA | 5,100,112 | 150,424 | 29.49 | +52% |

Austin and Miami urbanized areas sit inside a 30 percent band of Chicago's vehicle-miles per person (est.). Dallas–Fort Worth and Atlanta do not (est.). Population-only scaling (the site's current `douma_goal`) is an acceptable 20–30 percent transfer for Austin and Miami on this one measured dimension, and it is not acceptable for every top-50 urban area. The VMT-per-person multiplier is what makes the fleet formula eligible for the whole top 50.

What that band does not cover: rideshare's share of those vehicle-miles. Trip-level rideshare data are 2/50 (thin coverage). After the HM-71 adjustment, the remaining error is unmeasured and can exceed 30 percent (est.). Publish the adjusted fleet as (est.) with that caveat. Do not publish it as a ±20 percent fact.

### Public series considered and kept out of the minimum set

These series are widely published, or their city join is unverified, and they still do not measure a Douma quantity inside a known 20–30 percent error. They are not in the minimum fleet formula.

| Series | Coverage count | Why it is not in the minimum set |
|---|---|---|
| ACS 1-year table B08301, means of transportation to work, including the taxicab line. Census publishes 1-year ACS for every place of 65,000 or more. | 50/50 | Taxicab-to-work is not a rideshare trip count. Most rideshare trips are not journeys to work. The error against TNC volume is unquantified and is not assumed to be inside 20–30 percent. |
| LEHD LODES workplace and residence totals, all states and the District of Columbia, with Census place boundaries | 50/50 | Counts jobs, not TNC trips. Do not convert a downtown job share into a downtown trip share. |
| EIA Electric Power Monthly Table 5.6.A, average retail electricity price by state, all 50 states and the District of Columbia | 50/50 at state grain, so every top-50 city inherits its state | The thread's $0.28 per mile is not split into energy and depreciation. Applying a state price would require inventing that split. Leave $0.28 as a transferred assumption. |
| Texas A&M Transportation Institute, 2025 Urban Mobility Report, 101 urban areas. This repo already stores Austin at 64 annual hours of delay per auto commuter and Miami at 93. | Unverified. Austin and Miami are inside the 101. A join of all 50 city names to those 101 areas was not done. | Until that join is published, the count stays unverified, so delay hours are not used as a scaler. They also measure auto-commuter delay, not pickup wait time. |
| FHWA HPMS clipped to a city boundary | 50/50. The national HPMS file is public and TIGER place boundaries exist for every place. It is a multi-gigabyte build, not a published city table. | HM-71 is the readily published form. Use HPMS clips only where this repo has already computed them (section 3 plug-ins). |

### Site density shrink is a different model

`geofences/data/fence_extras.json` already stores a density ratio against Chicago's densest 90 percent of block-group area (Census 2020 PL 94-171, site method note): Austin 2,436.2 versus Chicago 13,163.0, ratio 0.1851, adjusted goal 732; Miami 9,859.8 versus 13,163.0, ratio 0.7491, adjusted goal 1,589. Those adjusted goals equal the population goal times the density ratio. For Austin that is an 81 percent cut from the population goal (est.), outside 20–30 percent. Douma's idle-car rule moves the other way: a larger area raises the idle stock. Do not adopt the density-ratio shrink as the generalized model.

QuickFacts city density for Chicago in 2020 is 12,059.8 people per square mile on 227.73 square miles. The site's 13,163 figure is the densest-90-percent measure. The idle-car check in section 3 uses the QuickFacts land area, not 13,163.

## 2. Area-specific metrics and thin coverage

Chicago's open Transportation Network Providers trip files are unusually rich: every reported trip, with start and end rounded to 15 minutes, duration, miles, fare rounded to $2.50, tip rounded to $1, trip total, and pickup and dropoff community area and census tract (tracts suppressed in some cases). From 2023 the files also include the percent of time and distance inside the city. A 2025 U.S. Department of Energy / ORNL review of shared-mobility data states that, as of 2023, only Chicago and New York City regularly published TNC trip-level open data. That is 2/50, thin coverage. New York's feed is the Taxi and Limousine Commission trip records. It can be a second calibration city later. It does not supply Austin or Miami.

Deadhead miles are not a column even in Chicago. The thread's 5 million unpaid miles are inferred.

| Model part | Per-city input it actually needs | What exists | Coverage count | Flag |
|---|---|---|---|---|
| Trip volume and trips per capita | Count of TNC trips in the same geography as the population | Chicago TNP trips, by year file, on data.cityofchicago.org: 2018–2022 `m6dm-c72p`; 2023–2024 `n26f-ihde`; 2025– `6dvr-xwnh`; 2026 `8bbv-3wbe`. NYC TLC trip records are the other confirmed trip-level feed (ORNL, as of 2023). | 2/50 confirmed for trip-level open data. | Thin coverage. Outside Chicago and New York the count is not in an open trip file. |
| Paid miles, mean and median trip length, trip minutes | `trip_miles` and `trip_seconds` on each trip | Same Chicago and NYC feeds. 15-minute rounding in Chicago limits duration. | 2/50 | Thin coverage. ACS commute time is a different quantity and is not a substitute (section 1). |
| Peak simultaneous rides and the peak profile | Overlapping trips by time of day and day of week | Same feeds, and only there. Chicago timestamps are rounded to 15 minutes, so the peak count is coarse. | 2/50 | Thin coverage. The 10,000 / 6,500 sizing ratio does not travel as a measured input. |
| Share of trips in the center, the outskirts, and the rest of the region | Trip ends coded to neighborhoods or tracts | Chicago community areas and tracts. NYC taxi zones. LODES can map jobs for every city and must not be relabeled as this share. | 2/50 for trips | Thin coverage. |
| Price per paid mile and revenue | Fare, taxes, and tip consistent with the thread's $2.25 and the separate "about $4 per mile" | Chicago `fare` and `trip_total`, with fare rounded to $2.50, so a $2.25 average cannot be exact. NYC fare breakdown is more detailed. No public current fare table covers the other large cities. Commercial fare scrapes are not open data. | 2/50 | Thin coverage. Revenue, gross profit, the 80 percent margin, and the present-value story stay in Chicago. |
| Deadhead share and the step from $0.28 to $0.42 per fleet mile | Unpaid miles, or empty time between trips | Not reported in the Chicago TNP schema. Not reported in a national file. | 0/50 observed | Thin coverage, including Chicago. Carry the thread's unpaid-mile ratio only as a labeled prior. |
| Pickup wait time (30–60 seconds, under 2 minutes) | Idle vehicles, street speeds, and the spatial clustering of requests | The idle-density rule needs land area, which is 50/50. Speeds on the National Performance Management Research Data Set are not a readily public city table. TTI delay is unverified against the top 50 and is not a wait time. | 0/50 as a public wait-time series. TTI city join: unverified. | Thin coverage. Compute `10 × land area` everywhere as an idle-stock floor (est.), and do not attach the Chicago wait times to that floor. |
| $0.28 per mile vehicle cost, $25,000 and $20,000 vehicle prices, 5 percent, 10 years | No city field. These are thread assumptions. | EIA state electricity prices are 50/50 at state grain and still cannot be applied without an energy share the thread does not give. | Not a per-city series (thread assumptions). EIA, if split out later: 50/50. | Transfer as assumptions, or drop them. They are not confirmed city facts. |
| This site's geofence area and current robotaxi count | A service polygon and an in-service fleet | `fence_extras.json` and `cards.json` for the cities this site maps. Robotaxi Tracker counts are community estimates for operating cities. | Unverified as an exact top-50 count. The site files name service areas for Austin, Dallas, Houston, Fort Worth, San Antonio, Tampa, Orlando, Miami, and the Bay Area, which is under about 25 of 50. | Thin coverage. Plug-ins for Austin and Miami in section 3. |
| `avg_annual_mi_per_robotaxi` 49626 | Driverless miles and cars in one Austin week | Site method: Tesla Robotaxi Safety Report, Austin week ending 18 October 2026. | 1/50 | Thin coverage. Do not use it as Douma's 55,000 miles. Those are different measurements. |

### Texas and Florida proxies

No statewide trip-level TNC file was confirmed for Texas or Florida in this review.

Confirmed, and thin coverage:

- RideAustin published trip records for about June 2016 through April 2017 on data.world (about 1.5 million trips, one nonprofit operator during a period when the large TNCs were not operating in Austin). Historical, one operator, one city (1/50). Not the current market. Excluded.
- Seattle requires quarterly aggregate TNC reports (city of Seattle business-regulation pages), which shows how a city can publish totals without a trip file. Seattle is not Austin or Miami. Coverage 1/50, thin coverage.
- The ORNL review cites annual aggregate ridership reports for the District of Columbia and Massachusetts. Aggregates, two jurisdictions. That is under about 25 of the top 50 cities, so thin coverage. An exact top-50 city count for those reports was not joined (unverified beyond the two named jurisdictions).
- Miami International Airport pickup activity for Uber and Lyft in 2016–2018 was reported by Miami Today on 25 June 2019 (airport pickups, not citywide trips, and not a current open dataset). Excluded. Whether the airport still publishes a machine-readable series was not confirmed. Unverified as a current source.
- Austin-Bergstrom's ground-transportation system tracks TNC entries for the airport's own use (trade press, 2020). A public trip-count series for that airport was not confirmed. Unverified.

Census commute tables, HM-71, and LODES remain available for Austin and Miami and remain the wrong units for the rows in the table above.

## 3. Adaptation steps

Order is fixed: reproduce Chicago, then scale Austin, then scale Miami. Do not fit Austin or Miami to the thread's dollar totals.

Every derived number below is (est.). Source counts are cited in sections 1 and 2.

### Step A — Chicago calibration baseline

Purpose: replace the thread's rounded week with sums from the public trip file, then freeze the people-per-car constant. This step uses a trip file with thin coverage (2/50) on purpose. It is the baseline, not a template to copy trip rates from.

Minimum inputs:

1. One complete week of Chicago TNP trips from the 2018–2022 file (`m6dm-c72p`), which is the file that existed by 30 March 2024. Publish the start and end timestamps. Choose a week with no federal holiday, and run a second week in another season. The thread says the week was random; the original week cannot be identified from the text.
2. A stability week from the 2023–2024 file (`n26f-ihde`) or a later file, using `percent_distance_chicago` so miles outside the city are visible.
3. Vintage 2025 Chicago city population, 2,731,585, and 2020 land area, 227.73 square miles.
4. HM-71 2024 Chicago, IL–IN row: population 8,671,746 and 167,787 thousand daily vehicle-miles. This is the urbanized area (land area 2,337.89 square miles in the 2020 urban-area facts), not the city. Keep the two geographies separate. The thread's "about 1 percent" matches the city share of national urban population, 1.036 percent (est.), not the urbanized area's 3.27 percent share (est., 8,671,746 / 265,149,027).

Computations to publish, each beside the thread target:

- Trip count that week, beside about 1.6 million. Annualized × 52 beside about 90 million. The extracted weekly figure annualizes to 83.2 million (est.), about 8 percent under 90 million (est.), which is the size of rounding already inside the thread.
- Sum of `trip_miles`, beside 10.8 million paid miles.
- Sum of `trip_total` / sum of `trip_miles`, and sum of `fare` / sum of `trip_miles`, beside $2.25 and beside the separate "about $4 per mile." Report both ratios. Do not force one definition. Fare rounding to $2.50 means the fare ratio will not land on $2.25 exactly.
- Mean and median `trip_seconds`, beside 18 and 14 minutes. State the 15-minute timestamp rounding.
- A coarse peak of trips whose rounded intervals cover the busiest 15 minutes, beside about 6,500. This is (est.) even in Chicago.
- People per car = 2,731,585 / fleet. The fleet of 10,000 is the thread's result, not a column. If the reproduced peak, at the thread's implied spare ratio of 10,000 / 6,500 = 1.54 vehicles per peak trip (est.), implies a different fleet, publish that fleet and the new people-per-car figure as (est.).
- Idle-stock floor = 10 × 227.73 = 2,277 cars (est.). The thread's 10,000 − 6,500 = 3,500 vehicles not in a paid trip at the peak (est.). Record whether 3,500 is above 2,277. That is the check on whether the demand fleet already satisfies the idle-density rule inside the city.
- Paid miles per vehicle per year if the fleet is 10,000: 10.8 million × 52 / 10,000 = 56,160 (est.), beside about 55,000. Adding the thread's 5 million unpaid miles raises annual miles per vehicle to 82,160 (est.). The trip file cannot confirm the unpaid miles.
- Week revenue × 52 beside $1.25 billion. The extracted $24 million × 52 = $1.248 billion (est.).

Deadhead, wait time, and the $0.42 per mile figure are not outputs of this file. Leave them marked as thread assumptions.

Acceptance: trip count and paid miles within the thread's own rounding, on the order of the 8 percent annualization gap above (est.). A miss larger than 30 percent on trip count or paid miles means the extracted week is not usable as the constant, and the site's 250 ratio stays a round number rather than a calibrated one. Fare per mile is expected to miss $2.25 by more than the trip count because of $2.50 rounding.

Optional check, still not a generalization: trips per person in Chicago versus trips per person in New York from the TLC feed. If those two public cities differ by more than 30 percent (est.), say so in the calibration note. That result is a warning about the residual in section 1. It is not an Austin or Miami input.

### Step B — Austin

Minimum inputs (population 50/50, HM-71 50/50, land area 50/50):

1. Population of the geography being sized. Two geographies, not one blended number.
   - City: Census Vintage 2025, Austin city, 1,002,632 on 1 July 2025. Rank 12 in that release's Table 5, the same rank the site prints.
   - Geofence: 988,628 residents already stored on the Austin card in `cards.json` (2020 census blocks inside the 9 November 2026 fence).
2. HM-71 2024 Austin, TX urbanized area: population 1,809,888 and 44,914 thousand daily vehicle-miles. Miles per person per day 24.82 (est.), +28 percent versus Chicago's 19.35 (est.).
3. Land area of the geography, kept separate.
   - City land area: take it from Census QuickFacts or the Gazetteer at implementation. Do not copy the geofence area into the city row.
   - Geofence: 443.052649 square miles in `fence_extras.json` for the 9 November 2026 fence (`card_stem` `austin-2026-11-09`).

Site plug-ins with thin coverage (unverified as an exact top-50 count, and under about 25 of 50 in the site files), used only as local context:

- Current robotaxis: 849 in `cards.json`. Compare to the goal. Do not use 849 as a Douma input.
- Card population goal already on the site: `douma_goal` 3,955, which is 988,628 / 250.
- Geofence annual vehicle-miles already computed for the card: 9,006,592,416. This is HPMS inside the fence, not HM-71. The Austin urbanized area's annualized HM-71 total is 44,914 × 1,000 × 365 = 16.39 billion (est.). Do not swap them.
- Do not use adjusted goal 732.

Results to publish, geofence geography:

- Population-only fleet = 3,955. Same as today's card. (est.) as a saturation target.
- Intensity-adjusted fleet = 3,955 × (24.82 / 19.35) = 5,072 (est.).
- Idle-stock floor = 10 × 443.052649 = 4,431 cars (est.).

Reading the three numbers: the idle floor is larger than the entire population-only fleet (est.). Inside this fence the Chicago service rule and the Chicago people-per-car rule describe different fleets. The service-level claim (30–60 second pickups) does not transfer to the Austin fence on these inputs. Publish both fleets and stop. Do not add 4,431 to 5,072; the thread does not say the idle floor sits on top of a fleet that was itself sized without idle stock. The Chicago check in Step A is what decides whether the floor is already inside the demand fleet.

Error band for the Austin geofence fleet: ±30 percent (est.) around 5,072 only if rideshare trips per person scale with HM-71 vehicle-miles per person. The +28 percent intensity gap versus Chicago is measured (est.) and is inside the allowed band. The rideshare-share residual is not measured in Austin and can push the result outside 30 percent (est.). Revenue, deadhead, trip length, and wait time: no band, because those inputs are thin coverage (2/50 or 0/50). Leave them as Chicago assumptions or omit them.

City-proper variant, for a like-with-like comparison to Chicago city: fleet = (1,002,632 / 250) × (24.82 / 19.35) = 5,144 (est.). Attach the idle floor only after the Gazetteer land area is read. Do not apply 443.05 square miles to the city population.

### Step C — Miami

Minimum inputs (population 50/50, HM-71 50/50, land area 50/50):

1. Population, again as two geographies.
   - City: Census Vintage 2025, Miami city, 489,812 on 1 July 2025. The site's rank label is #41. That rank is the site's Vintage 2025 place rank, not a figure recomputed here.
   - Geofence: 530,186 residents on the Miami card in `cards.json`. The fence population is higher than the city population because the fence includes other places (the site's fence file lists Hialeah, Doral, Coral Gables, and Sweetwater among places meeting its label rule).
2. HM-71 2024 Miami–Fort Lauderdale urbanized area: population 6,077,522 and 146,045 thousand daily vehicle-miles. Miles per person per day 24.03 (est.), +24 percent versus Chicago (est.). This urbanized area is the whole Miami–Fort Lauderdale area (2020 land area 1,244.18 square miles), not the 59-square-mile fence and not the city of Miami.
3. Land area.
   - City: Census QuickFacts or Gazetteer at implementation.
   - Geofence: 59.130867 square miles in `fence_extras.json` (16 November 2026 fence).

Site plug-ins with thin coverage (same unverified top-50 count as Austin, under about 25 of 50 in the site files):

- Current robotaxis: 238 in `cards.json`.
- Population goal on the card: `douma_goal` 2,121, which is 530,186 / 250.
- Geofence annual vehicle-miles on the card: 4,210,843,785 (HPMS). The urbanized area's annualized HM-71 total is 146,045 × 1,000 × 365 = 53.31 billion (est.). Do not swap them.
- Do not use adjusted goal 1,589.

Results to publish, geofence geography:

- Population-only fleet = 2,121 (est.).
- Intensity-adjusted fleet = 2,121 × (24.03 / 19.35) = 2,634 (est.).
- Idle-stock floor = 10 × 59.130867 = 591 cars (est.).

The idle floor is well below the demand fleet (est.), which is the Chicago pattern (demand fleet above the area floor) rather than the Austin-fence pattern. That is a structural comparison, not a measured wait time. Wait time (0/50), deadhead (0/50), trip length (2/50), peak shape (2/50), and price per mile (2/50) stay thin coverage.

Error band: ±30 percent (est.) around 2,634 under the same rideshare-follows-VMT-per-person assumption. The measured intensity gap is +24 percent (est.), inside the band. The same unmeasured rideshare-share residual applies, and Miami's tourist and airport trips make that residual a real risk rather than a footnote. No dollar band.

City-proper variant: fleet = (489,812 / 250) × (24.03 / 19.35) = 2,433 (est.). Idle floor uses city land area from the Gazetteer when it is read, not 59.13.

### What not to do in any step

- Do not scale Chicago's $1.25 billion, $1 billion profit, or 80 percent margin by population. Price is thin coverage (2/50) and deadhead is thin coverage (0/50).
- Do not treat airport pickup counts, RideAustin, or ACS taxicab commute as the missing trip file.
- Do not change `douma_ratio`, card goals, or geofence files as part of this plan. A later implementation can replace 250 only after Step A publishes a reproduced people-per-car figure.

## Thread arithmetic to verify, not to extend

These identities use only the extracted rounded inputs. They are (est.). Step A replaces them with file sums.

- $24 million / 10.8 million miles = $2.22 per mile, beside the stated $2.25.
- $24 million × 52 = $1.248 billion, beside $1.25 billion.
- $1 billion / $1.25 billion = 80 percent, matching the stated margin.
- A $100,000 annual flow for 10 years at 5 percent has present-value factor 7.72 (est.), or about $772,000, beside about $800,000. This identity travels only if the $100,000 travels, and the $100,000 needs price and deadhead, which do not.

## Sources

- Douma thread, 30 March 2024: https://x.com/jamesdouma/status/1774199547272851471
- Chicago TNP trips: https://data.cityofchicago.org/Transportation/Transportation-Network-Providers-Trips-2018-2022-/m6dm-c72p and the successor files named in section 2
- Census Vintage 2025 city estimates, 14 May 2026: https://www.census.gov/newsroom/press-releases/2026/vintage-2025-city-town-pop-estimates.html
- Census QuickFacts, Chicago city (population, 2020 land area 227.73, 2020 density 12,059.8): https://www.census.gov/quickfacts/chicagocityillinois
- Census 2020 urban-area facts (urban population 265,149,027; Chicago, Austin is not in the top-10 table; Miami–Fort Lauderdale land area 1,244.18): https://www.census.gov/programs-surveys/geography/guidance/geo-areas/urban-rural/2020-ua-facts.html
- Census 2020 places of 50,000 or more, 50th row Arlington, Texas, 394,266: Census redistricting place-change file
- ACS 1-year geography rule (places of 65,000 or more): https://www.census.gov/data/developers/data-sets/acs-1year.2024.html
- FHWA HM-71 2024: https://www.fhwa.dot.gov/policyinformation/statistics/2024/hm71.cfm
- EIA Electric Power Monthly Table 5.6.A (state prices; not used in the minimum set): https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=table_5_06_a
- ORNL/DOE shared-mobility data review (trip-level open data, as of 2023, limited to Chicago and New York): https://doi.org/10.2172/2500765
- Site files, unchanged by this plan: `geofences/data/cards.json`, `geofences/data/fence_extras.json`, `geofences/data/metro_vmt_hm71.json`, `geofences/data/congestion_tti_2025.json`
