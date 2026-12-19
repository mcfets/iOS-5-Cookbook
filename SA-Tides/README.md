# South Australia tides

A small web app that predicts tides for eleven South Australian tide gauges
(Gulf St Vincent, Spencer Gulf and the open coast). It shows the water level
now, the tide curve for any day, and a seven-day table of high and low water
that flags dodge tides.

Everything is calculated in the browser; there is no server and no API key.

## Run it

    cd SA-Tides
    python3 -m http.server 8000

Then open http://localhost:8000. (The page uses ES modules, so it needs to be
served over HTTP rather than opened as a file.)

## Files

- `index.html`: the page, its styles and its code.
- `stations.js`: harmonic constants and datums for each gauge.
- `vendor/tide-predictor.js`: `@neaps/tide-predictor` 0.11.0 (MIT), unmodified apart from the source-map comment.

## Data and limits

Harmonic constants are from TICON-4 (Hart-Davis, Dettmering and Seitz, 2025,
https://doi.org/10.17882/109129, CC BY 4.0) via the Neaps tide database.
Heights are metres above Lowest Astronomical Tide; times are Adelaide time.

These are astronomical predictions only and are not for navigation. Weather
routinely shifts real water levels. Official tables: https://www.bom.gov.au/australia/tides/
