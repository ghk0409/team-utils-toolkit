#!/usr/bin/env python3
"""배포 파일 점검: 페이지와 스크립트가 부르는 파일이 서버 이미지와 서버 목록에 모두 들어 있는지 봐요.

- index.html이 부르는 파일과 스크립트가 부르는 루트의 .js 파일 → server/app.py의 WEB_FILES에 있어야 해요.
- 스크립트가 부르는 vendor/ 파일과 폴더 → server/app.py의 VENDOR가 내줘야 해요.
- 위 파일 모두 → server/Dockerfile의 COPY가 이미지에 넣어야 해요.

다른 라이브러리 없이 python3만으로 돌아요. 문제가 있으면 무엇이 빠졌는지 적고 1로 끝나요.
    python3 tools/check_files.py
"""
import ast, fnmatch, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rel = lambda *p: os.path.join(ROOT, *p)
read = lambda p: open(rel(p), encoding='utf-8').read()
problems = []

# --- 서버 목록(WEB_FILES, VENDOR) ---
tree = ast.parse(read('server/app.py'))
web_files, vendor, vendor_all = set(), {}, set()
for node in ast.walk(tree):
    if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
        name = node.targets[0].id
        if name == 'WEB_FILES':
            web_files = set(ast.literal_eval(node.value))
        elif name == 'VENDOR':
            vendor = {k: set(v) for k, v in ast.literal_eval(node.value).items()}
    # for pkg in ("a", "b"): VENDOR[pkg] = 폴더 안 파일 모두
    if isinstance(node, ast.For) and isinstance(node.iter, (ast.Tuple, ast.List)):
        if any(isinstance(n, ast.Subscript) and isinstance(n.value, ast.Name) and n.value.id == 'VENDOR' for n in ast.walk(node)):
            vendor_all |= {ast.literal_eval(e) for e in node.iter.elts}

def served_vendor(path):  # path: vendor/pkg/name
    _, pkg, name = path.split('/', 2)
    return pkg in vendor_all or name in vendor.get(pkg, set())

# --- 이미지에 들어가는 파일(Dockerfile COPY) ---
copies = []
for line in read('server/Dockerfile').splitlines():
    m = re.match(r'\s*COPY\s+(?!--from)(.+)$', line)
    if not m:
        continue
    parts = m.group(1).split()
    srcs, dest = parts[:-1], parts[-1]
    if dest.startswith('./web') or dest.startswith('web') or dest.startswith('/app/web'):
        copies += srcs

def in_image(path):
    for s in copies:
        s = s.rstrip('/')
        if fnmatch.fnmatch(path, s) or path == s or path.startswith(s + '/'):
            return True
    return False

# --- 페이지와 스크립트가 부르는 파일 ---
need_web, need_vendor = set(), set()
html = read('index.html')
for ref in re.findall(r'''(?:src|href)=["']([^"'#?]+)''', html):
    if re.match(r'^(https?:|data:|mailto:|//)', ref) or ref.startswith('vendor/'):
        continue
    if os.path.isfile(rel(ref)):
        need_web.add(ref)
    elif '.' in os.path.basename(ref):
        problems.append(f'index.html이 부르는 {ref} 파일이 저장소에 없어요')
roots = {f for f in os.listdir(ROOT) if f.endswith('.js')}
for js in sorted(roots | {'index.html'}):
    src = read(js)
    for f in roots:
        if f != js and re.search(r'''['"`/]''' + re.escape(f) + r'''['"`?]''', src):
            need_web.add(f)
    for ref in re.findall(r'''vendor/[\w.\-]+/[\w.\-]*''', src):
        pkg_dir = rel(*ref.split('/')[:2])
        if not os.path.isdir(pkg_dir):
            problems.append(f'{js}이(가) 부르는 {ref} 폴더가 저장소에 없어요'); continue
        name = ref.split('/', 2)[2]
        if name:  # 파일 하나
            if not os.path.isfile(rel(ref)):
                problems.append(f'{js}이(가) 부르는 {ref} 파일이 저장소에 없어요')
            need_vendor.add(ref)
        # 패키지 폴더의 파일은 서로 부르기도 해서(wasm, worker, 글자 지도), 그 폴더의 파일을 모두 내줘야 해요.
        for f in os.listdir(pkg_dir):
            if os.path.isfile(os.path.join(pkg_dir, f)) and not f.startswith('.'):
                need_vendor.add('vendor/' + ref.split('/')[1] + '/' + f)

for f in sorted(need_web):
    if f not in web_files:
        problems.append(f'{f}: server/app.py의 WEB_FILES에 없어요')
    if not in_image(f):
        problems.append(f'{f}: server/Dockerfile이 이미지에 넣지 않아요')
for f in sorted(web_files):
    if not os.path.isfile(rel(f)):
        problems.append(f'WEB_FILES의 {f} 파일이 저장소에 없어요')
for f in sorted(need_vendor):
    if not served_vendor(f):
        problems.append(f'{f}: server/app.py의 VENDOR가 내주지 않아요')
    if not in_image(f):
        problems.append(f'{f}: server/Dockerfile이 이미지에 넣지 않아요')

if problems:
    print('배포 파일 점검: 문제 %d개' % len(problems))
    for p in problems:
        print(' -', p)
    sys.exit(1)
print(f'배포 파일 점검 통과: 웹 파일 {len(need_web)}개, vendor 파일 {len(need_vendor)}개')
