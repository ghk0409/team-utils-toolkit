"""팀 유틸 툴킷 - 유튜브 추출과 문서 변환 서버.

연구·분석용 서버예요. yt-dlp로 받고 ffmpeg로 변환해서 파일을 돌려줘요.
문서를 PDF로 바꾸는 일은 따로 된 변환기 컨테이너(server/converter)에 넘겨요.
외부에 열 때는 Cloudflare Tunnel과 Cloudflare Access로 허용한 사람만 들어오게 해 주세요 (README 참고).

실행:
    pip install -r requirements.txt   # ffmpeg와 deno는 따로 설치
    TOOLKIT_TOKEN=팀에서-정한-값 WEB_DIR=.. uvicorn app:app --host 0.0.0.0 --port 8787 --no-access-log

준비물:
    ffmpeg   MP3·M4A·WAV 변환과 영상·소리 합치기에 써요.
    deno     yt-dlp가 유튜브를 받을 때 쓰는 자바스크립트 실행기예요. 2025년 11월부터 없으면
             유튜브 받기가 일부 막혀요. Docker 이미지에는 들어 있어요.

받기는 작업으로 나눠서 해요. Cloudflare는 응답 없이 125초가 지나면 연결을 끊어서,
긴 영상을 한 번의 요청으로 받으면 실패하거든요.
    POST   /api/jobs            작업 시작. 작업 번호(id)를 돌려줘요.
    GET    /api/jobs/{id}       진행 상황
    GET    /api/jobs/{id}/file  다 되면 파일 받기
    DELETE /api/jobs/{id}       취소하고 지우기
    POST   /api/feedback        의견 보내기 {text, page}. 누가 보냈는지는 남기지 않아요(아래 '의견 보내기' 참고).
작업 번호는 추측할 수 없는 값이고, 작업 목록을 보는 길은 없어요. Access로 로그인한 사람이
만든 작업은 그 사람만 볼 수 있어요. 받은 파일은 5분 뒤, 아무도 안 받은 파일은 JOB_TTL_MIN 뒤에 지워요.

환경 변수:
    TOOLKIT_TOKEN          비워 두면 접속 코드 없이 열려요. 값을 넣으면 X-Toolkit-Token 헤더가 같아야 해요.
                           Access로 로그인해 터널로 들어온 사람은 접속 코드 없이 써요.
    ALLOWED_ORIGINS        다른 주소에 둔 툴킷 페이지에서 부를 때 허용할 주소, 쉼표로 구분.
    MAX_DURATION_MIN       이보다 긴 영상은 거절해요. 기본 180분.
    MAX_JOBS               동시에 처리할 작업 수. 기본 2.
    RETRY_403              유튜브가 403으로 거절하면 새 주소로 다시 받을 횟수. 기본 1.
    RETRY_WAIT_SEC         다시 받기 전에 쉬는 시간(초). 기본 3.
    MAX_QUEUE              기다리는 작업까지 합친 최대 수. 기본 20.
    JOB_TTL_MIN            다 된 파일을 아무도 받지 않으면 지우기까지 걸리는 시간. 기본 30분.
    WEB_DIR                툴킷 페이지 파일(index.html 등)이 있는 폴더. 있으면 같은 주소에서 페이지도 내려줘요.
    LOG_DIR                접속 기록(access.log)을 남길 폴더. 비우면 화면(표준 출력)에만 남겨요.
    FEEDBACK_DIR           의견(feedback.jsonl)을 쌓을 폴더. 비우면 LOG_DIR을 써요. 둘 다 비면 의견 보내기가 꺼져요.
    FEEDBACK_MAX_CHARS     의견 한 개의 최대 글자 수. 기본 1000.
    FEEDBACK_PER_HOUR      한 사람이 한 시간에 보낼 수 있는 의견 수. 기본 10.
    CF_ACCESS_TEAM_DOMAIN  Cloudflare Access 팀 도메인. 예: https://우리팀.cloudflareaccess.com
    CF_ACCESS_AUD          Access 애플리케이션의 AUD 태그
    CONVERT_URL            문서 변환기 주소. 예: http://converter:8790 (비우면 문서를 PDF로가 꺼져요)
    CONVERT_MAX_MB         변환할 문서의 최대 크기(MB). 기본 50.
    TRUSTED_PROXIES        cloudflared가 붙는 주소(쉼표로 구분, CIDR 가능). 이 주소에서 온 요청만
                           터널을 거친 요청으로 보고 CF-Connecting-IP를 믿어요. 터널로 들어온 요청은
                           Access 토큰이 맞아야 통과해요.
"""
from __future__ import annotations

import asyncio
import base64
import html
import hashlib
import ipaddress
import logging
import os
import re
import secrets
import json
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import unicodedata
import urllib.error
import urllib.request
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import datetime
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Literal, Optional
from urllib.parse import quote, urlparse

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from pydantic import BaseModel, Field
from yt_dlp import YoutubeDL
from yt_dlp.utils import DownloadCancelled, DownloadError, download_range_func

TOKEN = os.getenv("TOOLKIT_TOKEN", "")
ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]
MAX_DURATION = int(os.getenv("MAX_DURATION_MIN", "180")) * 60
CONVERT_URL = os.getenv("CONVERT_URL", "").rstrip("/")
# Docker 이미지에서는 yt-dlp를 스스로 최신으로 올려요(ytdlp_update.py). 파이썬으로 직접 띄우면 꺼져 있어요.
AUTO_UPDATE = os.getenv("YTDLP_AUTO_UPDATE") == "1"
UPDATE_EVERY = float(os.getenv("YTDLP_UPDATE_HOURS", "12")) * 3600
CONVERT_MAX = int(float(os.getenv("CONVERT_MAX_MB", "50")) * 1024 * 1024)
CONVERT_EXTS = {"doc", "docx", "odt", "rtf", "txt", "xls", "xlsx", "ods", "csv", "ppt", "pptx", "odp"}
MAX_JOBS = int(os.getenv("MAX_JOBS", "2"))
MAX_QUEUE = int(os.getenv("MAX_QUEUE", "20"))
JOB_TTL = int(os.getenv("JOB_TTL_MIN", "30")) * 60
FETCHED_TTL = 5 * 60
RETRY_403 = int(os.getenv("RETRY_403", "1"))  # 403으로 거절되면 다시 받을 횟수
RETRY_WAIT = float(os.getenv("RETRY_WAIT_SEC", "3"))  # 다시 받기 전에 쉬는 시간
WEB_DIR = os.getenv("WEB_DIR", "")
LOG_DIR = os.getenv("LOG_DIR", "")
FEEDBACK_DIR = os.getenv("FEEDBACK_DIR", "") or LOG_DIR
FEEDBACK_MAX = int(os.getenv("FEEDBACK_MAX_CHARS", "1000"))
FEEDBACK_PER_HOUR = int(os.getenv("FEEDBACK_PER_HOUR", "10"))
ACCESS_TEAM = os.getenv("CF_ACCESS_TEAM_DOMAIN", "").strip().rstrip("/")
if ACCESS_TEAM and not ACCESS_TEAM.startswith("http"):
    ACCESS_TEAM = f"https://{ACCESS_TEAM}" if "." in ACCESS_TEAM else f"https://{ACCESS_TEAM}.cloudflareaccess.com"
