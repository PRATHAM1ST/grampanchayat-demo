"""Isolated, browser-persisted workspace for the hosted fictional demo."""
import json
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta

import server

# Only workspace data crosses requests. Schema and account tables stay server-owned.
TABLES = {
    "records": 2, "history": 7, "evidence": 2, "notifications": 9,
    "submissions": 3, "incoming": 2, "optouts": 2,
}
LIMIT = 3_000_000


def seed(db):
    reference_time = datetime.fromisoformat(server.now())
    ages = [timedelta(hours=5), timedelta(hours=2), timedelta(minutes=45),
            timedelta(days=3), timedelta(days=6), timedelta(days=8)]
    def timestamp(value):
        return value.isoformat(timespec="seconds")

    samples = [
        ("નિશાળ પાસેની બે સ્ટ્રીટલાઇટ ત્રણ દિવસથી બંધ છે.", "પ્રાથમિક શાળા", "Streetlights"),
        ("પાણીની ટાંકી પાસેનો નળ સતત ટપકે છે.", "ટાંકીવાસ", "Water points"),
        ("વરસાદ પછી ગટરમાં પાણી ભરાઈ રહ્યું છે.", "સુથાર ફળીયું", "Drains"),
        ("બજાર પાસે કચરો લેવા ગાડી આવી નથી.", "જૂનું બજાર", "Sanitation"),
        ("બસ સ્ટેન્ડ પાસેની લાઇટ ચાલુ થતી નથી.", "બસ સ્ટેન્ડ", "Streetlights"),
        ("આંગણવાડી પાસેના હાથપંપનું હેન્ડલ તૂટી ગયું છે.", "આંગણવાડી", "Water points"),
    ]
    for i, (story, place, category) in enumerate(samples, 1):
        created = reference_time - ages[i - 1]
        call = dict(id=f"CB-DEMO{i:02}", phone="6000000000", key=server.keyhash("NavapuraDemo"),
                    status="Queued", created=timestamp(created), language="ગુજરાતી", shared="Mine",
                    safe="Yes", window="", hamlet=place, retry="", operator="", duplicate=False,
                    demoStory=story, notify="WhatsApp")
        server.event(db, call, "Resident", "We received your request.", True, at=timestamp(created))
        if i < 4:
            continue
        call.update(status="Connected", operator="Suman")
        server.event(db, call, "Suman", "A help-desk operator spoke with the resident.", True,
                     at=timestamp(created + timedelta(minutes=10)))
        ticket_created = created + timedelta(minutes=20)
        ticket = dict(id=f"GP-DEMO{i:02}", callback=call["id"], category=category, summary=story,
                      location=place, owner="Ravi", created=timestamp(ticket_created),
                      due=str(reference_time.date() + timedelta(days=2)))
        stages = [
            ("Received", ticket_created, "Your problem has been recorded."),
            ("Assigned", created + timedelta(hours=2), "Ravi is responsible for the next update."),
            ("In progress", created + timedelta(days=1), "The assigned team has started work on this issue."),
        ]
        if i >= 5:
            stages.append(("Work reported complete", created + timedelta(days=4),
                           "Staff reported that the repair is complete. Please confirm whether it is fixed."))
        if i == 6:
            stages.extend([
                ("Resident confirmed", created + timedelta(days=5), "The resident confirmed that the issue is fixed."),
                ("Closed", created + timedelta(days=5, hours=2), "The case was closed after the resident confirmed the repair."),
            ])
        for state, changed_at, note in stages:
            ticket["status"] = state
            if state == "Work reported complete":
                ticket["completedOn"] = str(changed_at.date())
            if state == "Closed":
                ticket.update(due="", closedOn=str(changed_at.date()))
            server.event(db, ticket, "Resident" if state == "Resident confirmed" else "Ravi", note, True,
                         at=timestamp(changed_at))
        call["status"] = "Completed"
        server.event(db, call, "Suman", "Issue recorded as " + ticket["id"], True,
                     at=timestamp(created + timedelta(minutes=40)))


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
        elif action == "mode":
            result = server.messaging_mode(True, isolated=True)
        elif action == "help":
            settings = server.get(db, "settings")
            result = {**settings, **server.help_fields(settings), "sms": "", "whatsapp": ""}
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
