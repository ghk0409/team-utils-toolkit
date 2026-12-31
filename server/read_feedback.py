#!/usr/bin/env python3
"""팀원이 툴킷 화면에서 보낸 의견을 읽어요. 서버 컴퓨터(맥미니)에서만 읽을 수 있어요.

    python3 server/read_feedback.py            # 최근 30개
    python3 server/read_feedback.py --all      # 전부
    python3 server/read_feedback.py --since 2026-12-31

의견은 server/logs/feedback.jsonl에 한 줄씩 쌓여요(FEEDBACK_DIR을 바꿨다면 --file로 알려 주세요).
누가 보냈는지는 남기지 않아요. 날짜, 화면 이름, 글만 있어요. 같은 날 의견의 순서는 들어온 순서가 아니에요.
"""
import argparse
import json
import sys
from pathlib import Path

ap = argparse.ArgumentParser(description="툴킷 의견 읽기")
ap.add_argument("--file", default=str(Path(__file__).resolve().parent / "logs" / "feedback.jsonl"))
ap.add_argument("--all", action="store_true", help="전부 보여 줘요")
ap.add_argument("-n", type=int, default=30, help="최근 몇 개를 볼지 (기본 30)")
ap.add_argument("--since", default="", help="이 날짜(YYYY-MM-DD)부터")
a = ap.parse_args()

f = Path(a.file)
if not f.exists():
    print(f"아직 받은 의견이 없어요. ({f})")
    sys.exit(0)
rows = []
for i, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
    if not line.strip():
        continue
    try:
        rows.append(json.loads(line))
    except ValueError:
        print(f"[{i}번째 줄을 읽지 못했어요]", file=sys.stderr)
if a.since:
    rows = [r for r in rows if r.get("date", "") >= a.since]
shown = rows if a.all else rows[-a.n:]
for r in shown:
    page = f"  화면 {r['page']}" if r.get("page") else ""
    print(f"── {r.get('date', '')}{page}")
    print(r.get("text", ""))
    print()
print(f"모두 {len(rows)}개 중 {len(shown)}개를 보여 드렸어요.")
