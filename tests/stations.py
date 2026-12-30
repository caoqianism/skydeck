"""Exercise the browser against a local readsb fixture. No external services."""

import json
import sys
import threading
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import create_server
from test_server import ROW

errors = []
out = Path("screenshots")
out.mkdir(exist_ok=True)
with TemporaryDirectory() as folder, sync_playwright() as pw:
    source = Path(folder) / "aircraft.json"
    source.write_text(json.dumps({"now": time.time(), "aircraft": [ROW]}))
    with create_server(port=0, source=str(source)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_port}/"
        b = pw.chromium.launch()
        p = b.new_page(viewport={"width": 1280, "height": 800})
        p.set_default_timeout(6000)
        p.on("pageerror", lambda err: errors.append(str(err)))
        p.on(
            "request",
            lambda r: (
                errors.append(r.url)
                if not r.url.startswith(base) or "?" in r.url
                else None
            ),
        )
        p.goto(base)
        p.select_option("select[name=city]", label="Sydney")
        p.fill("[name=bearing]", "0")
        p.fill("[name=width]", "60")
        p.click("#station-form button[type=submit]")
        p.wait_for_function("station.code==='SYD' && state.ac.length===1")
        assert p.inner_text("#feed") == "LIVE"
        assert p.evaluate(
            "station.zone==='Australia/Sydney' && windowFraction(355)<.5 && windowFraction(5)>.5 && windowFraction(170)>1"
        )
        assert p.evaluate(
            "isInWindowFOV({brg:355,elev:20,dist:4,alt:1200}) && !isInWindowFOV({brg:70,elev:20,dist:4,alt:1200})"
        )
        assert p.evaluate("Math.abs(stationXY(...destination(20,30))[0]-20)<.001")
        p.wait_for_timeout(500)
        p.screenshot(path=out / "receiver-test.png")
        p.click("#route")
        assert "33.67S" in p.inner_text("#det-modal")
        p.keyboard.press("Escape")
        p.click('footer button[onclick="openReport()"]')
        assert "This session" in p.inner_text("#rep-day")
        p.keyboard.press("Escape")
        source.write_text("{}")
        server.receiver.updated = 0
        p.evaluate("fetchLive()")
        assert p.inner_text("#feed") == "OFFLINE"
        assert p.evaluate("state.ac.length===0 && !DEMO")
        p.click(".brand")
        p.click("#configure")
        p.select_option("select[name=city]", label="New York")
        p.select_option("select[name=mode]", "demo")
        p.click("#station-form button[type=submit]")
        p.wait_for_function("station.code==='NYC'&&DEMO&&state.ac.length===9")
        assert p.evaluate("station.zone==='America/New_York' && state.ac[0].lon<0")
        p.click("#route")
        assert "W" in p.inner_text("#det-modal").split("POSITION")[-1]
        p.keyboard.press("Escape")
        p.reload()
        assert p.evaluate("station.name==='New York' && station.mode==='demo'")
        p.evaluate("station.longitude=179.95;station.latitude=0")
        assert p.evaluate("Math.abs(stationXY(-179.95,0)[0]-11.12)<.02")
        b.close()
        server.shutdown()
assert not errors, errors
print("Passed station setup, receiver, stale data, time zones, bearings and date line")
