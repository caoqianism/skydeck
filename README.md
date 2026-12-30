# SkyDeck

**A vintage flight radar for your window.** Turn a spare tablet into an aircraft display with a paper chart, a split-flap flight board and a view sector that matches your window. Inspired by watching aircraft over Yiwu, China.

[**Try the demo**](https://caoqianism.github.io/skydeck/) · [Screen gallery](https://caoqianism.github.io/skydeck/docs/gallery.html) · [中文说明](docs/zh-CN.md) · [MIT](LICENSE)

![SkyDeck in demo mode with a flight from Yiwu to Chengdu](docs/radar.webp)

## Pick a starting point

| Mode | What you get | What you need |
| --- | --- | --- |
| **Demo** | Nine simulated aircraft, sample weather, passes, routes and reports | A browser |
| **Receiver** | Local aircraft positions, tracks, window alerts, cards and session statistics | A readsb feed you control and Python or Docker |
| **Custom** | Integration points for enriched routes, live weather, photos, orbital passes, Remote ID and radio | Your own [compatible backend](docs/live.md) |

The public site runs simulated data. Choosing a city changes your reference point, clock and window geometry. It does not subscribe you to a flight service. The included server reads your own receiver data. No accounts, cloud keys or build tools are required for the demo.

## Start in a browser

Open the [demo](https://caoqianism.github.io/skydeck/) and select **Yiwu demo**, or choose a preset, point the dial towards your window and press **Save & start**. The bearing is measured clockwise from true north. Select the wing badge and **Station setup** to change it later.

For offline use, download the [release](https://github.com/caoqianism/skydeck/releases/latest), extract it and open `index.html`. Browser location permission is optional. On devices that restrict local file storage, run the bundled server instead.

![Station setup with observation point, traffic source and compass](docs/setup.webp)

## Connect a local receiver

Use Python 3.10 or later. The server has no third-party runtime dependencies. Start from the repository root and open [localhost](http://127.0.0.1:8080/).

```sh
python3 server.py
```

For real positions, set `READSB_SOURCE` to the path of a current [readsb aircraft.json](https://github.com/wiedehopf/readsb/blob/dev/README-json.md) or a trusted HTTP(S) endpoint serving the same format.

```sh
READSB_SOURCE=/run/readsb/aircraft.json python3 server.py
```

### Docker Compose

```sh
docker compose up --build -d
```

To connect to an existing receiver, replace the example host with an address reachable **from the container**.

```sh
READSB_SOURCE=http://receiver.local/tar1090/data/aircraft.json docker compose up --build -d
```

Select **ADS-B receiver** in Station setup and set a nearby observation point. The display covers 90 km around that point. A green LIVE label reflects a fresh feed, even when there are no nearby aircraft. A missing or stale snapshot produces OFFLINE. When a flight lacks route metadata, its tiles show bearing and track. Receiver reports cover the current browser session.

The default listener is loopback only. For a tablet on a trusted LAN, bind to the host's private LAN address using `SKYDECK_HOST` with Python or `BIND_ADDRESS` with Compose. Open the host IP on port 8080. The server has no authentication. Keep it off the public internet. See [deployment details](docs/live.md).

## Explore the display

| Flight board | Skycards |
| --- | --- |
| ![Split-flap board](docs/board.webp) | ![Aircraft collection](docs/cards.webp) |
| ![Flight detail](docs/flight.webp) | ![Route atlas](docs/routes.webp) |

- Tap an aircraft for details, or select a traffic row to keep a flight in view. Use **Range** to change scale and **Trails** for track history.
- **Board** follows up to nine flights. **Cards** groups collected aircraft by type or registration. **Report** summarizes traffic.
- **Art** uses a shared illustration. **3D** shows a schematic model. **Photo** falls back to artwork without a photo service.
- **Tower** uses an available English on-device speech voice in demo and receiver modes. Availability depends on the browser and installed voices. Radio audio requires your own service.
- Tap the clock for fullscreen. Use the wing badge for night mode and automatic standby. Touch the screen to wake it.

## Privacy, testing and license

The demo and receiver modes calculate distances locally. Station preferences and cards are stored in this browser. Clear site data to reset them. The custom backend can receive station coordinates. Never commit private configuration or upstream credentials.

For observation and entertainment only. Aircraft can be missing, displaced or delayed. The sector is a geometric estimate. The displays are unsuitable for navigation, collision avoidance and safety decisions.

See [checks and contributions](docs/checks.md), [asset notices](NOTICE.md) and the [MIT License](LICENSE).
