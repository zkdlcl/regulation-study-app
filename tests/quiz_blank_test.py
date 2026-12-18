"""주관식 빈칸 문항의 괄호 정답 노출 회귀 검사."""
import glob, json, re, unittest


class QuizBlankTest(unittest.TestCase):
    def test_no_parenthesized_answer_leaks_in_short_answer_blanks(self):
        """주관식 문항 본문에 정답 토큰 2개 이상이 (정답) 괄호로 그대로 노출되면 실패한다."""
        leaks = []
        for path in sorted(glob.glob('site/data/quiz/*.json')):
            with open(path, encoding='utf8') as f:
                data = json.load(f)
            for item in data.get('items', []):
                if item.get('kind') != 'sa':
                    continue
                q, a = item.get('q', ''), item.get('a', '')
                body = q.split('\n', 1)[1] if '\n' in q else q
                # 조문 제목 제N조(제목) 은 정상 표기이므로 제외(단, 제N조((정답)...) 이중괄호는 남김)
                body_no_title = re.sub(r'제\d+조(?:의\d+)?\([^()]+\)', '', body)
                toks = [t.strip() for t in re.split(r'[,/·\n]|(?:\(\d+\))|(?:[①②③④⑤])', a) if len(t.strip()) >= 2]
                in_paren = [t for t in toks if f'({t})' in body_no_title]
                if len(in_paren) >= 2:
                    leaks.append((item['id'], in_paren))
        self.assertEqual(leaks, [], f'괄호 정답 노출 문항 발견: {leaks}')

    def test_fixed_10_items_have_exact_blank_slots(self):
        """수정된 10개 문항의 본문 □ 칸수가 정답 글자 수와 정확히 일치하고 원문 개정 반영이 유지된다."""
        checks = {
            'site/data/quiz/sen-051.json': ['sen-051-28', 'sen-051-29', 'sen-051-30'],
            'site/data/quiz/sen-052.json': ['sen-052-28', 'sen-052-29', 'sen-052-30', 'sen-052-38', 'sen-052-39', 'sen-052-40'],
            'site/data/quiz/sen-059.json': ['sen-059-25'],
        }
        for path, ids in checks.items():
            with open(path, encoding='utf8') as f:
                items = {e['id']: e for e in json.load(f)['items']}
            for qid in ids:
                e = items[qid]
                body = e['q'].split('\n', 1)[1]
                slots = [len(m) for m in re.findall(r'□+', body)]
                ans_lens = [len(t.replace(' ', '')) for t in e['a'].split(',')]
                self.assertEqual(slots, ans_lens, f'{qid}: slots={slots} != ans_lens={ans_lens}')
                for tok in [t.strip() for t in e['a'].split(',')]:
                    self.assertNotIn(f'({tok})', body, f'{qid}: 괄호 정답 노출 남아있음 ({tok})')
            if path.endswith('sen-051.json'):
                self.assertIn('예비후보자 등록 포함', items['sen-051-28']['q'])
            if path.endswith('sen-052.json'):
                self.assertEqual(items['sen-052-30']['a'], '적십자, 이동진료소, 언어치료')
                self.assertNotIn('응급의료정보센터운영', items['sen-052-30']['q'])


if __name__ == '__main__':
    unittest.main()
