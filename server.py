"""Local Gram Setu prototype. Run with python server.py."""
import os
import base64
import getpass
import sys
import json
import re
import secrets
import sqlite3
import time
import hashlib
import threading
import messaging
from contextlib import closing
from datetime import datetime, timedelta, timezone
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
DB = os.getenv("GRAM_DB", str(ROOT / "panchayat.sqlite3"))
PORT = int(os.getenv("GRAM_PORT", "8765"))
HOST = f"127.0.0.1:{PORT}"
PEOPLE = {"Operator": "Suman", "Official": "Ravi", "Supervisor": "Meera", "Admin": "Anita"}
CATEGORIES = ["Streetlights", "Drains", "Sanitation", "Water points"]
def connect_db():
    url = os.getenv("TURSO_DATABASE_URL")
    if url:
        import libsql
        return libsql.connect(database=url, auth_token=os.environ["TURSO_AUTH_TOKEN"])
    return sqlite3.connect(DB)

CLOSED_CALL = {"Completed", "Wrong number", "Emergency redirected", "Cancelled", "Information only", "No actionable issue", "Unreachable"}
TRANSITIONS = {
    "Received": ["Under review", "Assigned"], "Under review": ["Assigned", "Referred", "Linked duplicate", "Out of scope"],
    "Assigned": ["In progress", "Waiting", "Referred"], "In progress": ["Work reported complete", "Waiting", "Referred"],
    "Waiting": ["In progress", "Referred"], "Referred": ["Under review", "In progress"],
    "Work reported complete": [], "Disputed": ["Reopened"], "Reopened": ["In progress"],
    "Resident confirmed": ["Closed"], "Closed": ["Reopened"], "Linked duplicate": ["Reopened"], "Out of scope": ["Reopened"]
}

def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")

def require(value, message):
    if not value:
        raise ValueError(message)

def keyhash(value):
    return hashlib.sha256(value.encode()).hexdigest()

