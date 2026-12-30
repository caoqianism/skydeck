import json
import tempfile
import threading
import time
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen
from server import convert, create_server

ROW = {
    "hex": "abc123",
    "flight": "TEST123 ",
    "alt_baro": 10000,
    "gs": 200,
    "track": 150,
    "lat": -33.67,
    "lon": 151.10,
    "seen_pos": 1.0,
    "t": "B738",
    "baro_rate": -250,
}


class ServerTest(unittest.TestCase):
    def test_units_and_freshness(self):
        p = convert(
            {"aircraft": [ROW, dict(ROW, hex="aaa012", seen_pos=66)], "now": 100}, 100
        )
        self.assertEqual(len(p["ac"]), 1)
        a = p["ac"][0]
        self.assertEqual(
            (a["alt"], a["spd"], a["cs"], a["hdg"]), (3048, 370, "TEST123", 150)
        )
        with self.assertRaises(ValueError):
            convert({"aircraft": [ROW], "now": 10}, 100)
        with self.assertRaises(ValueError):
            convert({"aircraft": []}, 100)

    def test_missing_fields(self):
        result = convert(
            {
                "aircraft": [
                    {},
                    None,
                    dict(ROW, lon=181),
                    dict(ROW, alt_baro="ground", gs=None, track=None),
                ],
                "now": 100,
            },
            100,
        )
        self.assertEqual(len(result["ac"]), 1)
        self.assertIsNone(result["ac"][0]["hdg"])
        self.assertTrue(result["ac"][0]["ground"])

    def test_receiver(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / "aircraft.json"
            source.write_text(json.dumps({"now": time.time(), "aircraft": [ROW]}))
            with create_server(port=0, source=str(source)) as server:
                threading.Thread(target=server.serve_forever, daemon=True).start()
                origin = f"http://127.0.0.1:{server.server_port}"
                try:
                    config = urlopen(origin + "/config.js").read()
                    self.assertIn(b"receiver", config)
                    self.assertNotIn(str(source).encode(), config)
                    self.assertEqual(
                        json.load(urlopen(origin + "/radar/api/live"))["ac"][0]["id"],
                        "ABC123",
                    )
                    for url in [
                        "/server.py",
                        "/.env",
                        "/tests/test_server.py",
                        "/aircraft.json",
                        "/.git/config",
                    ]:
                        with self.assertRaises(HTTPError) as error:
                            urlopen(origin + url)
                        self.assertEqual(error.exception.code, 404)
                    source.write_text("{}")
                    server.receiver.updated = 0
                    with self.assertRaises(HTTPError) as error:
                        urlopen(origin + "/radar/api/live")
                    self.assertEqual(error.exception.code, 503)
                finally:
                    server.shutdown()