ACCESS_AUD = os.getenv("CF_ACCESS_AUD", "").strip()
ACCESS_ON = bool(ACCESS_TEAM and ACCESS_AUD)
TRUSTED = [ipaddress.ip_network(x.strip(), strict=False) for x in os.getenv("TRUSTED_PROXIES", "").split(",") if x.strip()]
WORK_ROOT = Path(tempfile.gettempdir()) / "ytk_jobs"
YT_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be", "www.youtu.be"}


# ---------- 접속 기록 ----------
# 한 줄에 한 요청: 시각 | 접속한 곳 IP | Access 이메일 | 거쳐 온 길 | 요청 | 결과 | 걸린 시간
log = logging.getLogger("toolkit.access")
log.setLevel(logging.INFO)
log.propagate = False
_fmt = logging.Formatter("%(message)s")
_h = logging.StreamHandler(sys.stdout)
_h.setFormatter(_fmt)
log.addHandler(_h)
if LOG_DIR:
    Path(LOG_DIR).mkdir(parents=True, exist_ok=True)
    _fh = RotatingFileHandler(Path(LOG_DIR) / "access.log", maxBytes=10 * 1024 * 1024, backupCount=10, encoding="utf-8")
    _fh.setFormatter(_fmt)
    log.addHandler(_fh)


# ---------- Cloudflare Access ----------
_jwks = jwt.PyJWKClient(f"{ACCESS_TEAM}/cdn-cgi/access/certs", cache_keys=True, lifespan=3600) if ACCESS_ON else None


def access_claims(request: Request) -> Optional[dict]:
    """Cloudflare Access가 붙여 준 토큰을 검사해요. 서명, 발급처(iss), AUD, 만료를 모두 봐요."""
    if not _jwks:
        return None
    token = request.headers.get("cf-access-jwt-assertion") or request.cookies.get("CF_Authorization")
    if not token:
        return None
    try:
        key = _jwks.get_signing_key_from_jwt(token).key
        return jwt.decode(token, key, algorithms=["RS256"], audience=ACCESS_AUD, issuer=ACCESS_TEAM,
                          leeway=30, options={"require": ["exp", "iat", "iss", "aud"]})
    except Exception:
        return None


def via_tunnel(peer: str) -> bool:
    try:
        ip = ipaddress.ip_address(peer)
    except ValueError:
        return False
    return any(ip in n for n in TRUSTED)


@asynccontextmanager
async def lifespan(_app):
    shutil.rmtree(WORK_ROOT, ignore_errors=True)
    WORK_ROOT.mkdir(parents=True, exist_ok=True)
    task = asyncio.create_task(sweep_forever())
    upd = asyncio.create_task(update_forever()) if AUTO_UPDATE else None
    yield
    task.cancel()
    if upd:
        upd.cancel()
    for j in list(JOBS_MAP.values()):
        j.cancel = True
    shutil.rmtree(WORK_ROOT, ignore_errors=True)


app = FastAPI(title="팀 유틸 툴킷 - 유튜브 추출", docs_url=None, redoc_url=None, lifespan=lifespan)
if ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ORIGINS,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Content-Type", "X-Toolkit-Token"],
        expose_headers=["Content-Disposition", "X-File-Name"],
    )


@app.middleware("http")
async def who_and_log(request: Request, call_next):
    t0 = time.perf_counter()
    peer = request.client.host if request.client else "-"
    tunnel = via_tunnel(peer)
    # CF-Connecting-IP는 누구나 꾸며 보낼 수 있어서, cloudflared에서 온 요청일 때만 믿어요.
    ip = (request.headers.get("cf-connecting-ip") or peer) if tunnel else peer
    claims = access_claims(request)
    email = (claims or {}).get("email") or ""
    request.state.user = email or None
    request.state.ip = ip
    # 로그인 확인은 서버가 직접 검증한 Access 토큰(서명, 발급처, AUD, 만료)과
    # cloudflared에서 온 요청(TRUSTED_PROXIES)일 때만 인정해요. 이메일 헤더나 쿠키가 있다는 것만으로는 믿지 않아요.
    request.state.signed_in = bool(tunnel and claims)
    if tunnel and not ACCESS_ON:
        resp = JSONResponse({"detail": "서버 설정이 아직 끝나지 않아 받을 수 없어요. 관리자에게 알려 주세요."}, 503)
    elif tunnel and not claims:
        resp = JSONResponse({"detail": "로그인이 필요해요. 페이지를 새로 고쳐 다시 로그인해 주세요."}, 403)
    else:
        resp = await call_next(request)
    ms = (time.perf_counter() - t0) * 1000
    # 의견 보내기는 누가 보냈는지 남기지 않기로 해서, 접속 기록에도 이 요청은 쓰지 않아요.
    # (기록에는 시각, IP, 이메일이 함께 남아서, 한 줄만 있어도 의견과 사람을 이어 볼 수 있어요.)
    if request.url.path == "/api/feedback":
        return resp
    # 작업 번호는 파일을 받는 열쇠라서, 기록에는 앞 6자만 남겨요.
    path = re.sub(r"(/api/jobs/)([^/]{6})[^/]*", r"\1\2…", request.url.path)
    log.info(" | ".join([datetime.now().astimezone().isoformat(timespec="seconds"), ip, email or "-",
                         "tunnel" if tunnel else "direct", f"{request.method} {path}", str(resp.status_code), f"{ms:.0f}ms"]))
    return resp


def code_ok(request: Request, given: Optional[str]) -> bool:
    """Access로 로그인한 사람(터널로 들어온 요청)은 접속 코드 없이 통과해요. 그 밖에는 TOOLKIT_TOKEN이 맞아야 해요.
    로그인한 사람의 브라우저에 예전에 넣은 틀린 코드가 남아 있어도 문제없게, 로그인한 경우에는 코드를 보지 않아요."""
    if getattr(request.state, "signed_in", False) or not TOKEN:
        return True
    return secrets.compare_digest(given or "", TOKEN)


