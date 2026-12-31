"""서버 점검: 의견 보내기. 서버를 설정을 바꿔 가며 띄우고 HTTP로 불러 봐요(추가 설치 없이).

    python3 tests/server_test.py
"""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
passed = failed = 0


def ok(c, m):
    global passed, failed
    print(("PASS " if c else "FAIL ") + m)
    if c: passed += 1
    else: failed += 1


def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


class Server:
    def __init__(self, **env):
        self.port = free_port()
        e = {**os.environ, "WEB_DIR": "", "LOG_DIR": "", "FEEDBACK_DIR": "", "TOOLKIT_TOKEN": "", **env}
        self.p = subprocess.Popen([sys.executable, "-m", "uvicorn", "app:app", "--host", "127.0.0.1", "--port", str(self.port), "--no-access-log"],
                                  cwd=ROOT / "server", env=e, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(80):
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{self.port}/api/health", timeout=1); break
            except urllib.error.HTTPError:
                break
            except Exception:
                time.sleep(0.25)

    def call(self, method, path, body=None, headers=None):
        data = json.dumps(body).encode() if body is not None else None
        h = {"Content-Type": "application/json", **(headers or {})}
        r = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data, method=method, headers=h)
        try:
            with urllib.request.urlopen(r, timeout=5) as res:
                return res.status, json.loads(res.read() or b"{}")
        except urllib.error.HTTPError as e:
            raw = e.read()
            try: return e.code, json.loads(raw)
            except ValueError: return e.code, {}

    def stop(self):
        self.p.terminate(); self.p.wait(5)


print("\n== 서버: 의견 보내기")
# 1) 저장할 곳이 없으면 꺼져 있어요
s = Server()
code, j = s.call("POST", "/api/feedback", {"text": "좋아요"})
ok(code == 503 and "설정" in j.get("detail", ""), f"저장할 곳이 없으면 503과 안내 ({code})")
ok(s.call("GET", "/api/health")[1].get("feedback") is False, "health에 의견 받기가 꺼져 있다고 나와요")
s.stop()

# 2) 저장할 곳이 있으면 받아요. 누가 보냈는지는 어디에도 남지 않아요.
d = Path(tempfile.mkdtemp()); logs = Path(tempfile.mkdtemp())
s = Server(FEEDBACK_DIR=str(d), LOG_DIR=str(logs), FEEDBACK_PER_HOUR="3")
f = d / "feedback.jsonl"
s.call("GET", "/api/health")   # 접속 기록이 실제로 쓰이는지 보려고 다른 요청도 하나 해요
code, j = s.call("POST", "/api/feedback", {"text": "  합치기 순서 바꾸기가\r\n어려워요\x07  ", "page": "#pdf-merge", "who": "boss@example.com"},
                 headers={"Cf-Access-Authenticated-User-Email": "boss@example.com", "User-Agent": "UA-SECRET-123"})
rows = [json.loads(l) for l in f.read_text(encoding="utf-8").splitlines()] if f.exists() else []
row = rows[-1] if rows else {}
ok(code == 201 and row.get("text") == "합치기 순서 바꾸기가\n어려워요", f"의견을 쌓고 앞뒤 공백·제어 문자를 지워요 ({code}, {row.get('text')!r})")
ok(set(row) == {"date", "page", "text"} and len(row.get("date", "")) == 10 and row.get("page") == "#pdf-merge", f"날짜(시각 없이), 화면 이름, 글만 남겨요 {row}")
ok(j == {"ok": True}, "응답에도 보낸 사람이 없어요")
raw = f.read_text(encoding="utf-8")
ok(not any(x in raw for x in ("boss@example.com", "127.0.0.1", "UA-SECRET")), "의견 파일에 이메일, IP, 브라우저 정보가 없어요")
acc = (logs / "access.log").read_text(encoding="utf-8") if (logs / "access.log").exists() else ""
ok("/api/health" in acc and "/api/feedback" not in acc, "접속 기록에는 다른 요청은 남고 의견 보내기 요청은 남지 않아요")
code, _ = s.call("POST", "/api/feedback", {"text": "가", "page": "#home"})
ok(code == 400, "한 글자는 받지 않아요")
code, j = s.call("POST", "/api/feedback", {"text": "가" * 1001})
ok(code == 400 and "1000자" in j.get("detail", ""), "1000자가 넘으면 받지 않고 몇 자인지 알려요")
code, _ = s.call("POST", "/api/feedback", {"text": "화면 이름 확인", "page": "../../etc/passwd"})
rows = [json.loads(l) for l in f.read_text(encoding="utf-8").splitlines()]
ok(code == 201 and any(r["text"] == "화면 이름 확인" and r["page"] == "" for r in rows), "화면 이름이 아닌 값은 버려요")
s.call("POST", "/api/feedback", {"text": "세 번째"})
code, j = s.call("POST", "/api/feedback", {"text": "네 번째"})
ok(code == 429 and "한 시간" in j.get("detail", ""), f"한 시간에 보낼 수 있는 수를 넘으면 429 ({code})")
ok(len(f.read_text(encoding="utf-8").splitlines()) == 3, "넘친 의견은 쌓지 않아요")
import datetime as _dt
mt = _dt.datetime.fromtimestamp(f.stat().st_mtime)
ok((mt.hour, mt.minute, mt.second) == (0, 0, 0), f"의견 파일의 수정 시각은 그날 0시예요 ({mt})")
ok(s.call("GET", "/api/feedback")[0] in (404, 405), "의견을 읽는 API는 없어요")
s.stop()

# 2-1) 같은 날 의견은 들어온 순서대로 쌓이지 않아요(순서로 보낸 사람을 짐작하기 어렵게)
d3 = Path(tempfile.mkdtemp())
(d3 / "feedback.jsonl").write_text(json.dumps({"date": "2000-01-01", "page": "", "text": "옛날 의견"}, ensure_ascii=False) + "\n", encoding="utf-8")
s = Server(FEEDBACK_DIR=str(d3), FEEDBACK_PER_HOUR="100")
for i in range(30):
    s.call("POST", "/api/feedback", {"text": f"의견 {i:02d}"})
texts = [json.loads(l)["text"] for l in (d3 / "feedback.jsonl").read_text(encoding="utf-8").splitlines()]
ok(texts[0] == "옛날 의견" and len(texts) == 31 and texts[1:] != [f"의견 {i:02d}" for i in range(30)], "앞날 의견은 그대로 두고, 오늘 의견은 섞인 자리에 들어가요")
s.stop()

# 3) 접속 코드를 쓰는 서버에서는 코드가 있어야 보내요
d2 = Path(tempfile.mkdtemp())
s = Server(FEEDBACK_DIR=str(d2), TOOLKIT_TOKEN="tok123")
ok(s.call("POST", "/api/feedback", {"text": "코드 없이"})[0] == 401, "접속 코드가 없으면 401")
ok(s.call("POST", "/api/feedback", {"text": "코드 있음"}, {"X-Toolkit-Token": "tok123"})[0] == 201, "접속 코드가 맞으면 받아요")
s.stop()

# 4) 읽기 도구
out = subprocess.run([sys.executable, str(ROOT / "server/read_feedback.py"), "--file", str(f)], capture_output=True, text=True).stdout
ok("합치기 순서 바꾸기가" in out and "화면 #pdf-merge" in out and "모두 3개" in out and "127.0.0.1" not in out, "read_feedback.py로 읽을 수 있어요")

print(f"서버: {passed}/{passed + failed} passed")
sys.exit(1 if failed else 0)
