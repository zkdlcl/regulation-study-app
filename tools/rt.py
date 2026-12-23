"""변경 범위 테스트 실행기.

바뀐 파일(git diff HEAD + 새 파일)에서 관련 브라우저 테스트만 골라 빌드 → 병렬 실행한다.
공통 스모크(tests/smoke-test.mjs)는 앱 소스가 바뀌면 항상 함께 돈다.

  python -X utf8 tools/rt.py              # 변경 범위만 (보통 30초~1분)
  python -X utf8 tools/rt.py --list       # 고를 테스트만 보여 주고 끝
  python -X utf8 tools/rt.py ux8.js       # 이 파일을 바꾼 것으로 보고 고른다
  python -X utf8 tools/rt.py tests/law-test.mjs   # 테스트를 직접 지정
  python -X utf8 tools/rt.py --all        # 전체 회귀(약 10분, 요청이 있을 때만)

동결(FROZEN) 테스트는 자동 선택·--all 에서 빠지고 직접 지정할 때만 돈다.
"""
import argparse, os, re, shutil, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TESTS = ROOT / 'tests'
URL = 'http://localhost:8765/index.html'
SMOKE = 'smoke-test.mjs'
# 더 손볼 일 없는 기능: 자동으로 돌리지 않는다(2026-11-29 사용자 결정, TTS)
FROZEN = {'tts-test.mjs', 'tts-progress-test.mjs'}
# 느린 통합 테스트(73초): 식별자 겹침만으로는 고르지 않는다. 규칙·같은 이름·직접 지정으로만
BROAD = {'law-test.mjs'}
COMMON_LIMIT = 6   # 이보다 많은 테스트가 쓰는 식별자(showTab 등)는 연결 근거로 쓰지 않는다

# js 가 아닌 파일 → 테스트 (앞에서부터 맞는 규칙 모두 적용)
RULES = [
    (r'^kb/study/', ['st*-test.mjs', 'study-*test.mjs', 'weak*-test.mjs']),
    (r'^kb/진행/|^kb/.*\.md$', []),
    (r'^kb/', ['kb-test.mjs']),
    (r'^ui7\.', ['ui7-test.mjs']),
    (r'^(regs|convert_regs|make_cards)', ['law-test.mjs', 'card-test.mjs']),
    (r'^(base/|build_artifact\.py|site/data/)', []),   # 스모크만 (광범위 변경이면 --all 권장)
]
APP = re.compile(r'^([^/]+\.(?:js|css)|base/|build_artifact\.py|kb/(?!진행/)(?!.*\.md$)|regs|convert_regs|make_cards|site/data/)')

CHROME_CANDIDATES = (
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
)


def find_chrome():
    """CHROME_PATH 환경변수 → PATH 탐색 → 플랫폼 기본 경로 순으로 Chrome 실행 파일을 찾는다."""
    env_path = os.environ.get('CHROME_PATH')
    if env_path:
        return env_path
    for name in ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'):
        found = shutil.which(name)
        if found:
            return found
    for cand in CHROME_CANDIDATES:
        if Path(cand).is_file():
            return cand
    return None


def git_changed():
    out = subprocess.run(['git', '-c', 'core.quotepath=false', 'diff', 'HEAD', '--name-only'], cwd=ROOT, capture_output=True, text=True, encoding='utf8').stdout
    new = subprocess.run(['git', '-c', 'core.quotepath=false', 'ls-files', '-o', '--exclude-standard'], cwd=ROOT, capture_output=True, text=True, encoding='utf8').stdout
    return sorted({x.strip().strip('"') for x in out.splitlines() + new.splitlines() if x.strip()})


def all_tests():
    return sorted(p.name for p in TESTS.glob('*-test.mjs'))


def idents(js):
    """조각 파일이 정의·덮어쓰는 최상위 이름."""
    s = js.read_text(encoding='utf8', errors='ignore')
    names = set(re.findall(r'^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)', s, re.M))
    names |= set(re.findall(r'^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=', s, re.M))
    # 앞 조각 함수 덮어쓰기: `{ const _s = showTab; showTab = function(...)` 꼴
    names |= set(re.findall(r'(?:^|[;{]\s*)(?:window\.)?([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?function', s, re.M))
    return {n for n in names if len(n) >= 4 and not n.startswith('_')}