def check_token(request: Request, x_toolkit_token: Optional[str] = Header(default=None)) -> None:
    if not code_ok(request, x_toolkit_token):
        raise HTTPException(401, "접속 코드가 맞지 않아요. 관리자에게 받은 코드를 서버 연결 화면에 넣어 주세요.")


def check_url(url: str) -> str:
    url = url.strip()
    host = (urlparse(url).hostname or "").lower()
    if urlparse(url).scheme not in ("http", "https") or host not in YT_HOSTS:
        raise HTTPException(400, "유튜브 주소만 받을 수 있어요.")
    return url


def safe_name(title: str) -> str:
    title = unicodedata.normalize("NFC", title or "youtube")
    title = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', " ", title)
    return re.sub(r"\s+", " ", title).strip()[:120] or "youtube"


def base_opts() -> dict:
    return {"quiet": True, "no_warnings": True, "noplaylist": True, "noprogress": True}


@app.get("/api/health")
def health(request: Request, x_toolkit_token: Optional[str] = Header(default=None)):
    from yt_dlp.version import __version__

    return {
        "signed_in": bool(getattr(request.state, "signed_in", False)),
        "feedback": bool(FEEDBACK_DIR),
        "code_ok": code_ok(request, x_toolkit_token),
        "ok": True,
        "yt_dlp": __version__,
        "ffmpeg": bool(shutil.which("ffmpeg")),
        "deno": bool(shutil.which("deno")),
        "token": bool(TOKEN),
        "access": ACCESS_ON,
        "convert": convert_ready(),
        "yt_dlp_auto": AUTO_UPDATE,
        "yt_dlp_next": UPD["pending"],
    }


# ---------- 문서를 PDF로 ----------
# 문서는 이 서버가 열지 않고, 인터넷과 끊긴 변환기 컨테이너에 그대로 넘겨요.
# 이 서버도 변환기도 문서를 디스크에 오래 두지 않고, 파일 이름이나 내용은 기록하지 않아요.
_cv_seen = {"t": 0.0, "ok": False}
CONVERT_MSG = {
    "type": "Word, PowerPoint, Excel 문서만 바꿀 수 있어요. (doc, docx, ppt, pptx, xls, xlsx, odt, rtf, txt, csv)",
    "mismatch": "파일 이름과 실제 형식이 달라요. 원래 프로그램에서 다시 저장해서 올려 주세요.",
    "too_big": f"{CONVERT_MAX // 1024 // 1024}MB보다 큰 문서는 바꿀 수 없어요.",
    "empty": "빈 파일이에요.",
    "timeout": "문서가 너무 크거나 복잡해서 시간 안에 바꾸지 못했어요. 나눠서 올려 주세요.",
    "failed": "이 문서는 바꾸지 못했어요. 깨졌거나 암호가 걸려 있을 수 있어요.",
    "busy": "다른 문서를 바꾸는 중이에요. 잠시 뒤 다시 해 주세요.",
    "off": "문서 변환기가 꺼져 있어요. 관리자에게 알려 주세요.",
}


def convert_ready() -> bool:
    if not CONVERT_URL:
        return False
    if time.time() - _cv_seen["t"] < 30:
        return _cv_seen["ok"]
    try:
        with urllib.request.urlopen(CONVERT_URL + "/health", timeout=1.5) as r:
            ok = r.status == 200
    except Exception:
        ok = False
    _cv_seen.update(t=time.time(), ok=ok)
    return ok


def _convert_call(data: bytes, ext: str) -> bytes:
    req = urllib.request.Request(CONVERT_URL + "/convert", data=data, method="POST",
                                 headers={"X-Ext": ext, "Content-Type": "application/octet-stream"})
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # 변환기는 안쪽 네트워크에만 있어요
    try:
        with opener.open(req, timeout=110) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        try:
            why = (__import__("json").loads(e.read() or b"{}").get("error")) or "failed"
        except Exception:
            why = "failed"
        raise ValueError(why)
    except Exception:
        _cv_seen.update(t=0.0)
        raise ValueError("off")


@app.post("/api/convert", dependencies=[Depends(check_token)])
async def convert_doc(request: Request, name: str = Query("document", max_length=300)):
    if not CONVERT_URL:
        raise HTTPException(503, CONVERT_MSG["off"])
    name = safe_name(Path(name).name)
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in CONVERT_EXTS:
        raise HTTPException(415, CONVERT_MSG["type"])
    n = request.headers.get("content-length")
    if n and n.isdigit() and int(n) > CONVERT_MAX:
        raise HTTPException(413, CONVERT_MSG["too_big"])
    buf = bytearray()
    async for chunk in request.stream():
        buf += chunk
        if len(buf) > CONVERT_MAX:
            raise HTTPException(413, CONVERT_MSG["too_big"])
    if not buf:
        raise HTTPException(400, CONVERT_MSG["empty"])
    global _cv_busy
    _cv_busy += 1
    try:
        pdf = await asyncio.to_thread(_convert_call, bytes(buf), ext)
    except ValueError as e:
        code = {"type": 415, "mismatch": 415, "too_big": 413, "busy": 503, "off": 503, "timeout": 422}.get(str(e), 422)
        raise HTTPException(code, CONVERT_MSG.get(str(e), CONVERT_MSG["failed"]))
    finally:
        _cv_busy -= 1
        buf.clear()
    out = name.rsplit(".", 1)[0] + ".pdf"
    return Response(pdf, media_type="application/pdf", headers={
        "Content-Disposition": f"attachment; filename=\"document.pdf\"; filename*=UTF-8''{quote(out)}",
        "Cache-Control": "no-store"})


@app.get("/api/info", dependencies=[Depends(check_token)])
async def info(url: str = Query(...)):
    url = check_url(url)

    def run():
        with YoutubeDL({**base_opts(), "skip_download": True}) as ydl:
            return ydl.extract_info(url, download=False)

    try:
        data = await asyncio.to_thread(run)
    except DownloadError as e:
        raise HTTPException(422, friendly(e))
    heights = sorted({f.get("height") for f in data.get("formats", []) if f.get("height") and f.get("vcodec") != "none"}, reverse=True)
    return {
        "id": data.get("id"),
        "title": data.get("title"),
        "channel": data.get("channel") or data.get("uploader"),
        "duration": data.get("duration"),
        "thumbnail": data.get("thumbnail"),
        "heights": heights,
        "live": bool(data.get("is_live")),
        "subs": sub_tracks(data),
    }


