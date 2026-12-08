"""Isolated, browser-persisted workspace for the hosted fictional demo."""
import json
import sqlite3
from contextlib import closing
from datetime import date, timedelta

import server

# Only workspace data crosses requests. Schema and account tables stay server-owned.
TABLES = {
    "records": 2, "history": 7, "evidence": 2, "notifications": 9,
    "submissions": 3, "incoming": 2, "optouts": 2,
}
LIMIT = 3_000_000


def seed(db):
    samples = [
        ("નિશાળ પાસેની બે સ્ટ્રીટલાઇટ ત્રણ દિવસથી બંધ છે.", "પ્રાથમિક શાળા", "Streetlights"),
        ("પાણીની ટાંકી પાસેનો નળ સતત ટપકે છે.", "ટાંકીવાસ", "Water points"),
        ("વરસાદ પછી ગટરમાં પાણી ભરાઈ રહ્યું છે.", "સુથાર ફળીયું", "Drains"),
        ("બજાર પાસે કચરો લેવા ગાડી આવી નથી.", "જૂનું બજાર", "Sanitation"),
        ("બસ સ્ટેન્ડ પાસેની લાઇટ ચાલુ થતી નથી.", "બસ સ્ટેન્ડ", "Streetlights"),
        ("આંગણવાડી પાસેના હાથપંપનું હેન્ડલ તૂટી ગયું છે.", "આંગણવાડી", "Water points"),
    ]
    for i, (story, place, category) in enumerate(samples, 1):
        call = dict(id=f"CB-DEMO{i:02}", phone="6000000000", key=server.keyhash("NavapuraDemo"),
                    status="Queued", created=server.now(), language="ગુજરાતી", shared="Mine",
                    safe="Yes", window="", hamlet=place, retry="", operator="", duplicate=False,
                    demoStory=story, notify="WhatsApp")
        server.event(db, call, "Resident", "We received your request.", True)
        if i < 4:
            continue
        call.update(status="Connected", operator="Suman")
        server.event(db, call, "Suman", "Connected", True)
        ticket = dict(id=f"GP-DEMO{i:02}", callback=call["id"], category=category, summary=story,
                      location=place, owner="Ravi", created=server.now(),
                      due=str(date.today() + timedelta(days=2)))
        states = ["Received", "Assigned", "In progress"]
        if i >= 5:
            states.append("Work reported complete")
        if i == 6:
            states.extend(["Resident confirmed", "Closed"])
        for state in states:
            ticket["status"] = state
            if state == "Work reported complete":
                ticket["completedOn"] = str(date.today())
            server.event(db, ticket, "Resident" if state == "Resident confirmed" else "Ravi", state, True)
        call["status"] = "Completed"
        server.event(db, call, "Suman", "Issue recorded as " + ticket["id"], True)


def run(action, envelope):
    data = envelope.get("data", {})
    role = envelope.get("role", "")
    snapshot = envelope.get("workspace")
    with closing(sqlite3.connect(":memory:")) as db:
        server.initialize_tables(db)
        if snapshot is None:
            seed(db)
        else:
            server.require(isinstance(snapshot, dict) and snapshot.keys() == TABLES.keys(), "Invalid demo workspace.")
            db.execute("DELETE FROM records")
            for table, width in TABLES.items():
                placeholders = ",".join(["?"] * width)
                db.executemany(f"INSERT INTO {table} VALUES ({placeholders})", snapshot[table])
        if action == "login":
            server.require(data.get("role") in server.PEOPLE, "Select a demo role.")
            result = {}
        elif action == "logout":
            result = {}
        elif action == "help":
            result = {**server.get(db, "settings"), "sms": "", "whatsapp": ""}
        else:
            nonce = data.get("nonce") if action in {"request", "ticket"} else None
            prior = db.execute("SELECT payload FROM submissions WHERE nonce=? AND action=?", (nonce, action)).fetchone() if nonce else None
            if prior:
                result = json.loads(prior[0])
            else:
                result = server.dispatch(db, action, data, role)
                if nonce:
                    db.execute("INSERT INTO submissions VALUES(?,?,?)", (nonce, action, json.dumps(result)))
        reply = {"result": result}
        if snapshot is None or action not in {"residentHome", "board", "detail", "track", "help", "login", "logout"}:
            reply["workspace"] = {t: db.execute(f"SELECT * FROM {t} ORDER BY rowid").fetchall() for t in TABLES}
            server.require(len(json.dumps(reply, ensure_ascii=False).encode()) <= LIMIT, "Demo storage is full. Try a smaller attachment.")
        return reply