def initialize_tables(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY, role TEXT, actor TEXT, expires REAL);
    CREATE TABLE IF NOT EXISTS incoming(sid TEXT PRIMARY KEY, ref TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS optouts(phone TEXT, channel TEXT, PRIMARY KEY(phone,channel));
    CREATE TABLE IF NOT EXISTS notifications(seq INTEGER PRIMARY KEY, ref TEXT, phone TEXT, channel TEXT,
        body TEXT, automatic INTEGER, at TEXT, status TEXT, provider TEXT DEFAULT '');
    CREATE TABLE IF NOT EXISTS submissions(nonce TEXT PRIMARY KEY, action TEXT, payload TEXT);
    CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY, role TEXT NOT NULL, salt TEXT NOT NULL, digest TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS evidence(seq INTEGER PRIMARY KEY, image TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS history(seq INTEGER PRIMARY KEY,id TEXT,at TEXT,actor TEXT,public INTEGER,note TEXT,state TEXT);
    CREATE TRIGGER IF NOT EXISTS immutable_update BEFORE UPDATE ON history BEGIN SELECT RAISE(ABORT,'Read only'); END;
    CREATE TRIGGER IF NOT EXISTS immutable_delete BEFORE DELETE ON history BEGIN SELECT RAISE(ABORT,'Read only'); END;
    """)
    db.execute("BEGIN IMMEDIATE")
    if not get(db, "settings"):
        save(db, "settings", {"owners": {c: ["Ravi","Meera","Meera"] for c in CATEGORIES},
                              "desk": "", "hours": "", "number": "", "responseTime": ""})


def init():
    with closing(connect_db()) as db, db:
        initialize_tables(db)
        admin = os.getenv("GRAM_ADMIN_NAME")
        password = os.getenv("GRAM_ADMIN_PASSWORD")
        if admin and password and not db.execute("SELECT 1 FROM users LIMIT 1").fetchone():
            add_user(db,admin,"Admin",password)
            db.execute("DELETE FROM sessions")
            settings=get(db,"settings")
            settings["owners"]={category:[admin]*3 for category in settings["owners"]}
            save(db,"settings",settings)

def save(db, id, row):
    db.execute("INSERT INTO records VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",(id,json.dumps(row)))

def get(db, id):
    r = db.execute("SELECT data FROM records WHERE id=?",(id,)).fetchone()
    return json.loads(r[0]) if r else None

def event(db, row, actor, note, public=False, *, at=None):
    snapshot = {k:row.get(k) for k in ("status","owner","category","due","linked","summary","location","retry","ref","department") if k in row}
    db.execute("INSERT INTO history(id,at,actor,public,note,state) VALUES(?,?,?,?,?,?)",(row["id"],at or now(),actor,public,note,json.dumps(snapshot)))
    save(db,row["id"],row)

def history(db, id, public=False):
    sql = "SELECT at,actor,public,note,state,(SELECT image FROM evidence WHERE evidence.seq=history.seq) FROM history WHERE id=?"
    if public:
        sql += " AND public=1"
    return [dict(at=a,actor=b if not public else "",public=c,note=d,image=image,state=json.loads(e)["status"] if public else json.loads(e)) for a,b,c,d,e,image in db.execute(sql+" ORDER BY seq",(id,)).fetchall()]

def records(db, prefix):
    return [json.loads(r[0]) for r in db.execute("SELECT data FROM records WHERE id LIKE ? ORDER BY rowid DESC",(prefix+"-%",)).fetchall()]

def new_id(prefix):
    return prefix+"-"+secrets.token_hex(4).upper()

def add_user(db,name,role,password):
    require(role in PEOPLE and 1<=len(name)<=60 and len(password)>=12,"Choose a staff name, role and a password of at least 12 characters.")
    require(not db.execute("SELECT 1 FROM users WHERE name=?",(name,)).fetchone(),"This name is already in use.")
    salt=secrets.token_hex(16)
    digest=hashlib.pbkdf2_hmac("sha256",password.encode(),bytes.fromhex(salt),300000).hex()
    db.execute("INSERT INTO users VALUES(?,?,?,?)",(name,role,salt,digest))

def queue_message(db, row, call, channel, body, automatic=False):
    require(channel in messaging.CHANNELS, "Choose SMS or WhatsApp.")
    phone = call["phone"]
    require(not db.execute("SELECT 1 FROM optouts WHERE phone=? AND channel=?", (phone,channel)).fetchone(),
            "This resident opted out of this channel.")
    require(call.get("demoStory") or re.fullmatch(r"[6-9]\d{9}", phone), "No valid contact number.")
    demo = not db.execute("SELECT 1 FROM users LIMIT 1").fetchone()
    status = "Demo only" if demo or call.get("demoStory") else "Queued"
    db.execute("INSERT INTO notifications(ref,phone,channel,body,automatic,at,status) VALUES(?,?,?,?,?,?,?)",
               (row["id"],phone,channel,body,int(automatic),now(),status))
    return status

def automatic_update(db, row, call):
    channel = call.get("notify")
    if channel not in messaging.CHANNELS:
        return
    if db.execute("SELECT 1 FROM optouts WHERE phone=? AND channel=?", (call["phone"],channel)).fetchone():
        return
    body = "ગ્રામ સેતુ: તમારી ટિકિટમાં નવી માહિતી ઉમેરાઈ છે. સંદર્ભ " + row["id"]
    queue_message(db,row,call,channel,body,True)

def inbound(db, sid, channel, phone, body, access_code=None):
    if db.execute("SELECT 1 FROM incoming WHERE sid=?", (sid,)).fetchone():
        return
    require(channel in messaging.CHANNELS and re.fullmatch(r"[6-9]\d{9}",phone), "Invalid sender.")
    require(0<len(body)<=3000, "Enter a message.")
    keyword = body.strip().upper()
    if keyword in {"STOP","UNSUBSCRIBE","CANCEL","END","QUIT","STOPALL","START","UNSTOP"}:
        if keyword in {"START","UNSTOP"}:
            db.execute("DELETE FROM optouts WHERE phone=? AND channel=?", (phone,channel))
        else:
            db.execute("INSERT OR IGNORE INTO optouts VALUES(?,?)", (phone,channel))
        db.execute("INSERT INTO incoming VALUES(?,?)",(sid,""))
        return
    row = dict(id=new_id("CB"),phone=phone,key=keyhash(access_code or secrets.token_urlsafe()),status="Queued",
               created=now(),language="ગુજરાતી",shared="Other",safe="Ask for me first",window="",hamlet="",
               retry="",operator="",duplicate=False,source=channel,incomingMessage=body)
    if sid.startswith("demo-"):
        row["demoStory"] = body
        row["notify"] = channel
    event(db,row,"Resident","We received your request.",True)
    db.execute("INSERT INTO incoming VALUES(?,?)",(sid,row["id"]))
    return row["id"]

def deliver_next():
    with closing(connect_db()) as db:
        with db:
            db.execute("BEGIN IMMEDIATE")
            job = db.execute("SELECT seq,channel,phone,body,automatic,ref FROM notifications WHERE status='Queued' ORDER BY seq LIMIT 1").fetchone()
            if job:
                opted_out=db.execute("SELECT 1 FROM optouts WHERE phone=? AND channel=?", (job[2],job[1])).fetchone()
                db.execute("UPDATE notifications SET status=? WHERE seq=?", ("Opted out" if opted_out else "Sending",job[0]))
        if job and not opted_out:
            state, provider = messaging.send(*job[1:])
            with db:
                db.execute("UPDATE notifications SET status=?,provider=? WHERE seq=?", (state,provider,job[0]))
    return bool(job)

def notification_worker():
    while True:
        deliver_next()
        time.sleep(1)

def normalize_phone(value):
    digits = str(value).translate(str.maketrans("૦૧૨૩૪૫૬૭૮૯०१२३४५६७८९", "01234567890123456789"))
    phone = re.sub(r"[\s()-]", "", digits).removeprefix("+91")
    require(re.fullmatch(r"[6-9]\d{9}", phone), "Enter a valid 10-digit mobile number.")
    return phone


def sample_phone(value):
    # Older browser workspaces used labels instead of dialable sample numbers.
    return "6000000000" if re.fullmatch(r"DEMO-0[1-6]", value) else value


def help_fields(settings):
    """Old saved settings may predate one or more optional contact fields."""
    return {key: settings.get(key, "") for key in ("desk", "hours", "number", "responseTime")}


def messaging_mode(demo, *, isolated=False):
    """Describe configuration only; never return provider credentials or promise delivery."""
    account, token = messaging.credentials()
    ready = bool(re.fullmatch(r"AC[0-9a-fA-F]{32}", account) and token)
    channels = [channel for channel in messaging.CHANNELS if ready and messaging.sender(channel)] if not (demo or isolated) else []
    return {"demo": demo, "messagingMode": "demo" if demo else "configured" if channels else "unconfigured",
            "messagingChannels": channels}


def resident_session(db, token):
    session = get(db, "resident-session-" + keyhash(token))
    require(session and session["expires"] > time.time(), "Please verify your mobile number again.")
    return session["phone"]


def dispatch(db, action, p, role, actor=None):
    actor = actor or PEOPLE.get(role,"Resident")
    def field(k, required=True):
        v = str(p.get(k,"")).strip()
        require(len(v)<=3000 and (v or not required), "Please complete the "+k+" field.")
        return v
    def only(*roles):
        require(role in roles,"This action needs an authorised staff role.")
    def limited_text(k, limit, label):
        value = p.get(k, "")
        require(isinstance(value, str), "Enter the " + label + " as text.")
        value = value.strip()
        require(len(value) <= limit, "Use " + str(limit) + " characters or fewer for the " + label + ".")
        return value
    def validate_date(value):
        if value:
            try:
                datetime.fromisoformat(value)
            except ValueError:
                raise ValueError('Enter a valid date or time.') from None
        return value
    settings = get(db,"settings")
    users=[u[0] for u in db.execute("SELECT name FROM users ORDER BY name").fetchall()]
    owners=users or list(PEOPLE.values())
    if action=="mode":
        return messaging_mode(not users)
    resident_token = p.get("residentToken", "")
    if action in ("requestOtp", "verifyOtp", "residentHome", "residentLogout"):
        require(not users, "SMS simulation is available in demo mode.")
        if action in ("requestOtp", "verifyOtp"):
            phone = normalize_phone(field("phone"))
            challenge = "resident-otp-" + phone
            if action == "requestOtp":
                otp = f"{secrets.randbelow(1000000):06d}"
                save(db, challenge, {"digest": keyhash(otp), "expires": time.time() + 300})
                return {"phone": phone, "demoOtp": otp}
            pending = get(db, challenge)
            otp = field("otp").translate(str.maketrans("૦૧૨૩૪૫૬૭૮૯०१२३४५६७८९", "01234567890123456789"))
            require(pending and pending["expires"] > time.time() and
                    secrets.compare_digest(pending["digest"], keyhash(otp)), "Incorrect or expired OTP.")
            db.execute("DELETE FROM records WHERE id=?", (challenge,))
            token = secrets.token_urlsafe(32)
            save(db, "resident-session-" + keyhash(token), {"phone": phone, "expires": time.time() + 3600})
            return {"token": token}
        if action == "residentLogout":
            db.execute("DELETE FROM records WHERE id=?", ("resident-session-" + keyhash(resident_token),))
            return {}
        phone = resident_session(db, resident_token)
        calls = [c for c in records(db, "CB") if sample_phone(c["phone"]) == phone]
        ids = {c["id"] for c in calls}
        tickets = [r for r in records(db, "GP") if r["callback"] in ids]
        def summary(row):
            return {k: row[k] for k in ("id", "callback", "status", "created", "summary", "hamlet", "due") if k in row}
        return {"phone": phone, "calls": list(map(summary, calls)), "tickets": list(map(summary, tickets))}
    if action=="adduser":
        only("Admin")
        require(users,"Enable named accounts from the local setup first.")
        add_user(db,field("name"),field("role"),field("password"))
        event(db,{"id":"account-"+p["name"],"status":"Created"},actor,"Created "+p["role"]+" account")
        return {}
    if action=="category":
        only("Admin")
        c=field("category")
        require(c not in settings["owners"] and len(c)<=80,"Choose a new category name.")
        settings["owners"][c]=[actor]*3
        save(db,"settings",settings)
        return {}
    if action=="help":
        return {**help_fields(settings), "sms":messaging.sender("SMS"), "whatsapp":messaging.sender("WhatsApp")}
    if action=="request":
        phone = normalize_phone(field("phone"))
        description = limited_text("description", 1000, "optional description")
        secret = secrets.token_urlsafe(12)
        row = dict(id=new_id("CB"), phone=phone, key=keyhash(secret), status="Queued", created=now(), language=field("language"), shared=field("shared"), safe=field("safe"), window=field("window",False), hamlet=field("hamlet",False), description=description, retry="",operator="", duplicate=any(r["phone"]==phone for r in records(db,"CB")))
        preferred=field("notify",False)
        if preferred in messaging.CHANNELS and row["safe"]=="Yes":
            row["notify"]=preferred
        event(db,row,actor,"We received your request.",True)
        return dict(id=row["id"],code=secret,phone=phone[:2]+"••••••"+phone[-2:],language=row["language"])
    if action=="board":
        only(*PEOPLE)
        calls = records(db,"CB") if role!="Official" else []
        tickets = records(db,"GP")
        if role=="Official":
            tickets=[t for t in tickets if t["owner"]==actor]
        return dict(role=role,actor=actor,calls=[{k:v for k,v in c.items() if k!="key"} for c in calls],tickets=tickets,settings=settings,states=TRANSITIONS,people=owners,demo=not users)
    if action=="demoMessage":
        only("Operator","Supervisor","Admin")
        require(not users, "Sample messages are available in demo mode.")
        return {"id":inbound(db,"demo-"+secrets.token_hex(8),field("channel"),"6000000000",field("body"))}
    if action=="settings":
        only("Supervisor","Admin")
        category=field("category")
        require(category in settings['owners'],"Select a category.")
        settings["owners"][category]=[field(x) for x in ("owner","backup","escalation")]
        require(all(v in owners for v in settings["owners"][category]),"Select a staff member.")
        settings.update({k:field(k,False) for k in ("desk","hours","number")})
        if "responseTime" in p:
            settings["responseTime"] = limited_text("responseTime", 300, "response expectation")
        save(db,"settings",settings)
        db.execute("INSERT INTO history(id,at,actor,public,note,state) VALUES(?,?,?,?,?,?)",("settings",now(),actor,0,"Ownership and desk configuration",json.dumps(settings)))
        return {}
    row = get(db,field("id").upper())
    require(row and "id" in row,"Check your reference and access code.")
    is_call = row["id"].startswith("CB-")
    call = row if is_call else get(db,row["callback"])
    assisted=action in ("recover","assistedFeedback")
    if assisted:
        only("Operator","Supervisor","Admin")
        require(p.get("verified") and field("reason"),"Verify identity through the desk and record how it was checked.")
        event(db,call,actor,"Assisted identity verification: "+p["reason"])
        if action=="recover":
            code=secrets.token_urlsafe(12)
            call["key"]=keyhash(code)
            event(db,call,actor,"Replaced private access code")
            return {"id":call["id"],"code":code}
        action="feedback"
    if action in ("track","feedback","cancel"):
        if resident_token:
            require(not users and resident_session(db, resident_token) == sample_phone(call["phone"]), "This request belongs to another mobile number.")
        else:
            require(assisted or secrets.compare_digest(call["key"],keyhash(field("code"))),"Check your reference and access code.")
        if action=="cancel":
            require(is_call and row["status"] in ("Queued","Scheduled"),"This callback has already started.")
            row["status"]="Cancelled"
            event(db,row,actor,"You cancelled the callback.",True)
        if action=="feedback":
            require(not is_call and row["status"]=="Work reported complete","Feedback is available after staff report completion.")
            choice=field("choice")
            require(choice in ("Fixed","Partly fixed","Still there","Call me"),"Choose a response.")
            if choice=="Call me":
                follow={**call,"id":new_id("CB"),"created":now(),"status":"Queued","retry":"","operator":"","related":row["id"]}
                event(db,follow,actor,"You requested another call.",True)
                event(db,row,actor,"Callback requested: "+follow["id"],True)
            else:
                row["status"]="Resident confirmed" if choice=="Fixed" else "Disputed"
            event(db,row,actor,choice+" "+field("reason",False),True)
        followups = [c for c in records(db, "CB") if c.get("related") == row["id"]]
        tickets = [t for t in records(db, "GP") if t["callback"] == call["id"]]
        related = [{"id": item["id"], "title": item.get("summary", "Callback request"), "status": item["status"]}
                   for item in tickets + followups]
        return dict(followups=[c["id"] for c in followups], id=row["id"], status=row["status"],
                    title=row.get("summary", "Callback request"), location=row.get("location", ""),
                    due=row.get("due", ""), history=history(db, row["id"], True),
                    tickets=[t["id"] for t in tickets], relatedRecords=related)
    only(*PEOPLE)
    require(role!="Official" or (not is_call and row["owner"]==actor),"This item belongs to another staff member.")
    if action=="notify":
        channel=field("channel")
        require(channel in {call.get("notify"), call.get("source")} or call.get("demoStory"),
                "This resident has not enabled this channel.")
        return {"status":queue_message(db,row,call,channel,field("body"))}
    if action=="assign":
        only("Admin","Supervisor")
        require(not is_call and field("owner") in owners,"Choose an owner.")
        row["owner"]=p["owner"]
        if row["status"] in ("Received","Under review"):
            row["status"]="Assigned"
        event(db,row,actor,"Ticket assigned",True)
        automatic_update(db,row,call)
        return {}
    if action=="detail":
        return dict(row={k:v for k,v in row.items() if k!="key"},history=history(db,row["id"]),
                    channels=list(messaging.CHANNELS) if call.get("demoStory") else list({c for c in (call.get("source"),call.get("notify")) if c in messaging.CHANNELS}),
                    notifications=[dict(zip(("channel","body","at","status"), n)) for n in db.execute(
                        "SELECT channel,body,at,status FROM notifications WHERE ref=? ORDER BY seq DESC LIMIT 20",(row["id"],)).fetchall()],
                    related=[t["id"] for t in records(db,"GP") if is_call and get(db,t["callback"])["phone"]==call["phone"]])
    if action=="attempt":
        only("Operator","Supervisor","Admin")
        require(is_call and row["status"] not in CLOSED_CALL,"This callback has finished.")
        result=field("outcome")
        allowed={"Call started","No answer","Call later","Connected","Wrong number","Emergency redirected","Cancelled","Information only","No actionable issue","Needs supervisor","Abuse / harassment","Unreachable","Completed"}
        require(result in allowed,"Choose a call outcome.")
        if result=="Completed":
            require(row["status"]=="Connected" and any(t["callback"]==row["id"] for t in records(db,"GP")),"Record the confirmed issue first.")
        retry=result in ("No answer","Call later")
        row.update(status="Scheduled" if retry else result,retry=validate_date(field("retry")) if retry else "",operator=actor)
        event(db,row,actor,result+" "+field("note",False))
        event(db,row,actor,"Another call is scheduled for "+row["retry"] if retry else result,True)
    elif action=="ticket":
        only("Operator","Supervisor","Admin")
        require(is_call and row["status"]=="Connected","Record a connected call first.")
        require(p.get("confirmed") and field("category") in settings['owners'],"Read the summary back and confirm the category.")
        t=dict(id=new_id("GP"),callback=row["id"],category=field("category"),summary=field("summary"),location=field("location"),owner=settings["owners"][p["category"]][0],status="Received",created=now(),due=(datetime.now()+timedelta(days=2)).date().isoformat())
        event(db,t,actor,"Your problem has been recorded.",True)
        automatic_update(db,t,call)
        event(db,row,actor,"Issue recorded as "+t["id"],True)
        return {"id":t["id"]}
    elif action=="update":
        require(not is_call,"Select a ticket.")
        kind=field("kind")
        note=field("note")
        public=p.get("visibility")=="Resident can see this"
        require(p.get("version")==db.execute("SELECT count(*) FROM history WHERE id=?",(row["id"],)).fetchone()[0],"This ticket changed. Open it again to review the latest update.")
        if kind=="Change status":
            only("Official","Supervisor","Admin")
            target=field("status")
            require(target in TRANSITIONS[row["status"]],"This status change is unavailable.")
            if target in ("Reopened","Closed","Linked duplicate","Out of scope"):
                only("Supervisor","Admin")
            if target=="Linked duplicate":
                other=get(db,field("linked").upper())
                require(other and "callback" in other and other["id"]!=row["id"],"Enter another valid ticket reference.")
                row["linked"]=other["id"]
            if target=="Referred":
                row.update(department=field("department"),ref=field("ref",False))
                note+=" · "+row["department"]+" "+row["ref"]
            if target=='Work reported complete':
                row['completedOn']=field('completedOn') if 'completedOn' in p else now()[:10]
                validate_date(row['completedOn'])
                note+=' · Work date '+row['completedOn']+' · Follow-up: '+field('followup',False)
            row["status"]=target
            public=True
        elif kind=="Transfer":
            only("Official","Supervisor","Admin")
            require(field("owner") in owners,"Choose an owner.")
            row["owner"]=p["owner"]
            public=True
        elif kind=="Amend summary":
            only("Supervisor","Admin")
            require(p.get("confirmed"),"Read the corrected summary back to the resident.")
            row.update(summary=field("summary"),location=field("location"))
            public=True
        elif kind=="Exceptional closure":
            only("Supervisor","Admin")
            require(p.get("confirmed") and row["status"] not in ("Closed","Resident confirmed"),"Review the reason and confirm exceptional closure.")
            row["status"]="Closed"
            note="Exceptional closure: "+note
            public=True
        elif kind=="Correct category":
            only("Supervisor","Admin")
            require(field("category") in settings['owners'],"Choose a category.")
            row["category"]=p["category"]
        else:
            require(kind=="Add note","Choose an update type.")
        if field("due",False):
            require(public,"Choose a resident-visible update to change the date.")
            row["due"]=validate_date(p["due"])
        event(db,row,actor,note,public)
        if public:
            automatic_update(db,row,call)
        if kind=='Change status' and public:
            for linked in records(db,'GP'):
                if linked.get('linked')==row['id'] and linked['status']=='Linked duplicate':
                    if row['status']=='Work reported complete':
                        linked['status']='Work reported complete'
                    linked['due']=row['due']
                    event(db,linked,actor,'Linked issue update: '+row['status'],True)
                    automatic_update(db,linked,get(db,linked['callback']))
        if p.get("image"):
            data=p["image"]
            require(isinstance(data,str) and len(data)<800000,"Choose a smaller photo.")
            raw=base64.b64decode(data,validate=True)
            require(raw.startswith(b'\xff\xd8\xff') and raw.endswith(b'\xff\xd9'),"Choose a JPEG photo.")
            db.execute("INSERT INTO evidence VALUES((SELECT MAX(seq) FROM history WHERE id=?),?)",(row['id'],data))
    else:
        raise ValueError("Unknown action.")
    return {}

class Handler(BaseHTTPRequestHandler):
    def reply(self,code,body,ctype,cookie=None):
        self.send_response(code)
        self.send_header("Content-Type",ctype)
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        if cookie:
            self.send_header("Set-Cookie",cookie)
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        name=urlsplit(self.path).path
        files={"/workspace.js":("workspace.js","text/javascript; charset=utf-8"),"/gu.js":("gu.js","text/javascript; charset=utf-8"),"/":("index.html","text/html; charset=utf-8"),"/app.js":("app.js","text/javascript; charset=utf-8"),"/style.css":("style.css","text/css; charset=utf-8")}
        files.update({"/ui-copy.js": ("ui-copy.js", "text/javascript; charset=utf-8"),
                      "/ui-state.js": ("ui-state.js", "text/javascript; charset=utf-8")})
        asset = re.fullmatch(r"/assets/(?:ux4g/(?:assets/(?:fonts|images)/)?)?([A-Za-z0-9.-]+)\.(woff2|ttf|otf|svg|webp|mp3|css)",name)
        if asset:
            content_types={"ttf":"font/ttf","otf":"font/otf","svg":"image/svg+xml","woff2":"font/woff2","webp":"image/webp","mp3":"audio/mpeg","css":"text/css"}
            path=ROOT/name.lstrip("/")
            if path.is_file():
                return self.reply(200,path.read_bytes(),content_types[asset[2]])
        if name not in files:
            return self.reply(404,b"Page unavailable","text/plain")
        f,ctype=files[name]
        self.reply(200,(ROOT/f).read_bytes(),ctype)

    def messaging_webhook(self):
        url=os.getenv("GRAM_TWILIO_WEBHOOK_URL","")
        try:
            length=int(self.headers.get("Content-Length","0"))
            require(url.startswith("https://") and 0<length<=32000 and
                    self.headers.get_content_type()=="application/x-www-form-urlencoded","Invalid request.")
            fields=parse_qs(self.rfile.read(length).decode(),keep_blank_values=True,max_num_fields=100)
            require(messaging.verify(url,fields,self.headers.get("X-Twilio-Signature","")),"Invalid signature.")
            source=fields["From"][0]
            channel="WhatsApp" if source.startswith("whatsapp:") else "SMS"
            require(fields["To"][0].removeprefix("whatsapp:")==messaging.sender(channel),"Invalid receiver.")
            require(source.removeprefix("whatsapp:").startswith("+91"), "Invalid sender.")
            with closing(connect_db()) as db, db:
                db.execute("BEGIN IMMEDIATE")
                require(db.execute("SELECT 1 FROM users LIMIT 1").fetchone(), "Enable named staff accounts.")
                require(not os.getenv("VERCEL") or os.getenv("TURSO_DATABASE_URL"),"Shared database required.")
                code=secrets.token_urlsafe(12)
                reference=inbound(db,fields["MessageSid"][0],channel,source.removeprefix("whatsapp:").removeprefix("+91"),fields["Body"][0].strip(),code)
            reply="<Response/>"
            if reference:
                reply=f"<Response><Message>તમારી વિનંતી મળી ગઈ છે. સંદર્ભ {reference}. ખાનગી કોડ {code}. પંચાયતની ટીમ તમને ફોન કરશે.</Message></Response>"
            return self.reply(200,reply.encode("utf-8"),"application/xml; charset=utf-8")
        except (ValueError,KeyError):
            return self.reply(400,b"Invalid message","text/plain")

    def do_POST(self):
        if self.path=="/webhooks/twilio":
            return self.messaging_webhook()
        cookie=None
        try:
            host=self.headers.get("Host","")
            forwarded=self.headers.get("X-Forwarded-Proto","http").split(",")[0].strip()
            origin=self.headers.get("Origin")
            require(host and (not origin or origin.rstrip("/") == forwarded+"://"+host),
                    "Invalid origin.")
            n=int(self.headers.get("Content-Length","0"))
            require(0<n<=850000 and self.headers.get_content_type()=="application/json","Invalid request.")
            p=json.loads(self.rfile.read(n))
            action=self.path.removeprefix("/api/")
            cookies=SimpleCookie(self.headers.get("Cookie",""))
            sid=cookies["gp"].value if "gp" in cookies else ""
            with closing(connect_db()) as db:
                session=db.execute("SELECT role,actor,expires FROM sessions WHERE digest=?", (keyhash(sid),)).fetchone() if sid else None
            role,actor,expiry=session or ("","",0)
            if expiry<time.time():
                role=""
            if action=="login":
                role=p.get("role")
                with closing(connect_db()) as db:
                    if db.execute("SELECT count(*) FROM users").fetchone()[0]:
                        user=db.execute("SELECT name,role,salt,digest FROM users WHERE name=?",(p.get("name",""),)).fetchone()
                        require(user and secrets.compare_digest(user[3],hashlib.pbkdf2_hmac("sha256",p.get("password","").encode(),bytes.fromhex(user[2]),300000).hex()),"Check your name and password.")
                        actor,role=user[:2]
                    else:
                        require(role in PEOPLE,"Select a demo role.")
                        actor=PEOPLE[role]
                sid=secrets.token_urlsafe(32)
                with closing(connect_db()) as db, db:
                    db.execute("DELETE FROM sessions WHERE expires<?",(time.time(),))
                    db.execute("INSERT INTO sessions VALUES(?,?,?,?)",(keyhash(sid),role,actor,time.time()+3600))
                cookie=f"gp={sid}; Path=/; HttpOnly; SameSite=Strict; Max-Age=3600"
                result={}
            elif action=="logout":
                with closing(connect_db()) as db, db:
                    db.execute("DELETE FROM sessions WHERE digest=?",(keyhash(sid),))
                cookie="gp=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"
                result={}
            else:
                with closing(connect_db()) as db, db:
                    db.execute("BEGIN IMMEDIATE")
                    nonce=p.get("nonce") if action in ("request","ticket") else None
                    if nonce:
                        require(isinstance(nonce,str) and len(nonce)<=64,"Invalid request.")
                    prior=db.execute("SELECT payload FROM submissions WHERE nonce=? AND action=?",(nonce,action)).fetchone() if nonce else None
                    if prior:
                        result=json.loads(prior[0])
                    else:
                        result=dispatch(db,action,p,role,actor if role else None)
                        if nonce:
                            db.execute("INSERT INTO submissions VALUES(?,?,?)",(nonce,action,json.dumps(result)))
            if os.getenv("VERCEL") and action in ("notify","assign","ticket","update"):
                for _ in range(4):
                    if not deliver_next():
                        break
            code=200
        except (ValueError,KeyError,TypeError,AttributeError) as err:
            result={"error":str(err)}
            code=400
        self.reply(code,json.dumps(result).encode(),"application/json",cookie)

if __name__=="__main__":
    init()
    if sys.argv[1:]==["--setup-admin"]:
        with closing(connect_db()) as db, db:
            require(not db.execute("SELECT count(*) FROM users").fetchone()[0],"Named accounts are already enabled.")
            name=input("Admin name: ").strip()
            add_user(db,name,"Admin",getpass.getpass("Admin password (12+ characters): "))
            config=get(db,"settings")
            config["owners"]={k:[name]*3 for k in config["owners"]}
            save(db,"settings",config)
        print("Named accounts enabled. Restart the server and sign in to create staff accounts.")
        sys.exit(0)
    with closing(connect_db()) as db, db:
        db.execute("UPDATE notifications SET status='Delivery unknown' WHERE status='Sending'")
    threading.Thread(target=notification_worker,daemon=True).start()
    print("Gram Setu local demo at http://"+HOST,flush=True)
    HTTPServer(("127.0.0.1",PORT),Handler).serve_forever()

