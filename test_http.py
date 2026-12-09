import importlib
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import server


class HttpRoutingTest(unittest.TestCase):
    def test_new_frontend_scripts_are_served_with_javascript_content_type(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for filename in ("ui-copy.js", "ui-state.js"):
                (root / filename).write_text("// " + filename + "\n", encoding="utf-8")
            with patch.object(server, "ROOT", root):
                for filename in ("ui-copy.js", "ui-state.js"):
                    with self.subTest(filename=filename):
                        request = object.__new__(server.Handler)
                        request.path = "/" + filename + "?v=test"
                        request.reply = Mock()
                        request.do_GET()
                        request.reply.assert_called_once_with(
                            200, (root / filename).read_bytes(), "text/javascript; charset=utf-8")

    def test_static_allowlist_still_excludes_backend_and_database_files(self):
        for path in ("/server.py", "/panchayat.sqlite3", "/../server.py"):
            with self.subTest(path=path):
                request = object.__new__(server.Handler)
                request.path = path
                request.reply = Mock()
                request.do_GET()
                request.reply.assert_called_once_with(404, b"Page unavailable", "text/plain")

    def test_hosted_mode_includes_safe_messaging_fields_on_both_routes(self):
        # Import in browser-demo mode without bootstrapping a production database.
        with patch.dict(os.environ, {"TURSO_DATABASE_URL": "", "GRAM_ADMIN_NAME": "", "GRAM_ADMIN_PASSWORD": ""}):
            api = importlib.import_module("api.index")
        with patch.object(api, "BROWSER_DEMO", True), \
             patch.object(server.messaging, "credentials", return_value=("AC" + "1" * 32, "test-token")), \
             patch.object(server.messaging, "sender", return_value="+916000000001"):
            for path in ("/api/mode", "/api?route=mode"):
                with self.subTest(path=path):
                    request = object.__new__(api.handler)
                    request.path = path
                    request.reply = Mock()
                    request.do_POST()
                    status, body, content_type = request.reply.call_args.args
                    self.assertEqual(status, 200)
                    self.assertEqual(content_type, "application/json")
                    self.assertEqual(json.loads(body), {
                        "demo": True, "browserDemo": True, "messagingMode": "demo", "messagingChannels": [],
                    })


if __name__ == "__main__":
    unittest.main()