# ---------- 자막 ----------
# 자막은 yt-dlp가 영상 정보와 함께 주는 자막 주소에서 바로 가져와요. 영상은 받지 않아요.
SUB_LANG_NAMES = {"ko": "한국어", "en": "영어", "ja": "일본어", "zh": "중국어", "zh-Hans": "중국어(간체)", "zh-Hant": "중국어(번체)",
                  "es": "스페인어", "fr": "프랑스어", "de": "독일어", "vi": "베트남어", "id": "인도네시아어", "th": "태국어", "ru": "러시아어"}
SUB_MAX_BYTES = 5 * 1024 * 1024


def _lang_name(code: str, fallback: str = "") -> str:
    base = code.split("-orig")[0]
    return SUB_LANG_NAMES.get(base) or SUB_LANG_NAMES.get(base.split("-")[0]) or fallback or base


def sub_tracks(data: dict) -> list:
    """고를 수 있는 자막 목록. 올린 사람이 단 자막(manual), 유튜브가 말소리로 만든 자동 자막(auto),
    자동 자막을 다른 말로 옮긴 것(translated)을 나눠서 알려 줘요. 자동 번역은 한국어와 영어만 보여 줘요."""
    out = []
    for code, fmts in (data.get("subtitles") or {}).items():
        if code == "live_chat" or not fmts:
            continue
        out.append({"id": "m:" + code, "lang": code, "name": _lang_name(code, fmts[0].get("name", "")), "kind": "manual"})
    auto = data.get("automatic_captions") or {}
    orig = [c for c in auto if c.endswith("-orig")]
    spoken = orig[0][:-5] if orig else (data.get("language") or "")
    if orig:
        out.append({"id": "a:" + orig[0], "lang": spoken, "name": _lang_name(spoken), "kind": "auto"})
    elif spoken in auto:
        out.append({"id": "a:" + spoken, "lang": spoken, "name": _lang_name(spoken), "kind": "auto"})
    for code in ("ko", "en"):
        if code in auto and code != spoken and not any(t["kind"] == "manual" and t["lang"] == code for t in out):
            out.append({"id": "a:" + code, "lang": code, "name": _lang_name(code), "kind": "translated"})
    return out


def _cues_json3(raw: bytes) -> list:
    data = json.loads(raw.decode("utf-8", "replace"))
    cues = []
    for ev in data.get("events") or []:
        if not ev.get("segs") or ev.get("aAppend"):
            continue
        text = "".join(sg.get("utf8", "") for sg in ev["segs"]).strip()
        if not text:
            continue
        start = (ev.get("tStartMs") or 0) / 1000
        cues.append([start, start + (ev.get("dDurationMs") or 0) / 1000, text])
    return cues


_VTT_TIME = re.compile(r"(\d+:)?(\d{1,2}):(\d{2})[.,](\d{3})\s*-->\s*(\d+:)?(\d{1,2}):(\d{2})[.,](\d{3})")


def _cues_vtt(raw: bytes) -> list:
    def sec(h, m, s, ms):
        return int((h or "0").rstrip(":")) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000

    cues, last = [], ""
    for block in re.split(r"\r?\n\r?\n", raw.decode("utf-8", "replace")):
        lines = block.strip().splitlines()
        tm = next((i for i, l in enumerate(lines) if _VTT_TIME.search(l)), None)
        if tm is None:
            continue
        g = _VTT_TIME.search(lines[tm]).groups()
        text_lines = [html.unescape(re.sub(r"<[^>]+>", "", l)).strip() for l in lines[tm + 1:]]
        # 자동 자막은 앞 줄을 한 번 더 보여 주며 굴러가서, 이미 나온 줄은 빼요.
        text_lines = [l for l in text_lines if l and l != last]
        if not text_lines:
            continue
        last = text_lines[-1]
        cues.append([sec(*g[:4]), sec(*g[4:]), "\n".join(text_lines)])
    return cues


def tidy_cues(cues: list) -> list:
    """겹치는 시간을 다음 줄 시작에 맞추고, 같은 글이 이어지면 하나로 합쳐요."""
    cues = sorted(cues, key=lambda c: c[0])
    out = []
    for c in cues:
        if out and out[-1][2] == c[2] and c[0] - out[-1][1] < 0.5:
            out[-1][1] = max(out[-1][1], c[1])
            continue
        if out and out[-1][1] > c[0] > out[-1][0]:
            out[-1][1] = c[0]
        out.append([round(c[0], 3), round(max(c[1], c[0] + 0.3), 3), c[2]])
    return out


class SubsReq(BaseModel):
    url: str
    track: str = Field(..., max_length=40)


@app.post("/api/subs", dependencies=[Depends(check_token)])
async def subs(req: SubsReq):
    url = check_url(req.url)
    kind, _, code = req.track.partition(":")
    if kind not in ("m", "a") or not code:
        raise HTTPException(400, "자막을 다시 골라 주세요.")

    def run():
        with YoutubeDL({**base_opts(), "skip_download": True}) as ydl:
            data = ydl.extract_info(url, download=False)
            pool = (data.get("subtitles") if kind == "m" else data.get("automatic_captions")) or {}
            fmts = pool.get(code) or []
            fmt = next((f for f in fmts if f.get("ext") == "json3"), None) or next((f for f in fmts if f.get("ext") == "vtt"), None)
            if not fmt or not fmt.get("url"):
                return data, None, None
            host = (urlparse(fmt["url"]).hostname or "").lower()
            if not (host.endswith(".youtube.com") or host == "youtube.com" or host.endswith(".googlevideo.com")):
                return data, None, None
            with ydl.urlopen(fmt["url"]) as r:
                raw = r.read(SUB_MAX_BYTES + 1)
            return data, fmt["ext"], raw

    try:
        data, ext, raw = await asyncio.to_thread(run)
    except DownloadError as e:
        raise HTTPException(422, friendly(e))
    except Exception as e:  # 자막 주소에서 읽다 실패한 경우
        logging.getLogger("toolkit").warning("subtitle fetch failed: %s", str(e)[:300])
        raise HTTPException(502, "자막을 가져오지 못했어요. 잠시 뒤 다시 해 보고, 계속되면 관리자에게 알려 주세요.")
    if raw is None:
        raise HTTPException(404, "이 영상에는 고른 자막이 없어요. 정보를 다시 불러와서 골라 주세요.")
    if len(raw) > SUB_MAX_BYTES:
        raise HTTPException(413, "자막이 너무 길어서 가져올 수 없어요.")
    try:
        cues = tidy_cues(_cues_json3(raw) if ext == "json3" else _cues_vtt(raw))
    except ValueError:
        raise HTTPException(502, "자막을 읽지 못했어요. 다른 자막을 골라 보세요.")
    if not cues:
        raise HTTPException(404, "고른 자막에 글이 없어요. 다른 자막을 골라 보세요.")
    track = next((t for t in sub_tracks(data) if t["id"] == req.track), {"id": req.track, "lang": code, "name": _lang_name(code), "kind": "auto" if kind == "a" else "manual"})
    return {"title": data.get("title"), "id": data.get("id"), "track": track, "cues": cues}


