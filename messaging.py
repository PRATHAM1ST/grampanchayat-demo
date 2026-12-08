"""Twilio adapter. All outgoing work is persisted before contacting the provider."""
import base64
import hashlib
import hmac
import json
import os
import re
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

CHANNELS = ("SMS", "WhatsApp")

def credentials():
    return os.getenv("TWILIO_ACCOUNT_SID", ""), os.getenv("TWILIO_AUTH_TOKEN", "")

def sender(channel):
    value = os.getenv("GRAM_WHATSAPP_NUMBER" if channel == "WhatsApp" else "GRAM_SMS_NUMBER", "")
    value = value.strip().removeprefix("whatsapp:")
    return value if re.fullmatch(r"\+[1-9]\d{7,14}", value) else ""

def verify(url, fields, signature):
    account, token = credentials()
    if not account or not token or fields.get("AccountSid") != [account]:
        return False
    signed = url + "".join(key + value for key in sorted(fields) for value in sorted(set(fields[key])))
    expected = base64.b64encode(hmac.new(token.encode(), signed.encode(), hashlib.sha1).digest()).decode()
    return hmac.compare_digest(expected, signature)

def send(channel, phone, body, automatic, reference):
    account, token = credentials()
    source = sender(channel)
    if not all((account, token, source)):
        return "Demo only", ""
    if not re.fullmatch(r"AC[0-9a-fA-F]{32}", account):
        return "Failed", ""
    address = ("whatsapp:" if channel == "WhatsApp" else "")
    params = {"From": address + source, "To": address + "+91" + phone, "Body": body}
    if channel == "WhatsApp" and automatic:
        template = os.getenv("GRAM_WHATSAPP_TEMPLATE", "")
        if not re.fullmatch(r"HX[0-9a-fA-F]{32}", template):
            return "Template required", ""
        del params["Body"]
        params.update(ContentSid=template, ContentVariables=json.dumps({"1": reference}))
    auth = base64.b64encode(f"{account}:{token}".encode()).decode()
    request = Request(f"https://api.twilio.com/2010-04-01/Accounts/{account}/Messages.json",
                      urlencode(params).encode(), {"Authorization": "Basic " + auth})
    try:
        with urlopen(request, timeout=10) as response:
            result = json.load(response)
            return "Provider accepted", result.get("sid", "")
    except HTTPError as error:
        return ("Delivery unknown" if error.code >= 500 else "Failed"), ""
    except (OSError, ValueError):
        return "Delivery unknown", ""

