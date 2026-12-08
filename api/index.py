"""Vercel entry point for the existing Gram Setu HTTP API."""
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
        super().do_POST()

