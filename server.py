"""SkyDeck local receiver bridge. Python 3.10+ with no runtime dependencies."""

import json
import math
import mimetypes
import os
import re
import threading
import time
import urllib.request
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
MAX_BYTES = 4 * 1024 * 1024
PUBLIC = {"/index.html", "/manifest.json", "/config.js"}
for folder in ("assets", "src"):
    PUBLIC.update(
        "/" + p.relative_to(ROOT).as_posix()
        for p in (ROOT / folder).iterdir()
        if p.is_file()
        and p.suffix in {".js", ".css", ".webp", ".ttf", ".svg", ".txt"}
        and not p.name.endswith(".local.js")
    )


def number(value, default=None):
    if (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    ):
        return value
    return default


def identifier(value, size=12):
    if not isinstance(value, str):
        return ""
    return re.sub(r"[^A-Z0-9~-]", "", value.upper())[:size]


def convert(payload, now):
    """Normalize fresh readsb positions into the small subset the UI accepts."""
    if not isinstance(payload, dict) or not isinstance(payload.get("aircraft"), list):
        raise ValueError("Invalid feed")
    timestamp = number(payload.get("now"))
    if timestamp is None or not -30 <= now - timestamp <= 60:
        raise ValueError("Missing or stale snapshot")
    planes = {}
    for row in payload["aircraft"]:
        if not isinstance(row, dict):
            continue
        key = identifier(row.get("hex"), 7)
        lat, lon = number(row.get("lat")), number(row.get("lon"))
        age = number(row.get("seen_pos"), number(row.get("seen")))
        if (
            not re.fullmatch(r"~?[A-F0-9]{6}", key)
            or lat is None
            or lon is None
            or abs(lat) > 90
            or abs(lon) > 180
            or age is None
            or age < 0
            or max(0, now - timestamp) + age > 60
        ):
            continue
        ground = row.get("alt_baro") == "ground"
        alt = number(row.get("alt_baro"), number(row.get("alt_geom")))
        if not ground and (alt is None or not -2000 <= alt <= 100000):
            continue
        cs = identifier(row.get("flight"), 9)
        spd = number(row.get("gs"))
        heading = number(row.get("track"), number(row.get("true_heading")))
        planes[key] = dict(
            id=key,
            hex=key,
            cs=cs or key,
            icao=cs[:3] if cs[:3].isalpha() else "",
            typ=identifier(row.get("t"), 6),
            reg=identifier(row.get("r"), 10),
            lat=lat,
            lon=lon,
            alt=0 if ground else round(alt * 0.3048),
            ground=ground,
            spd=round(spd * 1.852) if spd is not None and 0 <= spd <= 2000 else None,
            hdg=round(heading) % 360 if heading is not None else None,
            vs=number(row.get("baro_rate"), number(row.get("geom_rate"))),
            org=identifier(row.get("org"), 3),
            dst=identifier(row.get("dst"), 3),
            observed=timestamp - age,
        )
    return {"ac": list(planes.values()), "timestamp": timestamp}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Receiver:
    def __init__(self, source):
        self.source = source
        self.lock = threading.Lock()
        self.updated = 0
        self.data = None

    def snapshot(self):
        with self.lock:
            if self.data is not None and time.monotonic() - self.updated < 3:
                return self.data
            # The operator selects one fixed source at launch. Browser input is never used.
            if self.source.startswith(("https://", "http://")):
                opener = urllib.request.build_opener(NoRedirect)
                stream = opener.open(self.source, timeout=5)
            else:
                stream = Path(self.source).open("rb")
            with stream:
                raw = stream.read(MAX_BYTES + 1)
            if len(raw) > MAX_BYTES:
                raise ValueError("Payload too large")
            self.data = convert(json.loads(raw), time.time())
            self.updated = time.monotonic()
            return self.data


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # No browser addresses, query strings or receiver URLs in access logs.

    def reply(self, data, kind="application/json", status=200):
        body = (
            data
            if isinstance(data, bytes)
            else json.dumps(data, allow_nan=False).encode()
        )
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/healthz":
            return self.reply({"status": "ok", "receiver": bool(self.server.receiver)})
        if path == "/radar/api/live" and self.server.receiver:
            try:
                data = self.server.receiver.snapshot()
            except (
                ValueError,
                OSError,
                OverflowError,
                RecursionError,
                urllib.error.URLError,
            ):
                return self.reply(
                    {"error": "Receiver unavailable or snapshot stale"}, status=503
                )
            return self.reply(data)
        if path == "/":
            path = "/index.html"
        if path not in PUBLIC:
            return self.reply({"error": "Not found"}, status=HTTPStatus.NOT_FOUND)
        file = ROOT / path[1:]
        if not file.is_file() or not file.resolve().is_relative_to(ROOT):
            return self.reply({"error": "Not found"}, status=404)
        data = file.read_bytes()
        if path == "/config.js" and self.server.receiver:
            data += b"\nsettings.mode = 'receiver';\n"
        return self.reply(
            data, mimetypes.guess_type(path)[0] or "application/octet-stream"
        )


def create_server(host="127.0.0.1", port=8080, source=""):
    server = ThreadingHTTPServer((host, port), Handler)
    server.receiver = Receiver(source) if source else None
    return server


if __name__ == "__main__":
    with create_server(
        os.getenv("SKYDECK_HOST", "127.0.0.1"),
        int(os.getenv("PORT", "8080")),
        os.getenv("READSB_SOURCE", "").strip(),
    ) as server:
        print(
            f"SkyDeck · {'Receiver' if server.receiver else 'Demo'} · {server.server_address}",
            flush=True,
        )
        server.serve_forever()
