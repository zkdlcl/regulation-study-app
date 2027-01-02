"""잠금화면보내기: 포함·제외·id 안정·core."""
import importlib.util
import json
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('export_lockscreen', REPO / 'tools' / 'export_lockscreen.py')
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class ExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows, cls.skipped = mod.collect()
        cls.by = {r['sourceId']: r for r in cls.rows}

    def test_ids_stable_and_dense(self):
        ids = [r['id'] for r in self.rows]
        self.assertEqual(ids[0], 1000)
        self.assertEqual(ids, list(range(1000, 1000 + len(ids))))
        keys = [mod.source_key(r['sourceId']) for r in self.rows]
        self.assertEqual(keys, sorted(keys))
        again, _ = mod.collect()
        self.assertEqual([(r['id'], r['sourceId']) for r in again], [(r['id'], r['sourceId']) for r in self.rows])

    def test_sen104_mapping(self):
        self.assertNotIn('sen-104-1', self.by)
        self.assertEqual(self.skipped.get('단답·빈칸', 0) > 0, True)
        q = self.by['sen-104-10']
        self.assertEqual(q['options'], ['O', 'X'])
        self.assertEqual(q['answer'], 0)
        self.assertEqual(q['subject'], '정관')
        self.assertEqual(q['source'], '2026년 황해민 (조직법·정관 12/7)')
        self.assertIn('정관 제37조', q['explanation'])
        self.assertFalse(q['core'])
        count = self.by['sen-104-4']
        self.assertEqual(count['options'], ['7개', '6개', '5개', '4개'])
        self.assertEqual(count['answer'], 1)
        self.assertIn('가.', count['question'])
        self.assertNotRegex(count['question'], r'(?m)^[①②③④⑤⑥]')
        self.assertTrue(self.by['sen-104-7']['core'])
        self.assertEqual(self.by['sen-104-6']['answer'], 1)

    def test_recent_scope_and_category(self):
        self.assertNotIn('past-01-1', self.by)
        self.assertEqual(self.by['past-07-1']['category'], '기출')
        self.assertEqual(self.by['past-07-1']['source'], '2024년 4급 기출')
        self.assertEqual(self.by['sen-104-10']['category'], '스터디')
        self.assertIn('past-07-11', self.by)
        self.assertIn('past-08-25', self.by)
        sources = {r['source'] for r in self.rows}
        self.assertEqual(sources, {
            '2024년 4급 기출', '2025년 4급 기출', '2024년 전직시험', '2026년 전직시험',
            '2026년 황해민 (국제인도법 11/17)', '2026년 전영민 (국제인도법 11/19)',
            '2026년 전영민 (국제인도법·규약 12/3)', '2026년 전영민 (조직법·정관 12/10)',
            '2026년 이재길 (조직법·정관 12/10)', '2026년 황해민 (조직법·정관 12/7)',
            '2026년 전권능 (조직법·정관 12/6)',
            '2026년 이재길 (직원운영규정 12/17)',
            '2026년 황해민 (직원운영규정 12/10)',
            '2026년 전권능 (직원운영규정 12/15)',
            '2026년 전영민 (직원운영규정 12/17)',
            '2026년 국제인도법 연습문제 (12/25)',
            '2026년 국제인도법 연습문제 (12/27)',
            '2026년 실전 모의고사 5회 (12/27)',
            '2027년 통합 모의고사 오답 (01/02)',
            '2027년 신년·실전 1회차 오답 (01/01~02)',
        })

    def test_unsolvable_and_multi(self):
        all_rows, skipped = mod.collect('all')
        ids = {r['sourceId'] for r in all_rows}
        self.assertNotIn('sen-047-44', ids)
        self.assertNotIn('sen-007-1', ids)
        self.assertNotIn('sen-007-2', ids)
        self.assertNotIn('sen-020-21', ids)
        self.assertNotIn('past-06-15', ids)
        self.assertIn('sen-010-15', ids)
        self.assertIn('sen-087-18', ids)
        self.assertIn('sen-098-14', ids)
        self.assertGreater(skipped.get('복수정답', 0), 0)
        self.assertGreater(skipped.get('단독 풀이 불가', 0), 0)
        self.assertTrue(mod.missing_material('조직법 및 정관에 관한 사항이다. A~C에 관한 내용으로 보기 중 옳지 않은 것은?'))
        self.assertIsNone(mod.missing_material(
            '다음 【보기】 가~라의 인원 수의 합은?\n【보기】\n가. 위원 수\n나. 위원 수\n다. 심사\n라. 승진'))

    def test_meta_date_predicate(self):
        self.assertTrue(mod.is_meta_date('이 규정의 개정 연도는?\n① 2020년'))
        self.assertTrue(mod.is_meta_date('공포일은 언제인가'))
        self.assertFalse(mod.is_meta_date('1967년 의정서로 개정된 난민의 정의는?'))
        self.assertEqual(self.skipped.get('개정 연도·공포일', 0), 0)

    def test_written_file_matches(self):
        mod.main()
        on_disk = json.loads(mod.OUT_PATH.read_text(encoding='utf-8'))
        self.assertEqual(on_disk[0]['id'], 1000)
        self.assertEqual(len(on_disk), len(self.rows))
        self.assertEqual(on_disk[0]['sourceId'], self.rows[0]['sourceId'])
        self.assertIn('category', on_disk[0])
        all_disk = json.loads(mod.OUT_ALL_PATH.read_text(encoding='utf-8'))
        self.assertGreater(len(all_disk), len(on_disk))
        self.assertEqual(all_disk[0]['id'], 1000)
        self.assertTrue(all(r['category'] in ('기출', '스터디') for r in all_disk))


if __name__ == '__main__':
    unittest.main()
