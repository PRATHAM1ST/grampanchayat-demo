"""Vercel entry point for the existing Gram Setu HTTP API."""
import json
import sqlite3
import os
import sys
from urllib.parse import parse_qs, urlsplit
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

# Vercel's writable temporary directory is used for the SQLite demo database.
os.environ.setdefault("GRAM_DB", "/tmp/gram-setu.sqlite3")

import server

import hosted_demo

BROWSER_DEMO = not any(os.getenv(key) for key in ("TURSO_DATABASE_URL", "GRAM_ADMIN_NAME", "GRAM_ADMIN_PASSWORD"))
if not BROWSER_DEMO:
    server.init()

class handler(server.Handler):
    def do_POST(self):
        path = urlsplit(self.path)
        action = parse_qs(path.query).get("route", [""])[0]
        if path.path == "/webhooks/twilio" or action == "incoming-twilio":
            self.path = "/webhooks/twilio"
        elif action:
            self.path = "/api/" + action
        else:
            self.path = path.path
        if not BROWSER_DEMO:
            return super().do_POST()
        if self.path == "/api/mode":
            result = {**server.messaging_mode(True, isolated=True), "browserDemo": True}
            return self.reply(200, json.dumps(result).encode(), "application/json")
        if self.path != "/api/demo":
            return self.reply(404, b'{"error":"Unavailable in the browser demo."}', "application/json")
        try:
            length = int(self.headers.get("Content-Length", "0"))
            server.require(0 < length <= 4_300_000 and self.headers.get_content_type() == "application/json", "Invalid demo request.")
            envelope = json.loads(self.rfile.read(length))
            result = hosted_demo.run(envelope["action"], envelope)
            code = 200
        except (ValueError, TypeError, KeyError, AttributeError, sqlite3.Error) as err:
            result, code = {"error": str(err)}, 400
        return self.reply(code, json.dumps(result, ensure_ascii=False).encode(), "application/json")

