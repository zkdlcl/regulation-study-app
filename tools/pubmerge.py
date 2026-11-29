"""게시 전 확인: 게시본(Artifact read 로 저장된 HTML)과 저장소 dist 를 비교하고, 다르면 3-way 병합한다.

  python -X utf8 tools/pubmerge.py <게시본.html> <병합 결과를 쓸 경로> [--union] [--base-dir <기준 커밋을 빌드한 폴더>]

- 기준(base)=내 변경 직전 커밋을 빌드한 결과(--base-dir; 없으면 dist/), 내 쪽(mine)=방금 빌드한 결과, 상대(theirs)=게시본.
- 데이터 줄(<script id="data">)은 JSON 키 단위로 합친다(한쪽만 바꾼 키는 그쪽 값, 둘 다 바꾼 키는 중단).
  나머지 HTML·CSS·JS 는 줄 단위 병합(git merge-file). 충돌이 있으면 결과를 쓰지 않고 멈춘다.
  --union: 양쪽이 같은 자리에 줄을 덧붙인 충돌(새 JS·CSS 조각, 아이콘 표)은 두 쪽 줄을 모두 남긴다. 병합 뒤 반드시 테스트로 확인한다.
- 파일 내용은 출력하지 않는다(숫자·키 이름만). 학습 기록은 건드리지 않는다.
"""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RX = re.compile(r'(<script id="data" type="application/json">)(.*?)(</script>)', re.S)


def body_of(published):
    k = published.index('<body>') + len('<body>')
    b = published[k:].rstrip()
    if b.endswith('</body></html>'):
        b = b[:-len('</body></html>')]
    return b.lstrip('\n')


def split(html):
    m = RX.search(html)
    data = json.loads(m.group(2).replace('<\\/', '</'))
    return RX.sub(lambda x: x.group(1) + '@@DATA@@' + x.group(3), html, count=1), data


def main(pub_path, out_path, union=False, base_dir=None):
    theirs = body_of(Path(pub_path).read_text(encoding='utf-8'))
    # 기준은 '내 변경 직전 커밋을 빌드한 결과'여야 한다(dist 에는 저장소에 소스가 없는 게시본 변경이 섞여 있어, dist 를 기준으로 하면 그 부분이 내 쪽 삭제로 보인다)
    base = (Path(base_dir) / ('org' + 'master.html') if base_dir else ROOT / 'dist' / ('org' + 'master.html')).read_text(encoding='utf-8')
    mine = (ROOT / ('org' + 'master.html')).read_text(encoding='utf-8')
    print('길이 게시본', len(theirs), 'dist', len(base), '새 빌드', len(mine))
    if theirs.strip() == base.strip():
        print('게시본 = dist (다른 곳에서 바뀐 것 없음) → 새 빌드를 그대로 게시해도 된다')
        Path(out_path).write_text(mine, encoding='utf-8', newline='\n')
        return 0
    (bt, bd), (mt, md), (tt, td) = split(base), split(mine), split(theirs)
    merged = {}
    for k in sorted(set(bd) | set(md) | set(td)):
        b, m, t = bd.get(k), md.get(k), td.get(k)
        if m == b:
            v = t
        elif t == b or t == m:
            v = m
        else:
            print('데이터 키 충돌:', k)
            return 2
        if v is not None or k in td or k in md:
            merged[k] = v
        print(('  데이터 키 %-10s' % k), '내쪽' if m != b else '', '상대쪽' if t != b else '') if (m != b or t != b) else None
    with tempfile.TemporaryDirectory() as d:
        paths = {n: Path(d) / (n + '.html') for n in ('mine', 'base', 'theirs')}
        for n, text in (('mine', mt), ('base', bt), ('theirs', tt)):
            paths[n].write_text(text, encoding='utf-8', newline='\n')
        r = subprocess.run(['git', 'merge-file', '-p'] + (['--union'] if union else []) + [str(paths['mine']), str(paths['base']), str(paths['theirs'])],
                           capture_output=True, text=True, encoding='utf-8')
        out = r.stdout
        n_conf = out.count('\n<<<<<<< ')
        print('줄 병합 충돌', n_conf, '건 (git merge-file 종료 코드', r.returncode, ')')
        if n_conf or r.returncode < 0:
            return 3
    data = json.dumps(merged, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    out = out.replace('@@DATA@@', data, 1)
    Path(out_path).write_text(out, encoding='utf-8', newline='\n')
    print('병합 완료 →', out_path, len(out), 'chars')
    return 0


def jscheck(names):
    """--jscheck <파일|build|dist|pub:<게시본>>...: 각 HTML 의 본문 스크립트가 문법상 끝까지 읽히는지 node --check 로 본다."""
    for n in names:
        if n == 'build':
            text = (ROOT / ('org' + 'master.html')).read_text(encoding='utf-8')
        elif n == 'dist':
            text = (ROOT / 'dist' / ('org' + 'master.html')).read_text(encoding='utf-8')
        elif n.startswith('pub:'):
            text = body_of(Path(n[4:]).read_text(encoding='utf-8'))
        else:
            text = Path(n).read_text(encoding='utf-8')
        m = re.search(r'<script(?![^>]*type="application/json")[^>]*>(.*?)</script>', text, re.S)
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'x.js'
            f.write_text(m.group(1), encoding='utf-8')
            r = subprocess.run(['node', '--check', str(f)], capture_output=True, text=True, encoding='utf-8')
        print(n[:40], 'ok' if r.returncode == 0 else 'ERR ' + r.stderr.strip().splitlines()[-4][:120], len(m.group(1)))


if __name__ == '__main__':
    if sys.argv[1] == '--jscheck':
        jscheck(sys.argv[2:])
        sys.exit(0)
    bd = sys.argv[sys.argv.index('--base-dir') + 1] if '--base-dir' in sys.argv else None
    sys.exit(main(sys.argv[1], sys.argv[2], '--union' in sys.argv, bd))