class ExtractReq(BaseModel):
    url: str
    kind: Literal["video", "audio"] = "video"
    height: int = Field(1080, ge=144, le=4320)
    audio_format: Literal["mp3", "m4a", "wav"] = "mp3"
    bitrate: int = Field(192, ge=64, le=320)
    start: Optional[float] = Field(None, ge=0)
    end: Optional[float] = Field(None, ge=0)


# ---------- 받기 작업 ----------
@dataclass
class Job:
    id: str
    owner: Optional[str]
    req: ExtractReq
    work: Path
    state: str = "queued"  # queued → probing → downloading (→ retrying → downloading) → converting → done | error | cancelled
    progress: Optional[float] = None
    part: int = 0
    title: str = ""
    error: str = ""
    path: Optional[Path] = None
    name: str = ""
    created: float = field(default_factory=time.time)
    expires: Optional[float] = None
    cancel: bool = False
    retried: int = 0


JOBS_MAP: dict[str, Job] = {}
_slots = threading.Semaphore(MAX_JOBS)
MEDIA = {"mp4": "video/mp4", "mp3": "audio/mpeg", "m4a": "audio/mp4", "wav": "audio/wav", "webm": "video/webm"}


def do_download(job: Job) -> None:
    """yt-dlp로 받아요. 오래 걸려도 괜찮아요: 페이지는 작업 상태를 따로 물어봐요."""
    req, url = job.req, job.req.url
    seen: dict = {"file": None}

    def on_progress(d):
        if job.cancel:
            raise DownloadCancelled("취소했어요.")
        if d.get("status") == "downloading":
            if d.get("filename") != seen["file"]:
                seen["file"] = d.get("filename")
                job.part += 1
            total = d.get("total_bytes") or d.get("total_bytes_estimate")
            job.state = "downloading"
            job.progress = min(1.0, d.get("downloaded_bytes", 0) / total) if total else None

    def on_post(d):
        if job.cancel:
            raise DownloadCancelled("취소했어요.")
        if d.get("status") == "started":
            job.state, job.progress = "converting", None

    opts = {**base_opts(), "outtmpl": str(job.work / "%(id)s.%(ext)s"), "restrictfilenames": True,
            "progress_hooks": [on_progress], "postprocessor_hooks": [on_post]}
    if req.kind == "video":
        h = req.height
        opts["format"] = f"bv*[height<={h}][ext=mp4]+ba[ext=m4a]/bv*[height<={h}]+ba/b[height<={h}]/b"
        opts["merge_output_format"] = "mp4"
    else:
        opts["format"] = "ba/b"
        pp = {"key": "FFmpegExtractAudio", "preferredcodec": req.audio_format}
        if req.audio_format == "mp3":
            pp["preferredquality"] = str(req.bitrate)
        opts["postprocessors"] = [pp]
    if req.start is not None or req.end is not None:
        opts["download_ranges"] = download_range_func(None, [(req.start or 0, req.end or float("inf"))])
        opts["force_keyframes_at_cuts"] = True
    job.state = "probing"
    with YoutubeDL({**base_opts(), "skip_download": True}) as probe:
        meta = probe.extract_info(url, download=False)
    job.title = meta.get("title") or ""
    if meta.get("is_live"):
        raise ValueError("생방송은 받을 수 없어요.")
    if (meta.get("duration") or 0) > MAX_DURATION:
        raise ValueError(f"{MAX_DURATION // 60}분보다 긴 영상은 받지 않아요.")
    # 유튜브는 받을 때마다 잠깐 쓰는 파일 주소를 주는데, 가끔 그 주소를 바로 403으로 거절해요.
    # 그럴 때는 잠깐 쉬었다가 새 YoutubeDL로 정보를 다시 받아(새 주소) 한 번만 더 받아요.
    for attempt in range(1, RETRY_403 + 2):
        reset_attempt(job, seen)
        try:
            with YoutubeDL(opts) as ydl:
                ydl.extract_info(url, download=True)
            return
        except DownloadError as e:
            if not is_403(e) or job.cancel:
                raise
            if attempt > RETRY_403:
                raise ValueError("유튜브가 연달아 받기를 거절했어요. 몇 분 뒤 다시 받아 주세요. "
                                 "계속 거절되면 관리자에게 알려 주세요.") from e
            job.retried += 1
            job.state, job.progress = "retrying", None
            wait_or_cancel(job, RETRY_WAIT)


def friendly(e: BaseException) -> str:
    """yt-dlp의 영어 오류를 쓰는 사람이 알아들을 한국어로 바꿔요."""
    msg = str(getattr(e, "msg", None) or e)
    low = msg.lower()
    if "private video" in low or "video is private" in low:
        return "비공개 영상이라 받을 수 없어요."
    if "confirm your age" in low or "age-restricted" in low:
        return "연령 제한 영상이라 로그인 없이는 받을 수 없어요."
    if "not a bot" in low:
        return "유튜브가 잠시 받기를 막았어요. 몇 분 뒤 다시 해 보고, 계속되면 관리자에게 알려 주세요."
    if "video unavailable" in low or "has been removed" in low:
        return "볼 수 없는 영상이에요. 지워졌거나, 나라 제한이 걸렸거나, 주소가 틀렸을 수 있어요."
    if "members-only" in low or "join this channel" in low:
        return "채널 회원 전용 영상이라 받을 수 없어요."
    # 모르는 오류는 쓰는 사람에게는 쉬운 말로, 원래 문장은 관리자가 볼 수 있게 서버 기록에 남겨요.
    logging.getLogger("toolkit").warning("yt-dlp error: %s", msg[:500])
    return "유튜브에서 가져오지 못했어요. 잠시 뒤 다시 해 보고, 계속되면 관리자에게 알려 주세요."


