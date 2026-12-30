# Interface review

[Browse the screen gallery](gallery.html) · [Run the checks](../tests/screens.py)

Chromium was tested with simulated data at 1280 × 800 and 390 × 844. Additional dashboard snapshots cover 1024 × 768, 1280 × 720 and 1440 × 900. All gallery pictures come from demo mode.

| Screen family | Visual review |
| --- | --- |
| Radar and tower | Paper background, forest-green masthead, split-flap codes, range buttons and legibility |
| Flight details | Aircraft fallback, flight instruments, telemetry and scrolling |
| Flight board | Seven desktop columns, four mobile columns, return to selected flight |
| Skycards | Grouped and individual views, type drill-down, schematic aircraft, filters and paging controls |
| Routes and report | Mint chart, route labels, 24-hour metrics and carrier list |
| Remote ID and orbital passes | Detection rows, station times and heading contrast |
| Display and radio | Fullscreen, night, standby and unavailable service controls |
| Artwork, photo fallback and 3D | Selector, framing and captions |
| Weather and tracks | Both overlays active |
| Night and standby | Dimmed interface, clock and wake behavior |
| Window and Remote ID alerts | Simulated overlays and dismissal |

The screen script also checks page errors, out-of-project requests, five ranges, selected controls, empty traffic and empty collections. Screenshots support manual review. They are not pixel-difference tests.

## Run locally

From the repository root run these commands in an isolated Python development environment.

```sh
python3 -m unittest discover -s tests
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/stations.py
python3 tests/screens.py
```

The station test uses a temporary local feed to check unit conversions, change of city, date-line geometry, a north-crossing view sector, offline handling and persistence. Browser screenshots land in the ignored `screenshots/` folder. Physical receivers, speech voices and native device bridges require separate hardware testing.

## Contributing

Open a small pull request describing the change and the checks you ran. Include tablet and phone screenshots for visual work. Use synthetic data and remove locations, receiver addresses and identifiers from reports. Include provenance and license details for any new artwork or datasets.
