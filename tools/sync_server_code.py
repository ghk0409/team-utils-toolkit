"""server/app.py 내용을 index.html의 '서버 코드 전체 보기'에 다시 넣어요.

    python3 tools/sync_server_code.py
"""
import html
import pathlib
import re

root = pathlib.Path(__file__).resolve().parent.parent
page = root / "index.html"
code = html.escape((root / "server" / "app.py").read_text(encoding="utf-8"), quote=False)
text = page.read_text(encoding="utf-8")
new, n = re.subn(r'(<pre id="srcApp">)(.*?)(</pre>)', lambda m: m.group(1) + code + m.group(3), text, flags=re.S)
if n != 1:
    raise SystemExit('index.html에서 <pre id="srcApp">를 찾지 못했어요.')
page.write_text(new, encoding="utf-8")
print("index.html을 server/app.py와 맞췄어요.")
