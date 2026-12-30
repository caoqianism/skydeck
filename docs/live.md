# Deployment and data sources

## Bundled receiver bridge

Run `python3 server.py` or `docker compose up --build -d`. The default port is 8080. The health endpoint `/healthz` confirms that the web server is available. It reports whether a receiver source is configured, not whether upstream data is fresh.

Set `READSB_SOURCE` before starting the server. Supply a trusted file or HTTP(S) URL for a readsb-compatible snapshot. For a local file in Docker, mount its parent directory read-only and point the variable to the file **inside** the container. Do not mount a broad home directory. Browser clients cannot choose the upstream URL. Use direct URLs without redirects.

The [readsb JSON format](https://github.com/wiedehopf/readsb/blob/dev/README-json.md) requires current Unix seconds in `now`. Positions need `hex`, `lat`, `lon`, `seen_pos` or `seen`, and altitude in feet or a ground indication. The bridge reads up to 4 MiB, rejects snapshots older than 60 seconds and excludes stale, incomplete or invalid positions. It converts knots to km/h and feet to metres. The browser polls every five seconds. Aircraft outside the 90 km view are filtered **in the browser**. Any client allowed to use the bridge can read the entire normalized feed. Restrict access accordingly.

The receiver UI shows a range grid without invented local geography. Its report covers up to 4,096 distinct aircraft during the current session. It cannot infer destinations, live satellite passes, weather, photos, audio or Remote ID data from raw ADS-B. The included demo uses synthetic traffic and terrain.

## Custom service mode

For an existing service with enriched metadata, deploy the static frontend alongside your own backend. Do not set `READSB_SOURCE` in this mode. GitHub Pages alone serves the demo.

1. In a separate deployment copy set `mode` to `'live'` in `config.js`. Configure the observation point in Station setup. Custom live mode sends its latitude and longitude to the live and station endpoints.
2. Serve the routes below under the same origin. Keep upstream credentials on the server. Validate all fields and control access to receiver history.
3. A valid `ac` array switches the header to LIVE. Custom feed data older than 90 seconds disappears and the header switches to OFFLINE. The browser never silently switches to fixtures.

## Minimum feed

`GET /radar/api/live?lat=…&lon=…` runs every 20 seconds. This synthetic sample uses one flight. Supply numeric values as numbers.

```json
{
  "ac": [
    {
      "id": "sample01", "cs": "CSN5715", "icao": "CSN", "typ": "B738",
      "reg": "B-5742", "hex": "de0010", "org": "YIW", "dst": "TFU",
      "lat": 29.38, "lon": 119.925, "dx": -17, "dy": -9,
      "alt": 5624, "spd": 539, "hdg": 294, "vs": 980
    }
  ],
  "wx": {"temp": 18, "wdir": 315, "wind": 4, "code": 0}
}
```

Use a stable string ID. Offsets `dx` and `dy` are kilometres east and south of the reference point. Altitude is metres, speed and wind are km/h, vertical speed is ft/min, bearings are degrees, temperatures are Celsius. Optional route fields include `route_km`, `flown_km`, `rem_km`, `pct` and Unix seconds in `eta_ts`.

## Additional endpoints

See [demo.js](../src/demo.js) for sample response shapes. Map rings are arrays of longitude/latitude pairs.

| Path under `/radar/` | Consumer |
| --- | --- |
| `admin_zj.json` · `world_land.json` | Radar counties and atlas land rings |
| `api/history` | Historical trails and summary, every 60 seconds |
| `api/world` | Cities, endpoints and route distances |
| `api/stations?lat=…&lon=…` | CSS and ISS positions, next passes, every 30 seconds |
| `api/rain` · `api/raintile/{z}/{x}/{y}.png` | Availability and precipitation tiles |
| `api/airframe` · `api/logo/{icao}.png` | Aircraft metadata and carrier identity |
| `api/photo` · `api/imgproxy?…` | Photo metadata with same-origin proxy URL and credit, then the image |
| `api/rid` · `api/drones/log` | Receiver status and history |
| `api/tts?text=…` · `api/atc/vhhh` · `api/radio/{channel}` | User-activated Chinese announcements, tower audio and radio |

Native integrations are optional. A compatible Android host can expose `PadBattery.getStatus()` and `PadDroneRID.getState()`. Receiver uploads require live mode and explicit `shareRemoteId: true`. That option sends detections to `POST /radar/api/rid` and can disclose device and location information. Keep it off on public deployments. Do not expose unrestricted image or audio proxies. Check permission to display, store or relay each upstream source before enabling it.
