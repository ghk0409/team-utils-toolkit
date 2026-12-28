"""문서 변환 전용 서버 (컨테이너 안에서만 돌아요).

툴킷 서버(app.py)만 이 서버에 닿을 수 있어요. 바깥 인터넷과는 끊긴 네트워크에 있어요.
받은 문서 하나를 작업마다 새로 만든 임시 폴더와 새 LibreOffice 설정으로 PDF로 바꾸고,
끝나면 폴더를 통째로 지워요. 매크로와 바깥 링크 불러오기는 설정에서 꺼 둬요.

    POST /convert   본문: 문서 바이트, 머리글 X-Ext: docx 같은 확장자
                    성공하면 application/pdf, 실패하면 JSON {"error": 짧은 이유}
    GET  /health    {"ok": true, "soffice": "LibreOffice 24.x"}

환경 변수
    PORT               기본 8790
    CONVERT_TIMEOUT    한 문서에 쓸 수 있는 시간(초). 기본 90
    CONVERT_MAX_MB     받을 수 있는 크기(MB). 기본 50
    CONVERT_JOBS       동시에 바꾸는 문서 수. 기본 1
"""
from __future__ import annotations

import json
import os
import shutil
import signal
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = int(os.getenv("PORT", "8790"))
TIMEOUT = int(os.getenv("CONVERT_TIMEOUT", "90"))
MAX_BYTES = int(float(os.getenv("CONVERT_MAX_MB", "50")) * 1024 * 1024)
SLOTS = threading.BoundedSemaphore(int(os.getenv("CONVERT_JOBS", "1")))
SOFFICE = os.getenv("SOFFICE", shutil.which("soffice") or "/usr/bin/soffice")
PROFILE = Path(os.getenv("PROFILE_TEMPLATE", Path(__file__).with_name("profile")))
EXTS = {"doc", "docx", "odt", "rtf", "txt", "xls", "xlsx", "ods", "csv", "ppt", "pptx", "odp"}
# 파일 맨 앞 몇 바이트로 확장자와 실제 형식이 맞는지 봐요.
MAGIC = {
    "docx": (b"PK\x03\x04",), "xlsx": (b"PK\x03\x04",), "pptx": (b"PK\x03\x04",),
    "odt": (b"PK\x03\x04",), "ods": (b"PK\x03\x04",), "odp": (b"PK\x03\x04",),
    "doc": (b"\xd0\xcf\x11\xe0",), "xls": (b"\xd0\xcf\x11\xe0",), "ppt": (b"\xd0\xcf\x11\xe0",),
    "rtf": (b"{\\rtf",),
}


def soffice_version() -> str:
    try:
        out = subprocess.run([SOFFICE, "--version"], capture_output=True, text=True, timeout=30).stdout
        return out.strip().split("\n")[0][:60]
    except Exception:
        return ""


def convert(data: bytes, ext: str) -> bytes:
    """문서 하나를 PDF로. 실패하면 사람에게 보여 줄 짧은 이유로 ValueError."""
    work = Path(tempfile.mkdtemp(prefix="cv-"))
    try:
        prof = work / "profile"
        shutil.copytree(PROFILE, prof)
        src = work / f"in.{ext}"
        src.write_bytes(data)
        out = work / "out"
        out.mkdir()
        cmd = [SOFFICE, f"-env:UserInstallation=file://{prof}", "--headless", "--invisible", "--norestore",
               "--nolockcheck", "--nodefault", "--nofirststartwizard", "--convert-to", "pdf", "--outdir", str(out), str(src)]
        env = {"PATH": "/usr/bin:/bin", "HOME": str(work), "LANG": "C.UTF-8", "SAL_USE_VCLPLUGIN": "svp"}
        p = subprocess.Popen(cmd, cwd=work, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, start_new_session=True)
        try:
            _, err = p.communicate(timeout=TIMEOUT)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid, signal.SIGKILL)
            p.wait()
            raise ValueError("timeout")
        pdf = out / "in.pdf"
        if p.returncode != 0 or not pdf.exists() or pdf.stat().st_size < 100:
            raise ValueError("failed")
        return pdf.read_bytes()
    finally:
        shutil.rmtree(work, ignore_errors=True)


class H(BaseHTTPRequestHandler):
    server_version = "convert"
    sys_version = ""

    def log_message(self, *a):  # 파일 이름이나 내용은 기록하지 않아요.
        pass

    def _json(self, code: int, obj: dict) -> None:
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path == "/health":
            return self._json(200, {"ok": True, "soffice": soffice_version()})
        self._json(404, {"error": "not_found"})

    def do_POST(self):
        if self.path != "/convert":
            return self._json(404, {"error": "not_found"})
        ext = (self.headers.get("X-Ext") or "").lower().strip(".")
        if ext not in EXTS:
            return self._json(415, {"error": "type"})
        try:
            n = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            n = 0
        if n <= 0:
            return self._json(400, {"error": "empty"})
        if n > MAX_BYTES:
            return self._json(413, {"error": "too_big"})
        data = self.rfile.read(n)
        if ext in MAGIC and not data.startswith(MAGIC[ext]):
            return self._json(415, {"error": "mismatch"})
        if not SLOTS.acquire(timeout=TIMEOUT):
            return self._json(503, {"error": "busy"})
        try:
            pdf = convert(data, ext)
        except ValueError as e:
            return self._json(422, {"error": str(e)})
        finally:
            SLOTS.release()
        self.send_response(200)
        self.send_header("Content-Type", "application/pdf")
        self.send_header("Content-Length", str(len(pdf)))
        self.end_headers()
        self.wfile.write(pdf)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()