def select(changed, texts):
    picked, why = set(), {}
    def add(t, r):
        if t in texts and t not in picked:
            picked.add(t); why[t] = r
    users = {}
    for f in changed:
        name = Path(f).name
        if f.startswith('tests/') and name.endswith('-test.mjs'):
            add(name, '테스트 자체 변경'); continue
        if re.fullmatch(r'[^/]+\.js', f) and (ROOT / f).exists():
            add(name[:-3] + '-test.mjs', f'{f} 같은 이름')
            for n in idents(ROOT / f):
                hit = [t for t, s in texts.items() if t not in BROAD and re.search(r'\b' + re.escape(n) + r'\b', s)]
                if 0 < len(hit) <= COMMON_LIMIT:
                    for t in hit:
                        users.setdefault(t, (f, n))
            continue
        elif re.fullmatch(r'[^/]+\.css', f) and (ROOT / f).exists():
            add(name[:-4] + '-test.mjs', f'{f} 같은 이름')
            continue
        for pat, globs in RULES:
            if re.search(pat, f):
                for g in globs:
                    for p in TESTS.glob(g):
                        add(p.name, f'{f} 규칙')
                break
    for t, (f, n) in users.items():
        add(t, f'{f} 의 {n} 사용')
    return picked, why


def server_up():
    try:
        urllib.request.urlopen(URL, timeout=2); return True
    except Exception:
        return False


def run(t, full, env=None):
    a = time.time()
    p = subprocess.run(['node', f'tests/{t}'] + (['--full'] if full else []), cwd=ROOT, env=env, capture_output=True, text=True, encoding='utf8', errors='replace')
    lines = (p.stdout + p.stderr).splitlines()
    fails = [x for x in lines if x.startswith('FAIL')]
    if p.returncode and not fails:
        fails = [f'(종료 코드 {p.returncode})'] + lines[-5:]
    return t, time.time() - a, fails, [x for x in lines if not x.startswith(('PASS', 'FAIL'))]


def main():
    ap = argparse.ArgumentParser(description='변경 범위 테스트 실행기')
    ap.add_argument('files', nargs='*', help='바뀐 파일로 볼 경로 또는 실행할 테스트(tests/…)')
    ap.add_argument('--all', action='store_true', help='전체 회귀(동결 테스트 제외)')
    ap.add_argument('--list', action='store_true', help='고를 테스트만 보여 준다')
    ap.add_argument('--no-build', action='store_true')
    ap.add_argument('--full', action='store_true', help='테스트에 --full 을 넘긴다(전수 확인)')
    ap.add_argument('-v', '--verbose', action='store_true', help='PASS·FAIL 이 아닌 로그 줄도 보인다')
    ap.add_argument('-j', type=int, default=4)
    o = ap.parse_args()

    tests = all_tests()
    texts = {t: (TESTS / t).read_text(encoding='utf8', errors='ignore') for t in tests if t not in FROZEN}
    if o.all:
        picked, why = set(texts), {t: '--all' for t in texts}
        changed = []
    else:
        changed = [f.replace('\\', '/') for f in o.files] or git_changed()
        direct = {Path(f).name for f in o.files if Path(f).name in tests}
        picked, why = select([f for f in changed if Path(f).name not in FROZEN], texts)
        for t in direct:
            picked.add(t); why.setdefault(t, '직접 지정')
    if o.all or picked or any(APP.match(f) for f in changed):
        picked.add(SMOKE); why.setdefault(SMOKE, '공통')
    if not picked:
        print('앱 소스 변경 없음 → 브라우저 테스트 생략'); return 0

    order = sorted(picked, key=lambda t: (t != SMOKE, t))
    print(f'테스트 {len(order)}개' + (f' (바뀐 파일 {len(changed)}개)' if changed else ''))
    for t in order:
        print(f'  {t:32} {why.get(t, "")}')
    if o.list:
        return 0

    if not o.no_build:
        b = subprocess.run([sys.executable, '-X', 'utf8', 'build_artifact.py'], cwd=ROOT, capture_output=True, text=True, encoding='utf8', errors='replace')
        if b.returncode:
            print(b.stdout[-2000:], b.stderr[-2000:]); print('빌드 실패'); return 1
    srv = None
    if not server_up():
        srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT / 'site', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(50):
            if server_up(): break
            time.sleep(.1)
    env = dict(os.environ, TEST_URL=URL)
    chrome = find_chrome()
    if chrome:
        env.setdefault('CHROME_PATH', chrome)
    a, bad = time.time(), 0
    try:
        with ThreadPoolExecutor(o.j) as ex:
            for t, sec, fails, logs in ex.map(lambda t: run(t, o.full, env), order):
                print(f'{"FAIL" if fails else "ok  "} {sec:5.1f}s {t}')
                for x in fails: print('    ' + x)
                if o.verbose:
                    for x in logs: print('    · ' + x)
                bad += bool(fails)
    finally:
        if srv: srv.terminate()
    print(f'{"실패 " + str(bad) + "개" if bad else "전부 통과"} · {time.time() - a:.0f}초')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
