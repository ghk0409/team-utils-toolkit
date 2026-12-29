"""yt-dlp를 스스로 최신으로 올려요 (Docker 안에서만 써요).

이미지를 지을 때 넣은 yt-dlp는 Docker 빌드 캐시 때문에 다시 지어도 옛 판에 머물 수 있어요.
그래서 서버가 켜질 때와 하루 두 번, PyPI에 새 판이 있는지 보고 따로 된 폴더에 받아 둬요.

- 새 판은 /app/ytdlp/<판> 폴더에 yt-dlp와 yt-dlp-ejs만 받아요(다른 패키지는 이미지 것을 그대로 써요).
- 받은 판이 제대로 불러와지는지(import, 판 번호) 따로 된 파이썬으로 확인한 뒤에만 current로 바꿔요.
- 받기나 확인이 실패하면 아무것도 바꾸지 않아요. 쓰던 판(또는 이미지에 든 판)이 그대로 쓰여요.
- 돌고 있는 서버는 켜질 때 고른 폴더를 계속 써요. 새 판은 다음에 켜질 때부터 써요.

    python ytdlp_update.py          새 판이 있으면 받아서 current로 바꿔요. 결과를 한 줄 JSON으로 알려요.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(os.getenv("YTDLP_DIR", "/app/ytdlp"))
CURRENT = ROOT / "current"
TIMEOUT = int(os.getenv("YTDLP_UPDATE_TIMEOUT", "240"))
PYPI = os.getenv("YTDLP_PYPI_JSON", "https://pypi.org/pypi/yt-dlp/json")


def version_in(path: Path | None) -> str:
    """그 폴더(없으면 이미지에 든 판)의 yt-dlp 판 번호. 불러오지 못하면 빈 문자열."""
    env = {k: v for k, v in os.environ.items() if k != "PYTHONPATH"}
    if path:
        env["PYTHONPATH"] = str(path)
    code = "import yt_dlp, yt_dlp_ejs; from yt_dlp.version import __version__ as v; print(v)"
    try:
        r = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, timeout=60, env=env, cwd="/")
    except Exception:
        return ""
    return r.stdout.strip() if r.returncode == 0 else ""


def vkey(v: str) -> tuple:
    """2026.12.6과 2026.12.06을 같은 판으로 보게 숫자로 바꿔요."""
    try:
        return tuple(int(x) for x in v.split("."))
    except ValueError:
        return ()


def latest_on_pypi() -> str:
    with urllib.request.urlopen(PYPI, timeout=20) as r:
        return json.load(r)["info"]["version"]


def in_use() -> str:
    """지금 쓰는 판: current가 가리키는 폴더, 없으면 이미지에 든 판."""
    if CURRENT.exists():
        v = version_in(CURRENT.resolve())
        if v:
            return v
    return version_in(None)


def prune(keep: set[Path]) -> None:
    # 받아 둔 판은 최근 두 개와 지금 쓰는 판만 남겨요.
    dirs = sorted((d for d in ROOT.iterdir() if d.is_dir() and not d.is_symlink() and not d.name.startswith(".")),
                  key=lambda d: d.stat().st_mtime, reverse=True)
    for d in dirs[2:]:
        if d.resolve() not in keep:
            shutil.rmtree(d, ignore_errors=True)


def update() -> dict:
    ROOT.mkdir(parents=True, exist_ok=True)
    before = in_use()
    try:
        latest = latest_on_pypi()
    except Exception as e:
        return {"ok": False, "changed": False, "version": before, "why": f"PyPI에 닿지 못했어요: {type(e).__name__}"}
    if before and vkey(latest) <= vkey(before):
        return {"ok": True, "changed": False, "version": before}
    tmp = Path(tempfile.mkdtemp(prefix=".new-", dir=ROOT))
    try:
        r = subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check",
                            "--no-cache-dir", "--no-deps", "--target", str(tmp), f"yt-dlp=={latest}", "yt-dlp-ejs"],
                           capture_output=True, text=True, timeout=TIMEOUT)
        if r.returncode != 0:
            raise RuntimeError("pip: " + (r.stderr.strip().splitlines() or ["실패"])[-1][:200])
        got = version_in(tmp)
        if not got or vkey(got) != vkey(latest):
            raise RuntimeError(f"받은 판을 불러오지 못했어요 ({got or '불러오기 실패'})")
        dest = ROOT / got
        if dest.exists():
            shutil.rmtree(dest)
        tmp.chmod(0o755)
        tmp.rename(dest)
        link = ROOT / ".current.tmp"
        if link.is_symlink() or link.exists():
            link.unlink()
        link.symlink_to(dest.name)
        os.replace(link, CURRENT)  # 바꾸는 순간에도 current가 비지 않게 한 번에 바꿔요
        prune({dest.resolve(), Path(os.getenv("YTDLP_IN_USE", "/nonexistent")).resolve()})
        return {"ok": True, "changed": True, "version": got, "was": before}
    except Exception as e:
        return {"ok": False, "changed": False, "version": before, "why": str(e) or type(e).__name__}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    print(json.dumps(update(), ensure_ascii=False), flush=True)
