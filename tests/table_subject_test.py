import copy
import json
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'kb'))
import kb_lib
import study_subject as s
import study_tables as t

source = (ROOT / 'base/orgmaster.base.html').read_text(encoding='utf8')
BASE = json.loads(re.search(r'<script id="data" type="application/json">(.*?)</script>', source, re.S)[1])
ARTS = kb_lib.articles()


class SubjectTableTests(unittest.TestCase):
    def setUp(self):
        data = copy.deepcopy(BASE)
        t.enrich(data)
        self.html = s.extend(data['tableHtml'], ARTS, str(ROOT))

    def test_sections_and_chips(self):
        ids = [int(x) for x in re.findall(r'id="table-(\d+)"', self.html)]
        self.assertEqual(sorted(ids), list(range(1, 27)))
        self.assertEqual(ids[-1], 14, '백지 복원은 맨 끝')
        self.assertEqual(self.html.count('<section class="tsec"'), 26)
        for k, _ in s.CHIPS:
            self.assertIn(f'data-tcat="{k}"', self.html)
        self.assertIn('data-tcat="law"', self.html)
        self.assertEqual(len(re.findall(r'data-cat="[^"]*subj', self.html)), 7)
        self.assertIn('징계 처분·승진제한·기록말소·재임용제한', self.html)
        self.assertIn('[[5년]]', self.html)
        self.assertIn('[[9년]]', self.html)
        self.assertIn('+[[6개월]]', self.html)
        self.assertIn('시행규칙 위임 7종', self.html)
        self.assertIn('제7조의2', self.html)
        self.assertIn('제10조의2②', self.html)
        self.assertIn('ICRC vs IFRC 한눈에 대조', self.html)
        self.assertIn('[[대학 교과목]]', self.html)
        self.assertIn('[[헌장]]', self.html)

    def test_subjects_blanked_from_source(self):
        self.assertIn('“[[회장]]은 특히 필요한 경우 직원에게 특별위로금을 지급할 수 있다”', self.html)
        self.assertIn('[[기관장]]은 기관의 재정상태에 따라 지급일의 2일 이내', self.html)
        self.assertIn('[[각 기관장 및 소속기관장]]은 예산이 정한 각 목', self.html)
        self.assertIn('[[감사반장]]은 감사실시 당일 감사대상기관의 장에게', self.html)
        self.assertIn('data:image/webp;base64,', self.html)
        self.assertIn('운영규정이 정하는 사항', self.html)
        self.assertIn('임원 및 고문의 처우에 관한 사항은 운영규정으로 정한다.', self.html)
        self.assertIn('운영규정 또는 시행규칙으로 정한다.', self.html)
        self.assertIn('운영규정과 시행규칙으로 정한다.', self.html)
        self.assertIn('따로 「직원 보수 운영규정」으로 정한다.', self.html)
        self.assertIn('정관 및 운영규정의 위임에 따라 제정 시행한다', self.html)
        self.assertEqual(self.html.count('class="ops-else"'), 7)

    def test_law_and_ihl_tables(self):
        self.assertIn('[[양성평등기본법]]', self.html)
        self.assertIn('2026 뻥뚫', self.html)
        self.assertIn('data-kbart="인사관리시행규칙:24의4"', self.html)
        self.assertIn('data-kbart="운영규정:57의2"', self.html)
        self.assertIn('[[회계관계직원 등의 책임에 관한 법률]]', self.html)
        self.assertIn('[[공공감사에 관한 법률]]', self.html)
        self.assertIn('data-kbart="감사운영규정:24"', self.html)
        self.assertIn('[[1990]]', self.html)
        self.assertIn('1999는 교재 오타', self.html)
        self.assertIn('[[1949]]', self.html)
        self.assertIn('[[2008]]', self.html)
        sec20 = re.search(r'id="table-20".*?</section>', self.html, re.S)[0]
        sec21 = re.search(r'id="table-21".*?</section>', self.html, re.S)[0]
        self.assertEqual(len(re.findall(r'<tr data-lf="', sec20)), 57)
        self.assertEqual(len(re.findall(r'<tr data-lf="', sec21)), 44)

    def test_changed_source_fails(self):
        arts = copy.deepcopy(ARTS)
        arts['보수운영규정:35']['text'] = arts['보수운영규정:35']['text'].replace('회장은', '기관장은')
        data = copy.deepcopy(BASE)
        t.enrich(data)
        with self.assertRaises(ValueError):
            s.extend(data['tableHtml'], arts, str(ROOT))

        arts2 = copy.deepcopy(ARTS)
        arts2['인사관리시행규칙:24의4']['text'] = arts2['인사관리시행규칙:24의4']['text'].replace('양성평등기본법', '국가인권위원회법')
        with self.assertRaises(ValueError):
            s.extend(data['tableHtml'], arts2, str(ROOT))


if __name__ == '__main__':
    unittest.main()