def is_403(e: BaseException) -> bool:
    """yt-dlp 오류가 HTTP 403(거절)인지 봐요. 안쪽 예외의 상태 코드와 메시지를 둘 다 확인해요."""
    inner = (getattr(e, "exc_info", None) or (None, None))[1]
    for x in (inner, getattr(inner, "cause", None), getattr(e, "__cause__", None)):
        status = getattr(x, "status", None) or getattr(getattr(x, "response", None), "status", None)
        if status == 403:
            return True
    return bool(re.search(r"HTTP Error 403\b", str(e)))


def reset_attempt(job: Job, seen: dict) -> None:
    """다시 받기 전에 지난번에 받다 만 파일과 진행 상황을 비워요."""
    for p in job.work.iterdir():
        shutil.rmtree(p, ignore_errors=True) if p.is_dir() else p.unlink(missing_ok=True)
    seen["file"] = None
    job.part, job.progress = 0, None


def wait_or_cancel(job: Job, seconds: float) -> None:
    end = time.time() + seconds
    while time.time() < end:
        if job.cancel:
            raise DownloadCancelled("취소했어요.")
        time.sleep(0.2)
    if job.cancel:
        raise DownloadCancelled("취소했어요.")


def run_job(job: Job) -> None:
    with _slots:
        if job.cancel:
            return
        try:
            do_download(job)
            files = [p for p in job.work.iterdir() if p.is_file() and not p.name.endswith((".part", ".ytdl"))]
            if not files:
                raise ValueError("파일을 만들지 못했어요.")
            job.path = max(files, key=lambda p: p.stat().st_size)
            job.name = f"{safe_name(job.title)}{job.path.suffix}"
            job.state, job.progress = "done", 1.0
        except DownloadCancelled:
            job.state = "cancelled"
        except DownloadError as e:
            job.state, job.error = "error", friendly(e)
        except Exception as e:  # noqa: BLE001 - 사용자에게 이유를 보여 줘요
            job.state, job.error = "error", str(e) or "받지 못했어요."
        finally:
            job.expires = time.time() + JOB_TTL
            if job.state != "done":
                shutil.rmtree(job.work, ignore_errors=True)


def remove_job(job: Job) -> None:
    job.cancel = True
    JOBS_MAP.pop(job.id, None)
    shutil.rmtree(job.work, ignore_errors=True)


async def sweep_forever() -> None:
    """다 끝났는데 아무도 안 받은 작업, 받은 지 5분 지난 작업의 파일을 지워요."""
    while True:
        await asyncio.sleep(30)
        now = time.time()
        for j in list(JOBS_MAP.values()):
            if j.expires and j.expires < now:
                remove_job(j)


# ---------- yt-dlp 스스로 최신으로 ----------
# 켜질 때는 start.sh가 올려요. 켜져 있는 동안은 12시간마다 새 판이 있는지 보고, 새 판을 받아 두었으면
# 받기 작업과 문서 변환이 하나도 없을 때 서버를 다시 켜요(Docker가 바로 다시 띄워요). 그때 새 판을 써요.
# 받거나 확인하다 실패하면 아무것도 바꾸지 않고, 쓰던 판으로 계속 돌아요.
UPD = {"checked": None, "pending": "", "error": ""}
_cv_busy = 0


async def update_forever() -> None:
    upd_log = logging.getLogger("toolkit")
    while True:
        await asyncio.sleep(UPDATE_EVERY)
        try:
            out = await asyncio.to_thread(subprocess.run, [sys.executable, str(Path(__file__).with_name("ytdlp_update.py"))],
                                          capture_output=True, text=True, timeout=600)
            r = json.loads((out.stdout.strip().splitlines() or ["{}"])[-1])
        except Exception as e:
            r = {"ok": False, "why": type(e).__name__}
        UPD["checked"] = datetime.now().astimezone().isoformat(timespec="seconds")
        UPD["error"] = "" if r.get("ok") else str(r.get("why", ""))[:200]
        if r.get("changed"):
            UPD["pending"] = r.get("version", "")
            upd_log.warning("yt-dlp %s 받아 둠. 하던 일이 끝나면 다시 켜요.", UPD["pending"])
        elif UPD["error"]:
            upd_log.warning("yt-dlp 새 판 확인 실패, 쓰던 판 그대로: %s", UPD["error"])
        while UPD["pending"]:
            if not JOBS_MAP and _cv_busy == 0:
                upd_log.warning("yt-dlp %s로 바꾸려고 서버를 다시 켜요.", UPD["pending"])
                os.kill(os.getpid(), signal.SIGTERM)
                return
            await asyncio.sleep(60)


def own_job(job_id: str, request: Request) -> Job:
    job = JOBS_MAP.get(job_id)
    # 없는 작업과 남의 작업은 똑같이 '없다'고 답해서, 다른 사람 작업이 있는지도 알 수 없게 해요.
    if not job or (job.owner and job.owner != request.state.user):
        raise HTTPException(404, "작업을 찾을 수 없어요. 시간이 지나 지워졌을 수 있어요.")
    return job


def job_view(job: Job) -> dict:
    queued = [j for j in JOBS_MAP.values() if j.state == "queued" and j.created < job.created]
    return {
        "id": job.id, "state": job.state, "progress": job.progress, "part": job.part,
        "title": job.title, "error": job.error, "name": job.name, "retried": job.retried,
        "size": job.path.stat().st_size if job.path and job.path.exists() else None,
        "ahead": len(queued) if job.state == "queued" else 0,
    }


# ---------- 의견 보내기 ----------
# 팀원이 화면에서 남긴 의견을 이 서버의 FEEDBACK_DIR/feedback.jsonl에만 쌓아요. 읽는 API는 일부러 만들지 않았어요.
# 누가 보냈는지는 남기지 않아요: 이메일, IP, 브라우저 정보, 시각 없이 글, 날짜, 화면 이름만 남겨요.
#  - 이 요청은 접속 기록(access.log)에도 쓰지 않아요.
#  - 같은 날 의견은 들어온 순서가 아니라 섞인 자리에 넣어서, 순서로 보낸 사람을 짐작하기 어렵게 해요.
#  - 너무 자주 보내는 것만 막으려고 이메일(없으면 IP)을 메모리에서 한 시간 동안만 세고, 어디에도 쓰지 않아요.
class FeedbackReq(BaseModel):
    text: str = Field(..., max_length=20000)
    page: str = Field("", max_length=80)


_fb_lock = threading.Lock()
_fb_hits: dict[str, list[float]] = {}
_CTRL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


