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
        self.assertIn('[잠정]', q['explanation'])
        self.assertFalse(q['core'])
        count = self.by['sen-104-4']
        self.assertEqual(count['options'], ['7개', '6개', '5개', '4개'])
        self.assertEqual(count['answer'], 1)
        self.assertIn('가.', count['question'])
        self.assertNotRegex(count['question'], r'(?m)^[①②③④⑤⑥]')
        self.assertTrue(self.by['sen-104-7']['core'])
        self.assertEqual(self.by['sen-104-6']['answer'], 1)

    def test_multi_answer_dropped(self):
        self.assertNotIn('past-06-15', self.by)
        self.assertGreater(self.skipped.get('복수정답', 0), 0)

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


if __name__ == '__main__':
    unittest.main()
