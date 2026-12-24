"""팀 유틸 툴킷 - 유튜브 추출 서버.

연구·분석용 사내 전용 서버예요. yt-dlp로 받고 ffmpeg로 변환해서 파일을 돌려줘요.
외부에 공개하지 말고 사내망이나 VPN 안에서만 띄워 주세요.

실행:
    pip install -r requirements.txt   # ffmpeg와 deno는 따로 설치
    TOOLKIT_TOKEN=팀에서-정한-값 WEB_DIR=.. uvicorn app:app --host 0.0.0.0 --port 8787

준비물:
    ffmpeg   MP3·M4A·WAV 변환과 영상·소리 합치기에 써요.
    deno     yt-dlp가 유튜브를 받을 때 쓰는 자바스크립트 실행기예요. 2025년 11월부터 없으면
             유튜브 받기가 일부 막혀요. Docker 이미지에는 들어 있어요.

환경 변수:
    TOOLKIT_TOKEN      비워 두면 토큰 없이 열려요. 값을 넣으면 X-Toolkit-Token 헤더가 같아야 해요.
    ALLOWED_ORIGINS    다른 주소에 둔 툴킷 페이지에서 부를 때 허용할 주소, 쉼표로 구분.
    MAX_DURATION_MIN   이보다 긴 영상은 거절해요. 기본 180분.
    MAX_JOBS           동시에 처리할 작업 수. 기본 2.
    WEB_DIR            툴킷 페이지 파일(index.html 등)이 있는 폴더. 있으면 같은 주소에서 페이지도 내려줘요.
"""
from __future__ import annotations

import asyncio
import os
import re
import shutil
import tempfile
import unicodedata
from pathlib import Path
from typing import Literal, Optional
from urllib.parse import quote, urlparse

from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from yt_dlp import YoutubeDL
from yt_dlp.utils import DownloadError, download_range_func

TOKEN = os.getenv("TOOLKIT_TOKEN", "")
ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]
MAX_DURATION = int(os.getenv("MAX_DURATION_MIN", "180")) * 60
JOBS = asyncio.Semaphore(int(os.getenv("MAX_JOBS", "2")))
WEB_DIR = os.getenv("WEB_DIR", "")
YT_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be", "www.youtu.be"}

app = FastAPI(title="팀 유틸 툴킷 - 유튜브 추출", docs_url=None, redoc_url=None)
if ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ORIGINS,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-Toolkit-Token"],
        expose_headers=["Content-Disposition", "X-File-Name"],
    )


def check_token(x_toolkit_token: Optional[str] = Header(default=None)) -> None:
    if TOKEN and x_toolkit_token != TOKEN:
        raise HTTPException(401, "토큰이 맞지 않아요.")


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
def health():
    from yt_dlp.version import __version__

    return {
        "ok": True,
        "yt_dlp": __version__,
        "ffmpeg": bool(shutil.which("ffmpeg")),
        "deno": bool(shutil.which("deno")),
        "token": bool(TOKEN),
    }


@app.get("/api/info", dependencies=[Depends(check_token)])
async def info(url: str = Query(...)):
    url = check_url(url)

    def run():
        with YoutubeDL({**base_opts(), "skip_download": True}) as ydl:
            return ydl.extract_info(url, download=False)

    try:
        data = await asyncio.to_thread(run)
    except DownloadError as e:
        raise HTTPException(422, f"영상 정보를 가져오지 못했어요: {e.msg if hasattr(e, 'msg') else e}")
    heights = sorted({f.get("height") for f in data.get("formats", []) if f.get("height") and f.get("vcodec") != "none"}, reverse=True)
    return {
        "id": data.get("id"),
        "title": data.get("title"),
        "channel": data.get("channel") or data.get("uploader"),
        "duration": data.get("duration"),
        "thumbnail": data.get("thumbnail"),
        "heights": heights,
        "live": bool(data.get("is_live")),
    }


class ExtractReq(BaseModel):
    url: str
    kind: Literal["video", "audio"] = "video"
    height: int = Field(1080, ge=144, le=4320)
    audio_format: Literal["mp3", "m4a", "wav"] = "mp3"
    bitrate: int = Field(192, ge=64, le=320)
    start: Optional[float] = Field(None, ge=0)
    end: Optional[float] = Field(None, ge=0)


@app.post("/api/extract", dependencies=[Depends(check_token)])
async def extract(req: ExtractReq, bg: BackgroundTasks):
    url = check_url(req.url)
    if req.start is not None and req.end is not None and req.end <= req.start:
        raise HTTPException(400, "끝 시간이 시작 시간보다 뒤여야 해요.")

    work = Path(tempfile.mkdtemp(prefix="ytk_"))
    bg.add_task(shutil.rmtree, work, ignore_errors=True)

    def run():
        opts = {**base_opts(), "outtmpl": str(work / "%(id)s.%(ext)s"), "restrictfilenames": True}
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
        with YoutubeDL({**base_opts(), "skip_download": True}) as probe:
            meta = probe.extract_info(url, download=False)
        if meta.get("is_live"):
            raise HTTPException(400, "생방송은 받을 수 없어요.")
        if (meta.get("duration") or 0) > MAX_DURATION:
            raise HTTPException(400, f"{MAX_DURATION // 60}분보다 긴 영상은 받지 않아요.")
        with YoutubeDL(opts) as ydl:
            ydl.extract_info(url, download=True)
        files = [p for p in work.iterdir() if p.is_file() and not p.name.endswith((".part", ".ytdl"))]
        if not files:
            raise HTTPException(500, "파일을 만들지 못했어요.")
        return meta, max(files, key=lambda p: p.stat().st_size)

    async with JOBS:
        try:
            meta, path = await asyncio.to_thread(run)
        except DownloadError as e:
            raise HTTPException(422, f"받지 못했어요: {e}")

    ext = path.suffix.lstrip(".")
    name = f"{safe_name(meta.get('title'))}.{ext}"
    media = {"mp4": "video/mp4", "mp3": "audio/mpeg", "m4a": "audio/mp4", "wav": "audio/wav", "webm": "video/webm"}.get(ext, "application/octet-stream")
    return FileResponse(
        path,
        media_type=media,
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}",
            "X-File-Name": quote(name),
        },
    )


# 툴킷 페이지 파일만 골라서 내려줘요. 폴더 전체를 열면 .git 같은 파일까지 보이게 돼요.
WEB_FILES = {"index.html", "styles.css", "app.js", "pdfops.js", "tools.js"}
if WEB_DIR and Path(WEB_DIR).is_dir():
    web = Path(WEB_DIR).resolve()

    @app.get("/", include_in_schema=False)
    def page_index():
        return FileResponse(web / "index.html")

    @app.get("/{name}", include_in_schema=False)
    def page_file(name: str):
        if name not in WEB_FILES or not (web / name).is_file():
            raise HTTPException(404, "없는 파일이에요.")
        return FileResponse(web / name)
