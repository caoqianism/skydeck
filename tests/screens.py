"""Run from a clean checkout with Python Playwright and Chromium."""

from pathlib import Path
from playwright.sync_api import sync_playwright
import os

ROOT = Path(__file__).resolve().parents[1]
url = "https://preview.test/project/"
out = Path(os.getenv("SHOTS", ROOT / "screenshots"))
out.mkdir(exist_ok=True)
errors = []


def serve(route):
    path = route.request.url
    if not path.startswith(url):
        errors.append("external request: " + path)
        return route.abort()
    local = ROOT / (path[len(url) :] or "index.html")
    if not local.is_file():
        errors.append("missing asset: " + path)
        return route.abort()
    route.fulfill(path=local)


with sync_playwright() as pw:
    b = pw.chromium.launch()
    for label, w, h in [
        ("pad", 1280, 800),
        ("phone", 390, 844),
        ("wide", 1280, 720),
        ("tablet", 1024, 768),
        ("padpro", 1440, 900),
    ]:
        p = b.new_page(viewport={"width": w, "height": h})
        p.set_default_timeout(3000)
        p.on(
            "pageerror",
            lambda e: (
                (print(e.stack[:320], flush=True), errors.append(str(e)))
                if len(errors) < 5
                else None
            ),
        )
        p.route("**/*", serve)
        p.goto(url)
        run = p.evaluate
        run("document.fonts.ready")

        def shot(name, action=None):
            if action:
                run(action)
            p.wait_for_timeout(140)
            p.screenshot(
                path=out / (label + "-" + name + ".png"),
                full_page=name in ("radar", "board", "model", "wx", "night", "photo"),
                animations="disabled",
            )
            assert run("document.documentElement.scrollWidth<=innerWidth+1"), name
            assert p.locator("header").inner_text().count(":") == 2

        shot("setup")
        p.locator("#start-demo").click()
        p.wait_for_function("!document.querySelector('#station-dialog').open")
        run("updateUI()")
        shot("radar")
        assert run(
            "state.ac.length===9 && blips.length>0 && !!state.stations.length"
        ), errors
        if label not in ("phone", "pad"):
            p.close()
            continue
        for view, action in [
            ("flight", "openCurrentDetail()"),
            ("settings", "prefs()"),
            ("orbit", "orbit()"),
            ("rid", "openDroneLog()"),
            ("report", "openReport()"),
            ("routes", "openWorld()"),
            ("cards", "openCards()"),
        ]:
            shot(view, action)
            if view == "cards":
                assert run(
                    "Array.from(document.querySelectorAll('.scard')).every(c=>c.scrollHeight<=c.clientHeight+1)"
                )
                shot("types", "document.querySelector('.scard').click()")
                shot("all", "drillCardType(null);setCardMode('ALL')")
                for f in ["SSR", "SR", "R"]:
                    run("document.querySelector('[data-rf=" + f + "]').click()")
                    assert run('!!document.querySelector(".scard")')
            p.keyboard.press("Escape")
            assert not p.locator("dialog[open],.modal-bg.show").count()
        shot("board", "toggleSplitFlap()")
        assert run("document.querySelector('.sf-rows').scrollWidth<=innerWidth")
        assert run(
            "document.querySelector('.sf-row').getBoundingClientRect().right<=innerWidth"
        )
        p.locator(".sf-row").first.click()
        assert run("state.selectedId==='CSN5715'")
        shot("model", "mode('3d')")
        shot("photo", "mode('photo')")
        shot("wx", "mode('art');toggleRain();toggleHistTrails()")
        shot("night", "toggleNight()")
        shot("idle", "toggleNight();enterIdleSS()")
        p.keyboard.press("Escape")
        assert not run("state.idleOn")
        # Hold fixture alerts in place while the real polling loop is running.
        run("window.updateUI=()=>{}")
        for kind, data in [
            ("win", "getLiveAc()[0]"),
            (
                "drone",
                "{id:'DEMO-01',hasLoc:true,dist:0.38,brg:40,alt:86,rssi:-61,source:'Sample'}",
            ),
        ]:
            shot(
                kind,
                "state.drones="
                + ("[" + data + "]" if kind == "drone" else "[]")
                + ";renderStormCard('"
                + kind
                + "',"
                + data
                + ")",
            )
            p.locator(".storm-dismiss").click()
            assert not run("state.stormMode")
            run("state.drones=[]")
        p.close()
    # Exercise visible controls using pointer input and check empty/error states.
    p = b.new_page(viewport={"width": 1280, "height": 800})
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.route("**/*", serve)
    p.goto(url)
    p.locator("#start-demo").click()
    p.set_default_timeout(4000)
    for n in [2, 5, 25, 90, 45]:
        p.locator(f"[data-r='{n}']").click()
        assert p.evaluate("state.rangeKm") == n
    for sel, view in [
        (".brand", "#config"),
        ("#sat button:last-child", "#orbits"),
        ("#route", "#det-modal"),
        ("#btn-cards", "#cards-modal"),
        ("footer button[onclick='openDroneLog()']", "#dlog-modal"),
        ("footer button[onclick='openWorld()']", "#world-modal"),
        ("footer button[onclick='openReport()']", "#rep-modal"),
    ]:
        p.locator(sel).click()
        p.locator(view).wait_for(state="visible")
        p.keyboard.press("Escape")
        p.locator(view).wait_for(state="hidden")
    p.locator("#btn-ch-vhhh").click()
    assert p.locator("#demo-note").is_visible()
    p.keyboard.press("Escape")
    p.locator("#btn-rain").click()
    p.locator("#btn-hist").click()
    assert p.evaluate("state.histOn && state.rainOn")
    p.evaluate(
        "state.ac=[];state.selectedId=null;state.cards={};updateUI();openCards()"
    )
    assert "No matches" in p.locator("#card-grid").inner_text()
    p.keyboard.press("Escape")
    assert "AWAITING TRAFFIC" in p.locator("#flist").inner_text()
    p.close()
    b.close()
assert not errors, errors
print("Passed", flush=True)