@app.post("/api/feedback", status_code=201, dependencies=[Depends(check_token)])
def send_feedback(req: FeedbackReq, request: Request):
    if not FEEDBACK_DIR:
        raise HTTPException(503, "이 서버는 의견을 받도록 설정되지 않았어요. 관리자에게 알려 주세요.")
    text = _CTRL.sub("", req.text.replace("\r\n", "\n")).strip()
    if len(text) < 2:
        raise HTTPException(400, "의견을 두 글자 이상 적어 주세요.")
    if len(text) > FEEDBACK_MAX:
        raise HTTPException(400, f"의견은 {FEEDBACK_MAX}자까지 보낼 수 있어요. 지금은 {len(text)}자예요.")
    # 어느 화면에서 보냈는지만 남겨요(#pdf-merge 같은 화면 이름). 그 밖의 값은 버려요.
    page = req.page if re.fullmatch(r"#?[a-z0-9-]{0,40}", req.page or "") else ""
    key = request.state.user or f"ip:{getattr(request.state, 'ip', '-')}"
    now = time.time()
    with _fb_lock:
        for k in [k for k, v in _fb_hits.items() if not v or now - v[-1] > 3600]:
            _fb_hits.pop(k, None)
        hits = [t for t in _fb_hits.get(key, []) if now - t < 3600]
        if len(hits) >= FEEDBACK_PER_HOUR:
            raise HTTPException(429, "의견을 짧은 사이에 많이 보내셨어요. 한 시간쯤 뒤에 다시 보내 주세요.")
        day = datetime.now().astimezone().date().isoformat()
        line = json.dumps({"date": day, "page": page, "text": text}, ensure_ascii=False)
        f = Path(FEEDBACK_DIR) / "feedback.jsonl"
        try:
            f.parent.mkdir(parents=True, exist_ok=True)
            rows = f.read_text(encoding="utf-8").splitlines() if f.exists() else []
            # 오늘 의견들 사이의 아무 자리에 넣어요(앞날 의견은 그대로 둬요).
            first = next((i for i, r in enumerate(rows) if r.startswith('{"date": "' + day + '"')), len(rows))
            rows.insert(first + secrets.randbelow(len(rows) - first + 1), line)
            # 같은 파일에 다시 써요(새 파일로 바꾸면 폴더의 수정 시각이 바뀌어요). 파일의 수정 시각은 그날 0시로 맞춰요.
            with open(f, "w", encoding="utf-8") as fh:
                fh.write("\n".join(rows) + "\n")
            midnight = datetime.combine(datetime.now().astimezone().date(), datetime.min.time()).astimezone().timestamp()
            os.utime(f, (midnight, midnight))
        except OSError:
            raise HTTPException(500, "의견을 저장하지 못했어요. 관리자에게 알려 주세요.")
        hits.append(now)
        _fb_hits[key] = hits
    return {"ok": True}


@app.post("/api/jobs", status_code=202, dependencies=[Depends(check_token)])
async def start_job(req: ExtractReq, request: Request):
    req.url = check_url(req.url)
    if req.start is not None and req.end is not None and req.end <= req.start:
        raise HTTPException(400, "끝 시간이 시작 시간보다 뒤여야 해요.")
    if sum(1 for j in JOBS_MAP.values() if j.state not in ("done", "error", "cancelled")) >= MAX_QUEUE:
        raise HTTPException(429, "기다리는 작업이 너무 많아요. 잠시 뒤 다시 해 주세요.")
    jid = secrets.token_urlsafe(24)
    job = Job(id=jid, owner=request.state.user, req=req, work=Path(tempfile.mkdtemp(prefix="job_", dir=WORK_ROOT)))
    JOBS_MAP[jid] = job
    asyncio.get_running_loop().run_in_executor(None, run_job, job)
    return job_view(job)


@app.get("/api/jobs/{job_id}", dependencies=[Depends(check_token)])
def job_status(job_id: str, request: Request):
    return job_view(own_job(job_id, request))


@app.get("/api/jobs/{job_id}/file", dependencies=[Depends(check_token)])
def job_file(job_id: str, request: Request):
    job = own_job(job_id, request)
    if job.state != "done" or not job.path or not job.path.exists():
        raise HTTPException(409, "아직 파일이 준비되지 않았어요.")
    job.expires = min(job.expires or 1e18, time.time() + FETCHED_TTL)
    ext = job.path.suffix.lstrip(".")
    return FileResponse(job.path, media_type=MEDIA.get(ext, "application/octet-stream"), headers={
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(job.name)}",
        "X-File-Name": quote(job.name),
        "Cache-Control": "no-store",
    })


@app.delete("/api/jobs/{job_id}", dependencies=[Depends(check_token)])
def job_cancel(job_id: str, request: Request):
    remove_job(own_job(job_id, request))
    return {"ok": True}


