import sqlite3
import tempfile
import unittest
from pathlib import Path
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

