import unittest

import hosted_demo


class HostedDemoTest(unittest.TestCase):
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
        workspace = None
        self.assertEqual(len(action("board", "Operator")["calls"]), 6)