# 툴킷 페이지 파일만 골라서 내려줘요. 폴더 전체를 열면 .git 같은 파일까지 보이게 돼요.
WEB_FILES = {"index.html", "styles.css", "app.js", "pii.js", "pdfops.js", "tools.js", "more.js", "clip.js", "ocr.js", "convert.js", "compare.js", "table.js", "hwpx.js", "pdfwork.js", "pdfmu.js", "sign.js", "seal.js", "favicon.svg", "favicon-32.png", "apple-touch-icon.png"}
# 배포하면 페이지(HTML)와 모양(css)·동작(js)이 늘 같은 판으로 맞아야 해요.
# Cloudflare와 브라우저는 css·js를 따로 오래 보관해서, 새 HTML에 옛 css·js가 섞이면 화면이 깨져요.
# 그래서 HTML이 부르는 css·js 주소에 파일 내용으로 만든 판 번호(?v=)를 붙여 내려주고,
# 판 번호가 맞는 요청만 오래 보관하게 해요. HTML과 판 번호 없는 요청은 매번 서버에 확인하게 해요.
NO_CACHE = {"Cache-Control": "no-cache"}
KEEP = {"Cache-Control": "public, max-age=31536000, immutable"}
if WEB_DIR and Path(WEB_DIR).is_dir():
    web = Path(WEB_DIR).resolve()
    _page: dict = {"key": None, "html": "", "ver": {}, "csp": ""}
    # 보안 정책(CSP): 페이지는 이 서버에서 받은 것만 실행하고, 이 서버에만 데이터를 보낼 수 있어요.
    # 라이브러리와 글꼴은 모두 vendor/에 있어서 바깥 주소가 필요 없어요. TOOLKIT_CSP=off로 끌 수 있어요.
    CSP_ON = os.environ.get("TOOLKIT_CSP", "on").strip().lower() not in ("off", "0", "false", "no")

    def csp_for(html: str) -> str:
        # 페이지 안에 직접 적힌 스크립트는 내용의 지문(sha256)으로 허락해요. 내용이 바뀌면 지문도 다시 만들어요.
        hashes = " ".join(f"'sha256-{base64.b64encode(hashlib.sha256(m.encode()).digest()).decode()}'"
                          for m in re.findall(r"<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)</script>", html))
        return "; ".join([
            "default-src 'self'",
            f"script-src 'self' 'wasm-unsafe-eval' {hashes}".strip(),
            "style-src 'self' 'unsafe-inline'",
            # 유튜브 받기에서 영상 미리보기 그림만 유튜브 그림 서버에서 받아요.
            "img-src 'self' data: blob: https://i.ytimg.com https://*.ytimg.com",
            "font-src 'self' data:",
            "media-src 'self' blob:",
            "worker-src 'self' blob:",
            "connect-src 'self' blob: data:",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'self'",
        ])

    def web_page() -> tuple[str, dict]:
        """index.html의 css·js·아이콘 주소에 판 번호를 붙여요. 파일이 바뀌면(배포) 다시 만들어요."""
        files = sorted(n for n in WEB_FILES if (web / n).is_file())
        key = tuple((n, (web / n).stat().st_mtime_ns, (web / n).stat().st_size) for n in files)
        if key != _page["key"]:
            ver = {n: hashlib.sha256((web / n).read_bytes()).hexdigest()[:10] for n in files if n != "index.html"}
            html = (web / "index.html").read_text(encoding="utf-8")
            for n, v in ver.items():
                html = re.sub(r'((?:href|src)=")' + re.escape(n) + r'(")', lambda m, n=n, v=v: f"{m.group(1)}{n}?v={v}{m.group(2)}", html)
            ver["index.html"] = hashlib.sha256(html.encode()).hexdigest()[:10]
            _page.update(key=key, html=html, ver=ver, csp=csp_for(html))
        return _page["html"], _page["ver"]

    def unchanged(request: Request, tag: str) -> bool:
        """브라우저가 가진 판과 같으면 본문 없이 304로 답해요. 매번 확인해도 가볍게요."""
        # Cloudflare가 압축하면서 W/"..." 꼴로 바꿔 보낼 수 있어서 앞의 W/는 떼고 비교해요.
        return tag in [t.strip().removeprefix("W/") for t in request.headers.get("if-none-match", "").split(",")]

    @app.get("/", include_in_schema=False)
    def page_index(request: Request):
        html, ver = web_page()
        tag = f'"{ver["index.html"]}"'
        sec = {"Content-Security-Policy": _page["csp"]} if CSP_ON else {}
        if unchanged(request, tag):
            return Response(status_code=304, headers={**NO_CACHE, **sec, "ETag": tag})
        return HTMLResponse(html, headers={**NO_CACHE, **sec, "ETag": tag})

    # PDF 엔진(MuPDF) 같은 큰 파일은 판 번호가 붙은 폴더에 있어요. 판이 바뀌면 주소가 바뀌어서 오래 보관해도 돼요.
    VENDOR = {"mupdf-1.28.6": {"mupdf.js", "mupdf-wasm.js", "mupdf-wasm.wasm", "LICENSE"},
              "mediabunny-1.66.8": {"mediabunny.min.mjs", "LICENSE"},
              "gifenc-1.0.3": {"gifenc.esm.js", "LICENSE"},
              "tesseract.js-7.0.0": {"tesseract.min.js", "worker.min.js", "LICENSE"},
              "tesseract.js-core-7.0.0": {"tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js", "LICENSE"},
              "tessdata-4.0.0_best_int": {"kor.traineddata.gz", "eng.traineddata.gz", "LICENSE"},
              "pdfjs-3.11.174": {"pdf.min.js", "pdf.worker.min.js", "LICENSE"},
              "pdf-lib-1.17.1": {"pdf-lib.min.js", "LICENSE"},
              "qrcode-generator-1.4.4": {"qrcode.js", "LICENSE"}}
    # PDF.js가 한글처럼 글꼴이 박히지 않은 PDF를 그릴 때 쓰는 글자 지도(CMap)와 기본 글꼴. 폴더 안 파일을 모두 내줘요.
    # Pretendard 글꼴은 글자 묶음마다 파일이 나뉘어 있어서(필요한 묶음만 받아요) 폴더 안 파일을 모두 내줘요.
    for pkg in ("pdfjs-cmaps-3.11.174", "pdfjs-fonts-3.11.174", "pretendard-1.3.9", "nanum-myeongjo-5.2.8", "song-myung-5.3.2", "yeon-sung-5.3.1",
                "nanum-pen-script-5.3.1", "nanum-brush-script-5.3.1", "east-sea-dokdo-5.3.1", "gaegu-5.3.1"):
        d = web / "vendor" / pkg
        VENDOR[pkg] = {f.name for f in d.iterdir() if f.is_file()} if d.is_dir() else set()
    VTYPE = {".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".wasm": "application/wasm", ".gz": "application/octet-stream",
             ".bcmap": "application/octet-stream", ".pfb": "application/octet-stream", ".ttf": "font/ttf",
             ".woff2": "font/woff2", ".css": "text/css; charset=utf-8"}

    @app.get("/vendor/{pkg}/{name}", include_in_schema=False)
    def vendor_file(request: Request, pkg: str, name: str):
        f = web / "vendor" / pkg / name
        if name not in VENDOR.get(pkg, ()) or not f.is_file():
            raise HTTPException(404, "없는 파일이에요.")
        st = f.stat()
        tag = f'"{st.st_size:x}-{int(st.st_mtime):x}"'
        if unchanged(request, tag):
            return Response(status_code=304, headers={**KEEP, "ETag": tag})
        return FileResponse(f, media_type=VTYPE.get(f.suffix, "text/plain; charset=utf-8"), headers={**KEEP, "ETag": tag})

    @app.get("/{name}", include_in_schema=False)
    def page_file(request: Request, name: str, v: str | None = Query(None, max_length=40)):
        if name not in WEB_FILES or not (web / name).is_file():
            raise HTTPException(404, "없는 파일이에요.")
        if name == "index.html":
            return page_index(request)
        current = web_page()[1].get(name, "")
        tag, cache = f'"{current}"', (KEEP if v and v == current else NO_CACHE)
        if unchanged(request, tag):
            return Response(status_code=304, headers={**cache, "ETag": tag})
        media = "text/javascript; charset=utf-8" if name.endswith(".js") else None
        return FileResponse(web / name, media_type=media, headers={**cache, "ETag": tag})
