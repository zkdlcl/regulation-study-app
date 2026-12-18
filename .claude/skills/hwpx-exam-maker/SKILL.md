---
name: hwpx-exam-maker
description: >-
  Generate formatted Korean exam/quiz .hwpx documents (문제지 and 정답지) matching the
  user's two-column HWPX template. Use when the user asks to create or convert
  regulation/law quiz questions (주관식 빈칸/뻥뚫, 객관식, O/X) into .hwpx files.
---

# HWPX Exam Maker

Generates Korean exam `.hwpx` files (`문제.hwpx` and `정답.hwpx`) using the user's exact 2-column HWPX template (`resources/template.hwpx`).

## Defaults

- **Author (`출제자`)**: `전권능` (unless the user specifies another name)
- **Date (`출제일`)**: Current local date in `YYYY-MM-DD` format (unless specified)
- **Default question mix**: 주관식 빈칸(뻥뚫) 3문항 + 객관식 2문항 + O/X 5문항 (10문항, adjust if user asks otherwise)
- **Default output directory**: `quiz/출제/`
- **Outputs**: Both `문제.hwpx` and `정답.hwpx` by default

## Workflow

1. **Collect or draft questions** from the user's source material according to the requested counts (`blank`, `mcq`, `ox`).
   - Use `□` characters in `blank` prompts/boxes to indicate blank spaces (e.g., `□□`, `□□□□`).
   - Add `"note": "※빈칸 한글자 아님"` when blank length differs from actual answer character count.
   - Use `page_break_before: true` on question 6 (or wherever appropriate) if the user wants O/X questions to start cleanly on page 2.
2. **Write an exam JSON file** (for exam deliverables in this workspace, save under `quiz/출제/`). See [examples/sample_exam.json](./examples/sample_exam.json) for the full structure.
   - Top-level keys: `title`, `date`, `author`, `questions`.
   - Question types:
     - `blank`: `num`, `prompt`, optional `box` (string or list of lines), optional `table` (`col_widths`, `row_height`, `rows`), optional `note`, `answer`, optional `explanation`.
     - `mcq`: `num`, `prompt`, optional `box`/`table`, `choices` (list of strings; auto-prefixed with `①`–`④` if missing), `choices_inline` (`true`/`false`), `answer` (1-based index or list), optional `explanation`.
     - `ox`: `num`, `prompt`, optional `ox_suffix` (default `" (O/X)"`), `answer` (`"O"` or `"X"`), optional `explanation`.
3. **Run the generator script**:
   ```powershell
   python -X utf8 .claude/skills/hwpx-exam-maker/scripts/build_exam_hwpx.py "<exam.json>" --out-dir "quiz/출제" --mode both
   ```
   - Optional flags: `--mode question|answer|both`, `--prefix "<custom>"`, `--template "<path>"`.
   - The script automatically validates ZIP structure, `mimetype` (`ZIP_STORED`), XML well-formedness, `charProperties/@itemCnt`, unique table IDs, and header fields.
4. **Verify**: Confirm `[OK] Generated` and `[PASS] Verified` for each output `.hwpx` file, and deliver clickable links to the user.
