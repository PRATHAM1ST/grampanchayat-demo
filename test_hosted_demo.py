import json
import unittest
from datetime import datetime
from unittest.mock import patch

import hosted_demo


class HostedDemoTest(unittest.TestCase):
    def test_seed_dates_and_lifecycle_are_coherent(self):
        reference = "2026-12-09T04:00:00+00:00"
        with patch.object(hosted_demo.server, "now", return_value=reference):
            reply = hosted_demo.run("board", {"role": "Operator", "data": {}})
        workspace = reply["workspace"]
        rows = {key: json.loads(value) for key, value in workspace["records"]}
        self.assertEqual({key for key in rows if key.startswith("CB-")}, {f"CB-DEMO{i:02}" for i in range(1, 7)})
        self.assertEqual({key for key in rows if key.startswith("GP-")}, {f"GP-DEMO{i:02}" for i in range(4, 7)})
        self.assertEqual(len({rows[f"CB-DEMO{i:02}"]["created"] for i in range(1, 7)}), 6)
        histories = {}
        for seq, record_id, at, actor, public, note, state in workspace["history"]:
            histories.setdefault(record_id, []).append((datetime.fromisoformat(at), json.loads(state), note))
        for record_id, events in histories.items():
            with self.subTest(record=record_id):
                times = [at for at, state, note in events]
                self.assertEqual(times, sorted(set(times)))
                self.assertEqual(times[0], datetime.fromisoformat(rows[record_id]["created"]))
                self.assertLessEqual(times[-1], datetime.fromisoformat(reference))
                self.assertEqual(events[-1][1]["status"], rows[record_id]["status"])
        closed = rows["GP-DEMO06"]
        self.assertEqual(closed["status"], "Closed")
        self.assertEqual(closed["due"], "")
        self.assertEqual(closed["closedOn"], histories[closed["id"]][-1][0].date().isoformat())
        completed = next(at for at, state, note in histories[closed["id"]] if state["status"] == "Work reported complete")
        self.assertEqual(closed["completedOn"], completed.date().isoformat())
        self.assertLess(completed, histories[closed["id"]][-1][0])
        self.assertEqual(rows["GP-DEMO04"]["status"], "In progress")
        self.assertEqual(rows["GP-DEMO05"]["status"], "Work reported complete")

    def test_new_fields_survive_hosted_workspace_round_trip(self):
        with patch.object(hosted_demo.server.messaging, "credentials", return_value=("AC" + "1" * 32, "test-token")), \
             patch.object(hosted_demo.server.messaging, "sender", return_value="+916000000001"):
            initial = hosted_demo.run("mode", {"data": {}})
        self.assertEqual(initial["result"], {"demo": True, "messagingMode": "demo", "messagingChannels": []})
        workspace = initial["workspace"]
        request = hosted_demo.run("request", {"workspace": workspace, "data": {
            "phone": "6999999999", "language": "English", "shared": "Mine", "safe": "Ask for me first",
            "description": "The public water tap is leaking.", "nonce": "description-request",
        }})
        detail = hosted_demo.run("detail", {"workspace": request["workspace"], "role": "Operator",
                                            "data": {"id": request["result"]["id"]}})["result"]
        self.assertEqual(detail["row"]["description"], "The public water tap is leaking.")
        self.assertEqual(detail["row"]["status"], "Queued")
        help_info = hosted_demo.run("help", {"workspace": workspace, "data": {}})["result"]
        self.assertEqual({key: help_info[key] for key in ("desk", "hours", "number", "responseTime", "sms", "whatsapp")},
                         {key: "" for key in ("desk", "hours", "number", "responseTime", "sms", "whatsapp")})
        updated = hosted_demo.run("settings", {"workspace": workspace, "role": "Admin", "data": {
            "category": "Drains", "owner": "Ravi", "backup": "Meera", "escalation": "Meera",
            "desk": "Configured sample office", "hours": "Sample hours", "number": "",
            "responseTime": "Sample response expectation",
        }})
        saved = hosted_demo.run("help", {"workspace": updated["workspace"], "data": {}})["result"]
        self.assertEqual(saved["desk"], "Configured sample office")
        self.assertEqual(saved["responseTime"], "Sample response expectation")

    def test_legacy_hosted_settings_keep_existing_values(self):
        workspace = hosted_demo.run("mode", {"data": {}})["workspace"]
        for index, (key, value) in enumerate(workspace["records"]):
            if key == "settings":
                settings = json.loads(value)
                settings["desk"] = "Existing configured office"
                for optional in ("responseTime", "hours", "number"):
                    settings.pop(optional, None)
                workspace["records"][index] = (key, json.dumps(settings))
        result = hosted_demo.run("help", {"workspace": workspace, "data": {}})["result"]
        self.assertEqual(result["desk"], "Existing configured office")
        self.assertEqual(result["responseTime"], "")
        self.assertEqual(result["hours"], "")
        self.assertEqual(result["number"], "")

    def test_browser_workspace_round_trip(self):
        workspace = None

        def action(name, role="", **data):
            nonlocal workspace
            reply = hosted_demo.run(name, {"role": role, "data": data, "workspace": workspace})
            workspace = reply.get("workspace", workspace)
            return reply["result"]

        self.assertEqual(len(action("board", "Operator")["calls"]), 6)
        call = action("demoMessage", "Operator", channel="WhatsApp", body="નળ તૂટી ગયો છે")["id"]
        action("attempt", "Operator", id=call, outcome="Connected")
        ticket = action("ticket", "Operator", id=call, category="Water points", confirmed=True,
                        summary="નળ તૂટી ગયો છે", location="જૂનું બજાર", nonce="ticket")
        action("assign", "Admin", id=ticket["id"], owner="Ravi")
        item = action("detail", "Official", id=ticket["id"])
        self.assertEqual(item["row"]["status"], "Assigned")
        self.assertEqual(item["notifications"][0]["status"], "Demo only")
        self.assertEqual(action("feedback", id="GP-DEMO05", code="NavapuraDemo", choice="Fixed")["status"], "Resident confirmed")
        sms = action("requestOtp", phone="૬૦૦૦૦૦૦૦૦૦")
        with self.assertRaisesRegex(ValueError, "Incorrect or expired"):
            action("verifyOtp", phone=sms["phone"], otp="invalid")
        token = action("verifyOtp", phone=sms["phone"], otp=sms["demoOtp"])["token"]
        with self.assertRaisesRegex(ValueError, "Incorrect or expired"):
            action("verifyOtp", phone=sms["phone"], otp=sms["demoOtp"])
        dashboard = action("residentHome", residentToken=token)
        self.assertEqual(len(dashboard["calls"]), 7)
        self.assertEqual(len(dashboard["tickets"]), 4)
        self.assertEqual(action("track", residentToken=token, id=ticket["id"])["status"], "Assigned")
        other = action("request", phone="6999999999", language="ગુજરાતી", shared="Mine", safe="Yes")
        with self.assertRaisesRegex(ValueError, "another mobile"):
            action("cancel", residentToken=token, id=other["id"])
        self.assertNotIn(other["id"], [c["id"] for c in action("residentHome", residentToken=token)["calls"]])
        action("residentLogout", residentToken=token)
        with self.assertRaisesRegex(ValueError, "verify your mobile"):
            action("residentHome", residentToken=token)
        workspace = None
        self.assertEqual(len(action("board", "Operator")["calls"]), 6)
