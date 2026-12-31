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

# 2) 저장할 곳이 있으면 받아요
d = Path(tempfile.mkdtemp())
s = Server(FEEDBACK_DIR=str(d), FEEDBACK_PER_HOUR="3")
f = d / "feedback.jsonl"
code, j = s.call("POST", "/api/feedback", {"text": "  합치기 순서 바꾸기가\r\n어려워요\x07  ", "page": "#pdf-merge", "who": "boss@example.com"},
                 headers={"Cf-Access-Authenticated-User-Email": "boss@example.com"})
row = json.loads(f.read_text(encoding="utf-8").splitlines()[-1]) if f.exists() else {}
ok(code == 201 and row.get("text") == "합치기 순서 바꾸기가\n어려워요", f"의견을 한 줄로 쌓고 앞뒤 공백·제어 문자를 지워요 ({code}, {row.get('text')!r})")
ok(row.get("page") == "#pdf-merge" and row.get("via") == "direct", "어느 화면에서 보냈는지 남겨요")
ok(row.get("who") is None and row.get("ip") == "127.0.0.1", "화면이 보낸 이름이나 꾸민 이메일 헤더는 믿지 않고, 로그인이 없으면 IP를 남겨요")
ok(set(row) == {"at", "who", "ip", "via", "page", "text"}, f"정해진 칸 말고는 남기지 않아요 {sorted(row)}")
code, _ = s.call("POST", "/api/feedback", {"text": "가", "page": "#home"})
ok(code == 400, "한 글자는 받지 않아요")
code, j = s.call("POST", "/api/feedback", {"text": "가" * 1001})
ok(code == 400 and "1000자" in j.get("detail", ""), "1000자가 넘으면 받지 않고 몇 자인지 알려요")
code, _ = s.call("POST", "/api/feedback", {"text": "화면 이름 확인", "page": "../../etc/passwd"})
row = json.loads(f.read_text(encoding="utf-8").splitlines()[-1])
ok(code == 201 and row["page"] == "", "화면 이름이 아닌 값은 버려요")
s.call("POST", "/api/feedback", {"text": "세 번째"})
code, j = s.call("POST", "/api/feedback", {"text": "네 번째"})
ok(code == 429 and "한 시간" in j.get("detail", ""), f"한 시간에 보낼 수 있는 수를 넘으면 429 ({code})")
ok(len(f.read_text(encoding="utf-8").splitlines()) == 3, "넘친 의견은 쌓지 않아요")
ok(s.call("GET", "/api/feedback")[0] in (404, 405), "의견을 읽는 API는 없어요")
s.stop()

# 3) 접속 코드를 쓰는 서버에서는 코드가 있어야 보내요
d2 = Path(tempfile.mkdtemp())
s = Server(FEEDBACK_DIR=str(d2), TOOLKIT_TOKEN="tok123")
ok(s.call("POST", "/api/feedback", {"text": "코드 없이"})[0] == 401, "접속 코드가 없으면 401")
ok(s.call("POST", "/api/feedback", {"text": "코드 있음"}, {"X-Toolkit-Token": "tok123"})[0] == 201, "접속 코드가 맞으면 받아요")
s.stop()

# 4) 읽기 도구
out = subprocess.run([sys.executable, str(ROOT / "server/read_feedback.py"), "--file", str(f)], capture_output=True, text=True).stdout
ok("합치기 순서 바꾸기가" in out and "로그인 없이 (127.0.0.1)" in out and "모두 3개" in out, "read_feedback.py로 읽을 수 있어요")

print(f"서버: {passed}/{passed + failed} passed")
sys.exit(1 if failed else 0)
