import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import server


class WorkflowTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        original = server.DB
        self.addCleanup(setattr, server, "DB", original)
        server.DB = str(Path(directory.name) / "test.sqlite3")
        server.init()
        self.db = sqlite3.connect(server.DB)
        self.addCleanup(self.db.close)
        self.call = self.run_action("request", phone="૯૮૭૬૫૪૩૨૧૦", language="ગુજરાતી", shared="Family member", safe="Ask for me first")

    def run_action(self, action, role="", **fields):
        with self.db:
            return server.dispatch(self.db, action, fields, role)

    def attempt(self, outcome, **extra):
        self.run_action("attempt", "Operator", id=self.call["id"], outcome=outcome, **extra)

    def ticket(self):
        return self.run_action("ticket", "Operator", id=self.call["id"], category="Streetlights",
                               summary="શાળાની લાઇટ બંધ છે", location="શાળા", confirmed=True)["id"]

    def update(self, ticket, kind, role="Official", **extra):
        history = self.run_action("detail", role, id=ticket)["history"]
        self.run_action("update", role, id=ticket, kind=kind, version=len(history), note="ટીમની નોંધ", **extra)

    def track(self, id):
        return self.run_action("track", id=id, code=self.call["code"])

    def test_optional_description_is_validated_and_available_to_staff(self):
        description = "શાળાની લાઇટ બંધ છે. Please call after 4 pm."
        submitted = self.run_action("request", phone="6999999999", language="ગુજરાતી",
                                    shared="Mine", safe="Ask for me first", description="  " + description + "  ")
        detail = self.run_action("detail", "Operator", id=submitted["id"])
        board = self.run_action("board", "Operator")
        self.assertEqual(detail["row"]["description"], description)
        self.assertEqual(next(row for row in board["calls"] if row["id"] == submitted["id"])["description"], description)
        self.assertEqual(detail["row"]["status"], "Queued")
        self.assertEqual(board["tickets"], [])
        self.assertNotIn("key", detail["row"])
        self.assertEqual(self.run_action("detail", "Operator", id=self.call["id"])["row"]["description"], "")

        maximum = self.run_action("request", phone="6888888888", language="English", shared="Mine",
                                  safe="Ask for me first", description="x" * 1000)
        self.assertEqual(len(self.run_action("detail", "Operator", id=maximum["id"])["row"]["description"]), 1000)
        count = len(server.records(self.db, "CB"))
        for invalid in ("x" * 1001, {"text": "Not a string"}, ["Not a string"], None):
            with self.subTest(invalid_type=type(invalid).__name__):
                with self.assertRaises(ValueError):
                    self.run_action("request", phone="6777777777", language="English", shared="Mine",
                                    safe="Ask for me first", description=invalid)
        self.assertEqual(len(server.records(self.db, "CB")), count)

    def test_help_defaults_and_optional_response_expectation(self):
        expected = {"desk": "", "hours": "", "number": "", "responseTime": ""}
        self.assertEqual({key: self.run_action("help")[key] for key in expected}, expected)
        config = dict(category="Streetlights", owner="Ravi", backup="Meera", escalation="Meera",
                      desk="Sample office", hours="Sample public hours", number="",
                      responseTime="Demonstration only: contact expectations are configured here.")
        self.run_action("settings", "Admin", **config)
        saved = self.run_action("help")
        self.assertEqual(saved["desk"], config["desk"])
        self.assertEqual(saved["hours"], config["hours"])
        self.assertEqual(saved["responseTime"], config["responseTime"])
        # An older settings client must not silently erase the newly configured field.
        without_response = {k: v for k, v in config.items() if k != "responseTime"}
        self.run_action("settings", "Admin", **without_response)
        self.assertEqual(self.run_action("help")["responseTime"], config["responseTime"])
        for invalid in ("x" * 301, {"text": "Not a string"}):
            with self.assertRaises(ValueError):
                self.run_action("settings", "Admin", **{**config, "responseTime": invalid})
        self.assertEqual(self.run_action("help")["responseTime"], config["responseTime"])
        self.run_action("settings", "Admin", **{**config, "responseTime": ""})
        self.assertEqual(self.run_action("help")["responseTime"], "")

        legacy = server.get(self.db, "settings")
        legacy.pop("responseTime")
        legacy.pop("hours")
        with self.db:
            server.save(self.db, "settings", legacy)
        self.assertEqual(self.run_action("help")["desk"], "Sample office")
        self.assertEqual(self.run_action("help")["responseTime"], "")
        self.assertEqual(self.run_action("help")["hours"], "")

    def test_mode_reports_configuration_without_exposing_credentials(self):
        account, token = "AC" + "1" * 32, "test-provider-token"
        with patch.object(server.messaging, "credentials", return_value=("", "")):
            self.assertEqual(self.run_action("mode"), {"demo": True, "messagingMode": "demo", "messagingChannels": []})
        with patch.object(server.messaging, "credentials", return_value=(account, token)), \
             patch.object(server.messaging, "sender", side_effect=lambda channel: "+916000000001" if channel == "SMS" else ""):
            # The queue marks new messages "Demo only" until named accounts exist,
            # even when provider credentials are present.
            self.assertEqual(self.run_action("mode"), {"demo": True, "messagingMode": "demo", "messagingChannels": []})
            callback = self.run_action("request", phone="6999999999", language="English", shared="Mine",
                                       safe="Yes", notify="SMS")
            sent = self.run_action("notify", "Operator", id=callback["id"], channel="SMS", body="Sample update")
            self.assertEqual(sent["status"], "Demo only")
            self.assertEqual(self.db.execute("SELECT count(*) FROM notifications WHERE status='Queued'").fetchone()[0], 0)
            with self.db:
                server.add_user(self.db, "Named admin", "Admin", "test-password-long-enough")
            mode = self.run_action("mode")
            self.assertEqual(mode, {"demo": False, "messagingMode": "configured", "messagingChannels": ["SMS"]})
            self.assertNotIn(account, str(mode))
            self.assertNotIn(token, str(mode))
        with patch.object(server.messaging, "credentials", return_value=("", "")):
            self.assertEqual(self.run_action("mode"), {"demo": False, "messagingMode": "unconfigured", "messagingChannels": []})

    def test_tracking_related_records_match_existing_authorized_links(self):
        self.attempt("Connected")
        first, second = self.ticket(), self.ticket()
        unrelated = self.run_action("request", phone="6999999999", language="English",
                                    shared="Mine", safe="Ask for me first")
        self.run_action("attempt", "Operator", id=unrelated["id"], outcome="Connected")
        other_ticket = self.run_action("ticket", "Operator", id=unrelated["id"], category="Water points",
                                       summary="A different resident's issue", location="Water point", confirmed=True)
        for status in ("Assigned", "In progress", "Work reported complete"):
            self.update(first, "Change status", status=status)
        self.run_action("feedback", id=first, code=self.call["code"], choice="Call me")
        ticket_view = self.track(first)
        self.assertCountEqual(ticket_view["tickets"], [first, second])
        self.assertEqual(len(ticket_view["followups"]), 1)
        for view in (ticket_view, self.track(self.call["id"])):
            linked_ids = view["tickets"] + view["followups"]
            self.assertCountEqual([item["id"] for item in view["relatedRecords"]], linked_ids)
            self.assertNotIn(unrelated["id"], linked_ids)
            self.assertNotIn(other_ticket["id"], linked_ids)
            for item in view["relatedRecords"]:
                self.assertEqual(set(item), {"id", "title", "status"})
        followup = next(item for item in ticket_view["relatedRecords"] if item["id"] in ticket_view["followups"])
        self.assertEqual(followup["title"], "Callback request")
        self.assertEqual(followup["status"], "Queued")
        issue = next(item for item in ticket_view["relatedRecords"] if item["id"] == first)
        self.assertEqual(issue["title"], "શાળાની લાઇટ બંધ છે")
        self.assertEqual(issue["status"], "Work reported complete")

    def test_messaging_intake_and_ticket_notifications(self):
        for channel in ("WhatsApp", "SMS"):
            request = self.run_action("demoMessage", "Operator", channel=channel, body="શાળાની લાઇટ બંધ છે")["id"]
            self.assertEqual(self.run_action("detail", "Operator", id=request)["row"]["source"], channel)
            self.run_action("attempt", "Operator", id=request, outcome="Connected")
            ticket = self.run_action("ticket", "Operator", id=request, summary="Streetlight",
                                     location="School", category="Streetlights", confirmed=True)["id"]
            self.run_action("assign", "Admin", id=ticket, owner="Ravi")
            detail = self.run_action("detail", "Official", id=ticket)
            self.assertEqual(detail["row"]["status"], "Assigned")
            self.assertEqual(len(detail["notifications"]), 2)
            self.run_action("update", "Official", id=ticket, kind="Add note",
                            note="Private note", version=len(detail["history"]))
            self.assertEqual(len(self.run_action("detail", "Official", id=ticket)["notifications"]), 2)
            custom = self.run_action("notify", "Official", id=ticket, channel=channel, body="Work is underway")
            self.assertEqual(custom["status"], "Demo only")

    def test_inbound_replay_and_opt_out(self):
        with self.db:
            request = server.inbound(self.db, "message-1", "SMS", "7891234567", "A new issue")
            self.assertIsNone(server.inbound(self.db, "message-1", "SMS", "7891234567", "A new issue"))
            server.inbound(self.db, "message-2", "SMS", "7891234567", "STOP")
        with self.assertRaisesRegex(ValueError, "opted out"):
            self.run_action("notify", "Operator", id=request, channel="SMS", body="Update")

    def test_lifecycle(self):
        self.attempt("No answer", retry="2026-12-10T10:00")
        self.assertEqual(self.track(self.call["id"])["tickets"], [])
        self.attempt("Connected")
        first, second = self.ticket(), self.ticket()
        self.assertNotEqual(first, second)
        self.attempt("Completed")
        self.assertCountEqual(self.track(self.call["id"])["tickets"], [first, second])
        self.update(first, "Add note", visibility="Internal note")
        self.assertNotIn("ટીમની નોંધ", str(self.track(first)))
        for status in ["Assigned", "In progress", "Work reported complete"]:
            self.update(first, "Change status", status=status)
        self.run_action("feedback", id=first, code=self.call["code"], choice="Still there", reason="હજુ લાઇટ બંધ છે")
        self.assertEqual(self.track(first)["status"], "Disputed")
        self.update(first, "Change status", "Supervisor", status="Reopened")
        for status in ["In progress", "Work reported complete"]:
            self.update(first, "Change status", status=status)
        self.run_action("feedback", id=first, code=self.call["code"], choice="Fixed")
        self.update(first, "Change status", "Supervisor", status="Closed")
        self.assertEqual(self.track(first)["status"], "Closed")

    def test_access_and_recovery(self):
        with self.assertRaises(ValueError):
            self.run_action("detail", "Official", id=self.call["id"])
        with self.assertRaises(ValueError):
            self.run_action("track", id=self.call["id"], code="unverified")
        recovered = self.run_action("recover", "Operator", id=self.call["id"], verified=True, reason="રૂબરૂ ચકાસણી")
        with self.assertRaises(ValueError):
            self.track(self.call["id"])
        self.assertEqual(self.run_action("track", **recovered)["id"], self.call["id"])

    def test_transfer_referral_and_history(self):
        self.attempt("Connected")
        ticket = self.ticket()
        self.update(ticket, "Change status", status="Under review")
        self.update(ticket, "Change status", status="Referred", department="જિલ્લા કચેરી", ref="EXT-1")
        self.assertEqual(self.track(ticket)["status"], "Referred")
        self.update(ticket, "Transfer", "Supervisor", owner="Meera")
        with self.assertRaises(ValueError):
            self.run_action("detail", "Official", id=ticket)
        versions = self.run_action("detail", "Supervisor", id=ticket)["history"]
        self.assertEqual([v["state"]["owner"] for v in versions][-2:], ["Ravi", "Meera"])


if __name__ == "__main__":
    unittest.main()

