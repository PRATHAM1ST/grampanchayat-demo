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
