#!/usr/bin/env python3
"""
구글 드라이브(제미나이 에이전트 / Google Docs 변환)용 승진고시 출제 소스 내보내기 스크립트.

저장소의 정제된 규정 원문(regs.json), 개정사항(kb/rev_builtin.json),
기출 기준(kb/기출기준.md, kb/조직구조.md), 최근 3개년 4급 기출(2023~2025, past-06~08)과
기출 근거 DB(kb/exam_kb.json), 오답노트(kb/wrongNote.json)를
제미나이 에이전트가 가장 정확하게 읽을 수 있는 주제별 .docx(Google Docs 호환) 및 .md 세트로 생성한다.

사용법:
  python3 -X utf8 tools/export_drive_sources.py
"""

from __future__ import annotations

import html
import json
import os
import re
import zipfile
from collections import Counter
from pathlib import Path
from xml.sax.saxutils import escape as xml_escape

ROOT = Path(__file__).resolve().parent.parent
OUT_ROOT = ROOT / "exports" / "gemini_drive"
OUT_MD = OUT_ROOT / "md"
OUT_DOCX = OUT_ROOT / "docx"

# 최근 3개년 4급 승진고시 기출 (전직시험 제외)
RECENT_PAST_IDS = [
    ("past-06", "2023년 4급 승진고시 기출"),
    ("past-07", "2024년 4급 승진고시 기출"),
    ("past-08", "2025년 4급 승진고시 기출"),
]

# 원문 파일 4분할 구성 (과목군별·크기 균형 최적화)
LAW_GROUPS = [
    (
        "03_원문_조직법_정관_유관법령",
        "현행 규정 원문 ① — 대한적십자사 조직법 · 정관 · 유관법령",
        ["대한적십자사 조직법", "대한적십자사 정관", "유관법령"],
    ),
    (
        "04_원문_직원운영_인사시행규칙",
        "현행 규정 원문 ② — 직원 운영규정 · 인사관리 시행규칙 (핵심 별표 포함, 빈 서식 제외)",
        ["직원 운영규정", "인사관리 시행규칙"],
    ),
    (
        "05_원문_보수_재무_여비_감사",
        "현행 규정 원문 ③ — 보수운영규정 · 재무규정 · 여비규정 · 감사운영규정",
        ["보수운영규정", "재무규정", "여비규정", "감사운영규정"],
    ),
    (
        "06_원문_국제인도법_규약",
        "현행 규정 원문 ④ — 국제인도법 질문과 답변 · 국제적십자운동 규약 · 핵심 용어",
        ["국제인도법 질문과 답변", "규약"],
    ),
]


# ---------------------------------------------------------------------------
# 텍스트·표 변환 유틸
# ---------------------------------------------------------------------------

_XML_ILLEGAL_RE = re.compile(r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]")


def clean_xml_text(text: str) -> str:
    return _XML_ILLEGAL_RE.sub("", text)


def html_to_plain(s: str) -> str:
    """기출 해설 등에 포함된 간단한 HTML 태그를 읽기 좋은 마크다운 텍스트로 변환한다."""
    if not s:
        return ""
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.IGNORECASE)
    s = re.sub(r"</?(b|strong)>", "**", s, flags=re.IGNORECASE)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    # 중복 공백/빈 줄 정리
    lines = [ln.rstrip() for ln in s.splitlines()]
    return "\n".join(lines).strip()


def clean_reg_text(s: str) -> str:
    """규정 본문의 <strong> 태그 등을 마크다운으로 정리한다."""
    if not s:
        return ""
    s = re.sub(r"</?strong>", "**", s, flags=re.IGNORECASE)
    return s.strip()


def table_obj_to_md(tbl_raw) -> str:
    """regs.json 내 table 객체(또는 JSON 문자열)를 Markdown 표로 변환한다."""
    if isinstance(tbl_raw, str):
        try:
            tbl = json.loads(tbl_raw)
        except json.JSONDecodeError:
            return tbl_raw.strip()
    elif isinstance(tbl_raw, dict):
        tbl = tbl_raw
    else:
        return str(tbl_raw)

    headers = tbl.get("headers") or []
    rows = tbl.get("rows") or []
    if not headers and not rows:
        return ""

    ncols = max([len(headers)] + [len(r) for r in rows]) if (headers or rows) else 0
    if ncols == 0:
        return ""

    def norm_row(r: list) -> list[str]:
        cells = []
        for i in range(ncols):
            val = "" if i >= len(r) or r[i] is None else str(r[i])
            val = val.replace("\r\n", "\n").replace("\n", " / ").replace("|", "\\|").strip()
            cells.append(val)
        return cells

    lines = []
    hdr = norm_row(headers) if headers else [f"항목{i+1}" for i in range(ncols)]
    lines.append("| " + " | ".join(hdr) + " |")
    lines.append("| " + " | ".join(["---"] * ncols) + " |")
    for row in rows:
        if isinstance(row, list):
            lines.append("| " + " | ".join(norm_row(row)) + " |")
    return "\n".join(lines)


def render_article_content(content) -> str:
    """regs.json 조문의 content(str | dict | list)를 Markdown 문자열로 변환한다."""
    if content is None:
        return ""
    if isinstance(content, str):
        return clean_reg_text(content)
    if isinstance(content, dict):
        parts = []
        txt = content.get("text")
        if isinstance(txt, str) and txt.strip():
            parts.append(clean_reg_text(txt))
        if "table" in content and content["table"]:
            md_tbl = table_obj_to_md(content["table"])
            if md_tbl:
                parts.append(md_tbl)
        return "\n\n".join(parts)
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, str):
                if item.strip():
                    parts.append(clean_reg_text(item))
            elif isinstance(item, dict):
                t = item.get("type")
                if t == "text" and item.get("text"):
                    parts.append(clean_reg_text(item["text"]))
                elif t == "table" and item.get("table"):
                    md_tbl = table_obj_to_md(item["table"])
                    if md_tbl:
                        parts.append(md_tbl)
                elif "text" in item and item["text"]:
                    parts.append(clean_reg_text(str(item["text"])))
        return "\n\n".join(parts)
    return str(content)


# ---------------------------------------------------------------------------
# 각 소스 파일(.md) 생성기
# ---------------------------------------------------------------------------

def build_00_scope_and_patterns(past_sets: list[dict], kb_items: dict) -> str:
    """00_출제범위_기출패턴_조직구조.md 생성."""
    area_counts = Counter()
    year_area: dict[str, Counter] = {}
    form_counts = Counter()
    focus_counts = Counter()
    level_counts = Counter()
    case_count = 0
    total_q = 0

    for pset in past_sets:
        yr_label = pset["label"]
        yc = Counter()
        for it in pset["items"]:
            total_q += 1
            area = it.get("area", "기타")
            area_counts[area] += 1
            yc[area] += 1
            k = kb_items.get(it["id"], {})
            if k:
                form_counts[k.get("form", "기타")] += 1
                level_counts[k.get("level", 0)] += 1
                if k.get("case"):
                    case_count += 1
                for f in k.get("focus", []):
                    focus_counts[f] += 1
        year_area[yr_label] = yc

    lines = [
        "# 00. 대한적십자사 4급 승진고시 출제범위 · 기출패턴 · 조직구조 가이드",
        "",
        "> 이 문서는 최근 3개년(2023~2025) 4급 승진고시 120문항 실측 통계와 전체 기출 근거 DB(`kb/기출기준.md`, `kb/조직구조.md`)를 통합한 **출제 설계도**입니다.",
        "> 모든 회차 출제 시 과목 배분·형식 비율·함정 설계의 기준으로 삼고, 실제 문구·숫자·주체 검증은 반드시 `01_2027_개정사항` 및 `03~06_원문` 파일로 교차 확인합니다.",
        "",
        "## 1. 최근 3개년(2023~2025) 4급 승진고시 과목별 실측 출제 비율",
        "",
        f"매년 40문항 × 3개년 = 총 **{total_q}문항** 실측 기준입니다.",
        "",
        "| 과목 (시험범위) | 2023 | 2024 | 2025 | 3개년 합계 | 비중(%) | 15문항 실전 배정 | 20문항 실전 배정 | 참조 원문 파일 |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]

    ref_map = {
        "국제인도법": "06_원문_국제인도법_규약",
        "운영규정": "04_원문_직원운영_인사시행규칙",
        "조직법": "03_원문_조직법_정관_유관법령",
        "보수운영규정": "05_원문_보수_재무_여비_감사",
        "정관": "03_원문_조직법_정관_유관법령",
        "재무규정": "05_원문_보수_재무_여비_감사",
        "인사관리시행규칙": "04_원문_직원운영_인사시행규칙",
        "감사운영규정": "05_원문_보수_재무_여비_감사",
        "국제적십자규약": "06_원문_국제인도법_규약",
        "여비규정": "05_원문_보수_재무_여비_감사",
    }
    alloc15 = {
        "국제인도법": "4문항",
        "운영규정": "3문항",
        "조직법": "2문항",
        "정관": "1문항",
        "인사관리시행규칙": "1문항",
        "보수운영규정": "1문항",
        "재무규정": "1문항",
        "국제적십자규약": "1문항",
        "감사운영규정": "0~1문항 (여비와 교대)",
        "여비규정": "0~1문항 (감사와 교대)",
    }
    alloc20 = {
        "국제인도법": "5문항",
        "운영규정": "4문항",
        "조직법": "3문항",
        "정관": "1~2문항",
        "인사관리시행규칙": "1~2문항",
        "보수운영규정": "1~2문항",
        "재무규정": "1문항",
        "감사운영규정": "1문항",
        "국제적십자규약": "1문항",
        "여비규정": "1문항",
    }

    y23 = year_area.get("2023년 4급 승진고시 기출", Counter())
    y24 = year_area.get("2024년 4급 승진고시 기출", Counter())
    y25 = year_area.get("2025년 4급 승진고시 기출", Counter())

    for area, cnt in area_counts.most_common():
        pct = cnt / total_q * 100
        lines.append(
            f"| {area} | {y23[area]} | {y24[area]} | {y25[area]} | {cnt} | {pct:.1f}% | "
            f"{alloc15.get(area, '0~1문항')} | {alloc20.get(area, '1문항')} | {ref_map.get(area, '-')} |"
        )

    lines += [
        "",
        "- 참고: **유관법령**(`03_원문_조직법_정관_유관법령` 수록)은 단독 과목보다 조직법·운영규정·보수·재무 문항의 선지나 부속 법령 근거로 연계 출제됩니다.",
        "- 참고: **2027 개정사항**(`01_2027_개정사항_출제1순위`)은 전과목 통합 회차마다 최소 **2~3문항**을 필수 배정합니다.",
        "",
        "## 2. 최근 3개년 기출 출제 형식 · 출제 초점 · 난이도 분포",
        "",
        "### 출제 형식 (120문항 기준)",
    ]
    for form, cnt in form_counts.most_common():
        lines.append(f"- **{form}**: {cnt}문항 ({cnt / total_q * 100:.1f}%)")
    lines += [
        f"- **사례형(구체적 상황 적용형)**: {case_count}문항 ({case_count / total_q * 100:.1f}%)",
        "- **실전 4지선다 변형 원칙**: 실제 시험의 주관식·OX·빈칸 출제 포인트도 4지선다 정오형·개수형(가~마 중 옳은/틀린 것의 개수)·조합형으로 녹여 출제합니다.",
        "",
        "### 자주 묻는 출제 초점 (복수 태그)",
    ]
    for foc, cnt in focus_counts.most_common():
        lines.append(f"- **{foc}**: {cnt}회")

    lines += [
        "",
        "### 난이도 분포",
    ]
    for lv in sorted(level_counts.keys()):
        if lv:
            lines.append(f"- **{lv}단계**: {level_counts[lv]}문항 ({level_counts[lv] / total_q * 100:.1f}%)")

    lines += [
        "",
        "## 3. 요일별(월~금) 커리큘럼 표준안",
        "",
        "| 요일 | 테마 | 주 배정 과목 및 참조 파일 | 핵심 출제 초점 |",
        "| --- | --- | --- | --- |",
        "| 월요일 | 법령·조직·거버넌스 | 조직법 · 정관 · 유관법령 (`03_원문`, `01_개정`) | 기관/의결기관 주체 바꿔치기, 정족수·임기, 정관 변경·인가/승인 |",
        "| 화요일 | 인사·복무·징계 | 직원 운영규정 · 인사관리 시행규칙 (`04_원문`, `01_개정`) | 휴가·휴직·징계양정(별표5~5의6)·승진·사례형(가~마) |",
        "| 수요일 | 국제인도법·규약 | 국제인도법 Q&A · 국제적십자운동 규약 (`06_원문`) | 7대 기본원칙, ICRC/IFRC/각국적십자사/상치위 권한, IAC vs NIAC, 보호표장 |",
        "| 목요일 | 보수·재무·여비·감사 + 숫자·기한 | 보수·재무·여비·감사 (`05_원문`) + 전과목 숫자·기한 | 수당·호봉·예산·재무원/출납원(별표1)·여비구분·감사 시효/감경 |",
        "| 금요일 | 전과목 실전 + 개정·취약 집중 | 전과목 통합 (`00~07` 전체, 특히 `01_개정`, `07_오답노트`) | 실제 4급 비율 통합 15~20문항 + 2027 개정사항 + 오답 함정 변형 |",
        "",
        "---",
        "",
        "## 4. 대한적십자사 조직 구조 기준 (주체 혼동 방지)",
        "",
    ]
    org_md = (ROOT / "kb" / "조직구조.md").read_text(encoding="utf-8").strip()
    # 제목 레벨을 ### 이하로 한 단계 내림
    org_md = re.sub(r"^(#+)", r"##\1", org_md, flags=re.MULTILINE)
    lines.append(org_md)

    lines += [
        "",
        "---",
        "",
        "## 5. 과목별 빈출 조문 및 기출 함정 사전 (`kb/기출기준.md` 전체)",
        "",
    ]
    std_md = (ROOT / "kb" / "기출기준.md").read_text(encoding="utf-8").strip()
    # 첫 번째 H1 제목 제거 후 레벨 조정
    std_md = re.sub(r"^#\s+.*?\n+", "", std_md, count=1)
    std_md = re.sub(r"^##\s+", "### ", std_md, flags=re.MULTILINE)
    lines.append(std_md)

    return "\n".join(lines).strip() + "\n"


def build_01_revisions() -> str:
    """01_2027_개정사항_출제1순위.md 생성."""
    rev = json.loads((ROOT / "kb" / "rev_builtin.json").read_text(encoding="utf-8"))
    changes = rev.get("changes", [])

    lines = [
        f"# 01. {rev.get('title', '2027 개정사항 (출제 1순위)')}",
        "",
        f"> **출처**: {rev.get('source', '')}  ",
        f"> **비교 기준**: {rev.get('from', '')} → {rev.get('to', '')} (총 **{len(changes)}건**)",
        "> **출제 필수 원칙**: 과거 기출(2023~2025)과 아래 개정 내용이 충돌하면 **반드시 아래 개정 후 원문을 정답 기준**으로 출제하고, 문제 카드에 `[개정 반영]` 배지를 표시합니다.",
        "",
        "## 개정 항목 한눈에 보기",
        "",
        "| 번호 | 규정 | 조문 | 제목 | 유형 | 효력/의결 |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for idx, ch in enumerate(changes, 1):
        lines.append(
            f"| {idx} | {ch.get('law','')} | {ch.get('no','')} | {ch.get('title','')} | "
            f"{ch.get('type','')} | {ch.get('effective','')} |"
        )

    lines += ["", "## 항목별 상세 신·구조문 대조 및 출제 포인트", ""]
    for idx, ch in enumerate(changes, 1):
        law = ch.get("law", "")
        no = ch.get("no", "")
        title = ch.get("title", "")
        ctype = ch.get("type", "")
        eff = ch.get("effective", "")
        before = (ch.get("before") or "(신설 / 기존 조문 없음)").strip()
        after = (ch.get("after") or "(삭제)").strip()
        note = (ch.get("note") or "").strip()

        lines += [
            f"### {idx}. [{law} {no}] {title} ({ctype} · {eff})",
            "",
            f"- **개정 전**: {before}",
            f"- **개정 후 (현행 정답 기준)**: {after}",
        ]
        if note:
            lines.append(f"- **핵심 출제 포인트**: {note}")
        lines.append("")

    return "\n".join(lines).strip() + "\n"


def build_02_recent_past(past_sets: list[dict], kb_items: dict) -> str:
    """02_최근3개년_4급기출_및_해설.md 생성 (2023·2024·2025 4급 기출 120문항)."""
    lines = [
        "# 02. 최근 3개년(2023~2025) 4급 승진고시 기출문제 및 초정밀 근거 해설",
        "",
        "> **수록 범위**: 2023년(40문항) · 2024년(40문항) · 2025년(40문항) 4급 승진고시 총 **120문항** (전직시험 제외).",
        "> **활용 목적**: 실제 4급 시험의 발문 스타일, 선지 길이, 난이도, 함정 유형을 그대로 복제하기 위한 **출제 템플릿 기준**입니다.",
        "> **주의**: `[⚠️ 개정차이]` 또는 `[⚠️ 일부확인]` 태그가 붙은 문항은 출제 이후 규정이 바뀌었거나 이의가 있던 문항이므로, **절대 구법 답을 그대로 복제하지 말고 반드시 `01_2027_개정사항` 및 `03~06_원문` 기준으로 변형 출제**하세요.",
        "",
    ]

    for pset in past_sets:
        lines += [
            f"## {pset['label']} ({len(pset['items'])}문항)",
            "",
        ]
        for it in pset["items"]:
            qid = it["id"]
            no = it.get("no", "")
            area = it.get("area", "")
            q_text = html_to_plain(it.get("q", ""))
            ans = str(it.get("a", "")).strip()
            ex_text = html_to_plain(it.get("ex", ""))

            k = kb_items.get(qid, {})
            form = k.get("form", "")
            level = k.get("level", "")
            is_case = k.get("case", False)
            focus = ", ".join(k.get("focus", []))
            arts = ", ".join(k.get("arts", []))
            status = k.get("status", "")
            note = (k.get("note") or "").strip()
            points = k.get("points") or []

            badges = [area]
            if form:
                badges.append(form)
            if is_case:
                badges.append("사례형")
            if level:
                badges.append(f"난이도 {level}")
            if status and status != "확인됨":
                badges.append(f"⚠️ {status}")

            lines.append(f"### [{qid}] {no}번 ({' · '.join(badges)})")
            lines.append("")
            if arts or focus:
                meta = []
                if arts:
                    meta.append(f"**근거 조문**: {arts}")
                if focus:
                    meta.append(f"**출제 초점**: {focus}")
                lines.append("- " + " | ".join(meta))
            if status and status != "확인됨" and note:
                lines.append(f"> ⚠️ **검수/개정 주의 ({status})**: {note}")
            lines.append("")
            lines.append("**[문제]**")
            lines.append(q_text)
            lines.append("")
            lines.append(f"- **기출 정답**: {ans}")

            if points:
                lines.append("- **선지·항목별 기출 근거 및 함정 분석**:")
                for pt in points:
                    pk = pt.get("k", "")
                    ok = pt.get("ok")
                    ox = "O" if ok is True else ("X" if ok is False else "?")
                    part = pt.get("art", "")
                    why = (pt.get("why") or "").strip()
                    trap = pt.get("trap")
                    quote = (pt.get("quote") or "").strip()
                    trap_str = ""
                    if isinstance(trap, dict):
                        orig = (trap.get("orig") or "").strip()
                        alt = (trap.get("alt") or trap.get("chg") or trap.get("to") or "").strip()
                        if orig and alt:
                            trap_str = f" | 함정: `{orig}` → `{alt}`"
                        elif orig and not alt:
                            trap_str = f" | 함정(빠뜨림): `{orig}`"
                        elif not orig and alt:
                            trap_str = f" | 함정(끼워 넣음): `{alt}`"
                    elif isinstance(trap, str) and trap.strip():
                        trap_str = f" | 함정: {trap.strip()}"
                    part_str = f" [{part}]" if part else ""
                    why_str = f" {why}" if why else ""
                    q_short = f" (원문: \"{quote}\")" if quote else ""
                    lines.append(f"  - **{pk} ({ox})**{part_str}:{why_str}{trap_str}{q_short}")
            elif ex_text:
                lines.append(f"- **해설**: {ex_text}")

            if note and status == "확인됨":
                lines.append(f"- **보충 메모**: {note}")
            lines.append("")

    return "\n".join(lines).strip() + "\n"


def build_law_group_md(filename: str, title: str, law_names: list[str], regs_by_name: dict) -> str:
    """과목군별 현행 규정 원문 Markdown 생성."""
    lines = [
        f"# {title}",
        "",
        f"> **수록 규정**: {', '.join(law_names)}",
        "> **활용 원칙**: 모든 문제의 선지 문구·숫자·주체·기한·예외 단서 검증 시 이 원문 파일의 조문을 최종 근거로 사용합니다.",
        "",
    ]

    for lname in law_names:
        reg = regs_by_name.get(lname)
        if not reg:
            raise ValueError(f"규정을 찾을 수 없습니다: {lname}")
        desc = (reg.get("description") or "").strip()
        lines.append(f"## {lname}")
        if desc and desc != lname:
            lines.append(f"> {desc}")
        lines.append("")

        skipped_forms = 0
        for ch in reg.get("chapters", []):
            ch_num = (ch.get("number") or "").strip()
            ch_title = (ch.get("title") or "").strip()
            ch_arts = ch.get("articles", [])

            # 인사관리 시행규칙의 빈 서식(인사서식 제N호)은 시험 비출제·대용량 노이즈이므로 제외
            filtered_arts = []
            for a in ch_arts:
                anum = str(a.get("number") or "").strip()
                if lname == "인사관리 시행규칙" and anum.startswith("인사서식"):
                    skipped_forms += 1
                    continue
                filtered_arts.append(a)

            if not filtered_arts:
                continue

            if ch_num and ch_title and ch_num != ch_title:
                ch_heading = f"{ch_num} {ch_title}"
            else:
                ch_heading = ch_title or ch_num
            if ch_heading:
                lines.append(f"### {ch_heading}")
                lines.append("")

            for a in filtered_arts:
                anum = str(a.get("number") or "").strip()
                atitle = str(a.get("title") or "").strip()
                if anum and atitle:
                    art_hdr = f"**{anum} ({atitle})**"
                else:
                    art_hdr = f"**{anum or atitle}**"
                body = render_article_content(a.get("content"))
                lines.append(art_hdr)
                if body:
                    lines.append(body)
                lines.append("")

        if skipped_forms:
            lines.append(
                f"> 참고: 비출제 행정 서식 양식(인사서식 {skipped_forms}종)은 검색 정확도 향상을 위해 제외하고 본문 조문 및 핵심 별표(별표 제1호~제5호의6)만 수록했습니다."
            )
            lines.append("")

    # 국제인도법·규약 파일에는 핵심 용어 사전(kb/ihl_terms.json)도 함께 수록
    if filename == "06_원문_국제인도법_규약":
        ihl_terms = json.loads((ROOT / "kb" / "ihl_terms.json").read_text(encoding="utf-8")).get("terms", [])
        lines += [
            "## 국제인도법 핵심 조약·의정서·기관 용어 사전",
            "",
            "| 용어 | 연도/구분 | 원문 기준 핵심 설명 |",
            "| --- | --- | --- |",
        ]
        for t in ihl_terms:
            name = str(t.get("name", "")).replace("|", "\\|")
            yr = str(t.get("yr", "")).replace("|", "\\|")
            sums = " / ".join(s.strip() for s in t.get("sum", []) if s.strip()).replace("|", "\\|")
            lines.append(f"| {name} | {yr} | {sums} |")
        lines.append("")

    return "\n".join(lines).strip() + "\n"


def build_07_wrong_note() -> str:
    """07_취약유형_오답노트.md 생성."""
    wn = json.loads((ROOT / "kb" / "wrongNote.json").read_text(encoding="utf-8"))
    lines = [
        "# 07. 취약유형 오답노트 및 핵심 함정 문장 모음",
        "",
        f"> 총 **{len(wn)}건**의 누적 취약 포인트입니다. 금요일 「취약유형 모의고사」 또는 전과목 통합 회차의 고난도 오답 선지 제작 시 우선 변형 출제해 주세요.",
        "",
        "| 번호 | 조문 | 핵심 명제 (O/X 기준) | 정답 | 출제 함정 포인트 |",
        "| --- | --- | --- | --- | --- |",
    ]
    for idx, item in enumerate(wn, 1):
        art = str(item.get("art", "")).replace("|", "\\|")
        stmt = str(item.get("stmt", "")).replace("\n", " ").replace("|", "\\|")
        ans = str(item.get("ans", "")).replace("|", "\\|")
        trap = str(item.get("trap", "")).replace("\n", " ").replace("|", "\\|")
        lines.append(f"| {idx} | {art} | {stmt} | {ans} | {trap} |")
    lines.append("")
    return "\n".join(lines).strip() + "\n"


def build_prompt_md() -> str:
    """보완된 제미나이 에이전트 완성형 프롬프트."""
    return """# 제미나이 에이전트용 승진고시 인터랙티브 퀴즈 출제 프롬프트 (완성본)

> 아래 점선(`---`) 아래 내용을 그대로 복사해서 제미나이 에이전트에 붙여넣어 사용하세요.  
> 사전에 Google Drive 폴더(예: `승진고시_출제소스`)에 `exports/gemini_drive/docx/` 안의 **8개 `.docx` 파일**을 올려두고(드라이브 설정에서 「업로드된 파일을 Google Docs 편집기 형식으로 변환」 권장), 해당 폴더를 참조하도록 연결하면 됩니다.

---

앞으로 나에게 대한적십자사 4급 승진고시 시험 문제를 출제할 때는 절대로 채팅창에 일반 텍스트로 문제를 나열하지 말고, 반드시 **'단일 HTML 인터랙티브 퀴즈 웹페이지(HTML/CSS/JS 통합 단일 파일)'** 형태로 만들어 줘. (파일로 다운로드할 수 있게 생성해 주거나, 브라우저에서 바로 열 수 있는 완성된 단일 HTML 코드 전체로 제공해 줘.)

### 0. Google Drive 소스 참조 및 검증 원칙 (필수)
내 Google Drive 폴더(`승진고시_출제소스`)에 올라가 있는 아래 8개 문서를 역할에 따라 반드시 교차 참조해 줘.
1. **`00_출제범위_기출패턴_조직구조`**: 최근 3개년 과목별 실측 출제 비율, 요일별 커리큘럼, 빈출 조문, 실제 기출 함정 사전(`원문 → 바꾼 말`), 조직 구조 기준(지사=기관, 혈액원·병원=소속기관).
2. **`01_2027_개정사항_출제1순위`**: 2026.11.25 의결 · 2027 개정 17건. **최우선 출제 소스**이자 **정답 최상위 기준**.
3. **`02_최근3개년_4급기출_및_해설`**: 2023·2024·2025년 4급 기출 120문항 전체와 근거 해설. **실제 기출 형식·문체·난이도·선지 길이의 표준 템플릿**으로 사용.
4. **`03_원문_조직법_정관_유관법령` / `04_원문_직원운영_인사시행규칙` / `05_원문_보수_재무_여비_감사` / `06_원문_국제인도법_규약`**: 모든 선지 문구·숫자·주체·기한·예외 단서를 검증하는 **최종 현행 원문 근거**.
5. **`07_취약유형_오답노트`**: 내가 자주 헷갈리는 핵심 함정 문장 모음(취약유형 집중 출제 및 고난도 선지 변형용).

- **개정 우선 원칙 (매우 중요)**: `02_최근3개년_4급기출_및_해설` 중 `[⚠️ 개정차이]` 표시가 있거나 기출 당시 조문이 `01_2027_개정사항_출제1순위`·`03~06_원문`과 다를 경우, **절대 구법 기출 정답을 그대로 쓰지 말고 반드시 현행 원문·개정사항 기준으로 수정·변형 출제**한 뒤 문제 카드에 `[개정 반영]` 배지를 붙여 줘.
- **무근거 금지**: 모든 정답과 오답 선지는 반드시 `01` 및 `03~06` 원문 조문(또는 국제인도법 장·절)에 실재하는 내용으로만 작성하고, 기억이나 추측으로 숫자·주체·기한을 지어내지 마.

### 1. 출제 계획 및 범위 운영 (전과목 통합 / 요일별 맞춤 편성)
- 내가 매번 일일이 범위를 지정하지 않아도, `00_출제범위_기출패턴_조직구조`의 **최근 3개년 실측 출제 비율**과 **요일별 커리큘럼**에 따라 스스로 학습 계획을 세워 체계적으로 출제해 줘.
- 출제 방식은 아래 두 가지 모드 중 내가 요청하거나 네가 진도에 맞게 제안해서 진행해 줘:
  1. **전과목 통합 실전 모드 (기본 15~20문항)**: 최근 3개년 4급 실제 비율(국제인도법 ~26%, 직원운영규정 ~21%, 조직법 ~14%, 보수·정관·재무·인사시행규칙 각 ~7%, 감사·규약·여비 각 ~4%)을 그대로 반영해 전 과목을 섞어 출제. 매 회차 **`01_2027_개정사항`에서 최소 2~3문항** 필수 포함.
  2. **요일별·일차별 계획 모드**: `00` 파일의 월~금 커리큘럼(월: 조직법·정관·유관법령 / 화: 직원운영·인사시행규칙 / 수: 국제인도법·규약 / 목: 보수·재무·여비·감사+숫자·기한 집중 / 금: 전과목 통합+개정·`07_오답노트` 취약유형 모의고사)에 따라 누락 없이 전 범위 회독.
- 이전 회차에 출제한 문제와 단순 중복되지 않게 문항 이력을 관리하고, 기출 핵심 조문은 **선지 조합과 함정 포인트만 비틀어 신작 변형 문제**로 출제해 줘.

### 2. 문제 퀄리티, 기출 템플릿 준수 및 난이도 (4급 기출 동급 변별력)
- 단순 개념 확인이나 뻔한 오답 선지는 절대 금지하고, `02_최근3개년_4급기출_및_해설`과 **동등한 난이도·문장 길이·법령 문체**의 4지선다 객관식으로 출제해 줘.
- **기출 형식 템플릿 반영**: 매 회차(15~20문항) 안에 실제 4급 기출 비율에 맞춰 아래 문제 형식을 섞어 구성해 줘:
  - **정오형 (틀린 것 고르기 / 옳은 것 고르기 교차 배치)**: 약 60%
  - **개수 고르기형 (〈보기〉 가~마 또는 ㄱ~ㅁ 중 옳은 것/틀린 것의 개수)**: 약 20%
  - **사례 적용형·조합형 (구체적 인사/복무/징계/무력충돌 상황 제시 후 적용)**: 약 20%
- 아래 **실전 함정 패턴**(`00` 파일의 기출 함정 사전 참고)을 모든 회차에 고르게 녹여 줘:
  - **주어·기관 바꿔치기**: 전국대의원총회 vs 중앙위원회 vs 운영위원회, 회장 vs 사무총장 vs 기관장, 지사(기관) vs 혈액원·병원(소속기관), ICRC vs IFRC vs 상치위원회 등
  - **어미·강행/임의·단서 변형**: '하여야 한다' vs '할 수 있다', '~에 한한다', '인가' vs '승인' vs '보고', 예외 단서 누락·끼워넣기
  - **숫자·기한·의결정족수 함정**: 임기, 제출 기한, 찬성 비율(재적 과반수 vs 출석 3분의 2 등), 연수·일수·호봉·금액 미세 변형
  - **위임 규범 및 법 체계 구분**: 법률(조직법) vs 정관 vs 직원 운영규정 vs 인사관리 시행규칙
  - **개정 신·구 조문 교차 함정**: `01_2027_개정사항`의 삭제·변경 전 구 조문을 그럴듯한 오답 선지로 활용

### 3. HTML 퀴즈 페이지 필수 기능 및 UI/UX
- **모바일 최우선 반응형 디자인**: 스마트폰 브라우저에서 한 손으로 편하게 터치하며 풀 수 있는 깔끔한 카드형 UI (외부 CDN·라이브러리 의존 없이 오프라인에서도 열리는 순수 단일 HTML).
- **상단 대시보드**: 회차/요일/모드 제목, 날짜, 진행률 프로그레스 바, 실시간 점수(정답/오답 카운트), 제한 시간 타이머(선택 토글, 1문항당 1분 기준).
- **문제 카드 구성**:
  - 문항 번호, 과목/단원 태그, 문제 형식·함정 유형 배지, 개정 반영 시 `[개정 반영]` 강조 배지 표시
  - 발문 끝의 **'옳은 것은?' / '옳지 않은 것은?' / '적절하지 않은 것은?' / '개수는?'**은 시각적으로 명확히 강조 표시
  - 개수형·사례형 문항은 〈보기〉 박스를 별도 카드 영역으로 깔끔하게 구분 표시
  - 4개 선지 버튼 클릭 시 즉시 채점(정답 초록색 / 오답 빨간색 강조) 또는 **'전체 풀이 후 한 번에 채점(실전 모의고사)'** 모드 전환 지원
  - **채점 전 정답 노출 절대 금지**: 사용자가 답을 고르거나 채점 버튼을 누르기 전에는 정답·해설·근거 조문이 화면에 절대 보이지 않게 처리
- **초정밀 해설 패널**: 답을 선택하거나 채점하면 바로 아래에 펼쳐지며 아래 3가지를 빠짐없이 표시:
  1. **정답 및 원문 근거** (정확한 규정명·조문번호·항·호 또는 국제인도법 장·절 원문 핵심 인용)
  2. **모든 선지(①~④, 개수형은 가~마 포함)별 정·오답 이유**
  3. **출제자의 함정 포인트** (`원문 표현 → 바꾼 표현` 한 줄 대조)
- **복습 기능**: 최종 점수 및 과목별 정답률 결과표, **'틀린 문제만 다시 풀기'** 버튼, **'전체 초기화(다시 풀기)'** 버튼 포함.

### 4. 지금 바로 시작하기
위 규칙과 Google Drive 내 8개 소스를 모두 확인했다면, 채팅창에 샘플 문제를 텍스트로 쓰지 말고 먼저:
1. `00_출제범위_기출패턴_조직구조`와 `01_2027_개정사항_출제1순위`를 기준으로 한 **이번 주 요일별(월~금) 출제 계획표**를 짧게 제안해 주고,
2. 곧바로 **1회차(전과목 통합 실전 15문항 — 2027 개정사항 3문항 포함)**를 위 사양에 맞춘 **완성된 단일 HTML**로 만들어 줘.
"""


# ---------------------------------------------------------------------------
# 순수 Python 표준 라이브러리 기반 OOXML (.docx) 변환기
# (Google Docs 자동 변환 시 Heading1/2/3 목차, Table, 굵은 글씨 완벽 호환)
# ---------------------------------------------------------------------------

CONTENT_TYPES_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>"""

RELS_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"""

DOC_RELS_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>"""

STYLES_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Malgun Gothic" w:eastAsia="Malgun Gothic" w:hAnsi="Malgun Gothic" w:cs="Malgun Gothic"/>
        <w:sz w:val="20"/>
        <w:szCs w:val="20"/>
        <w:color w:val="1F2937"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="80" w:line="276" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="240" w:after="120"/>
      <w:outlineLvl w:val="0"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="111827"/>
      <w:sz w:val="32"/>
      <w:szCs w:val="32"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="200" w:after="80"/>
      <w:outlineLvl w:val="1"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="1D4ED8"/>
      <w:sz w:val="26"/>
      <w:szCs w:val="26"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="140" w:after="60"/>
      <w:outlineLvl w:val="2"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="374151"/>
      <w:sz w:val="22"/>
      <w:szCs w:val="22"/>
    </w:rPr>
  </w:style>
</w:styles>"""


_INLINE_TOKEN_RE = re.compile(r"(\*\*[^*]+\*\*|`[^`]+`)")


def _render_inline_runs(text: str, force_bold: bool = False) -> str:
    """**bold** 및 `code` 인라인 마크다운을 Word <w:r> 시퀀스로 변환한다."""
    text = clean_xml_text(text)
    out = []
    pos = 0
    for m in _INLINE_TOKEN_RE.finditer(text):
        if m.start() > pos:
            chunk = text[pos:m.start()]
            rpr = "<w:rPr><w:b/></w:rPr>" if force_bold else ""
            out.append(f'<w:r>{rpr}<w:t xml:space="preserve">{xml_escape(chunk)}</w:t></w:r>')
        tok = m.group(0)
        if tok.startswith("**"):
            inner = tok[2:-2]
            out.append(
                f'<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">{xml_escape(inner)}</w:t></w:r>'
            )
        elif tok.startswith("`"):
            inner = tok[1:-1]
            b_xml = "<w:b/>" if force_bold else ""
            out.append(
                f'<w:r><w:rPr>{b_xml}<w:color w:val="B91C1C"/></w:rPr>'
                f'<w:t xml:space="preserve">{xml_escape(inner)}</w:t></w:r>'
            )
        pos = m.end()
    if pos < len(text):
        chunk = text[pos:]
        rpr = "<w:rPr><w:b/></w:rPr>" if force_bold else ""
        out.append(f'<w:r>{rpr}<w:t xml:space="preserve">{xml_escape(chunk)}</w:t></w:r>')
    if not out:
        return "<w:r><w:t></w:t></w:r>"
    return "".join(out)


def _p_xml(text: str, style: str | None = None, indent_left: int = 0, quote: bool = False) -> str:
    ppr_parts = []
    if style:
        ppr_parts.append(f'<w:pStyle w:val="{style}"/>')
    if quote:
        ppr_parts.append(
            '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="2563EB"/></w:pBdr>'
            '<w:shd w:val="clear" w:color="auto" w:fill="EFF6FF"/>'
            '<w:ind w:left="240" w:right="120"/>'
        )
    elif indent_left > 0:
        ppr_parts.append(f'<w:ind w:left="{indent_left}"/>')
    ppr = f"<w:pPr>{''.join(ppr_parts)}</w:pPr>" if ppr_parts else ""
    return f"<w:p>{ppr}{_render_inline_runs(text)}</w:p>"


def _hr_xml() -> str:
    return (
        '<w:p><w:pPr><w:pBdr>'
        '<w:bottom w:val="single" w:sz="6" w:space="1" w:color="D1D5DB"/>'
        '</w:pBdr><w:spacing w:before="80" w:after="120"/></w:pPr></w:p>'
    )


def _split_md_table_row(line: str) -> list[str]:
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    # 이스케이프된 \| 처리
    s = s.replace("\\|", "\x00PIPE\x00")
    return [c.replace("\x00PIPE\x00", "|").strip() for c in s.split("|")]


def _is_md_table_sep(line: str) -> bool:
    cells = _split_md_table_row(line)
    return bool(cells) and all(re.match(r"^:?-{2,}:?$", c) for c in cells)


def _table_xml(rows: list[list[str]]) -> str:
    if not rows:
        return ""
    ncols = max(len(r) for r in rows)
    tbl_pr = (
        "<w:tblPr>"
        '<w:tblW w:w="5000" w:type="pct"/>'
        "<w:tblBorders>"
        '<w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>'
        "</w:tblBorders>"
        "<w:tblCellMar>"
        '<w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/>'
        '<w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/>'
        "</w:tblCellMar>"
        "</w:tblPr>"
    )
    tr_xmls = []
    for r_idx, row in enumerate(rows):
        is_hdr = r_idx == 0
        tc_xmls = []
        for c_idx in range(ncols):
            val = row[c_idx] if c_idx < len(row) else ""
            shd = '<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>' if is_hdr else ""
            tc_pr = f"<w:tcPr>{shd}</w:tcPr>" if shd else ""
            p_xml = (
                '<w:p><w:pPr><w:spacing w:after="20" w:line="240" w:lineRule="auto"/></w:pPr>'
                f"{_render_inline_runs(val, force_bold=is_hdr)}</w:p>"
            )
            tc_xmls.append(f"<w:tc>{tc_pr}{p_xml}</w:tc>")
        tr_pr = "<w:trPr><w:tblHeader/></w:trPr>" if is_hdr else ""
        tr_xmls.append(f"<w:tr>{tr_pr}{''.join(tc_xmls)}</w:tr>")
    return f"<w:tbl>{tbl_pr}{''.join(tr_xmls)}</w:tbl>"


def markdown_to_docx(md_text: str, out_path: Path) -> None:
    """Markdown 문자열을 Google Docs 호환 표준 .docx 파일로 변환 저장한다."""
    lines = md_text.splitlines()
    body_elems: list[str] = []
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        # 수평선
        if re.match(r"^-{3,}$", stripped):
            body_elems.append(_hr_xml())
            i += 1
            continue

        # Markdown 표 감지
        if "|" in stripped and i + 1 < n and "|" in lines[i + 1] and _is_md_table_sep(lines[i + 1]):
            table_rows = [_split_md_table_row(lines[i])]
            i += 2  # 헤더 + 구분선 건너뜀
            while i < n and "|" in lines[i] and lines[i].strip():
                table_rows.append(_split_md_table_row(lines[i]))
                i += 1
            body_elems.append(_table_xml(table_rows))
            continue

        # 제목 (H1 ~ H4)
        m_h = re.match(r"^(#{1,4})\s+(.*)$", stripped)
        if m_h:
            lvl = min(len(m_h.group(1)), 3)
            body_elems.append(_p_xml(m_h.group(2).strip(), style=f"Heading{lvl}"))
            i += 1
            continue

        # 인용문
        if stripped.startswith(">"):
            q_text = re.sub(r"^>\s?", "", stripped)
            body_elems.append(_p_xml(q_text, quote=True))
            i += 1
            continue

        # 불릿 목록 (중첩 2단까지 지원)
        m_b = re.match(r"^(\s*)[-*]\s+(.*)$", line)
        if m_b:
            indent_spaces = len(m_b.group(1))
            indent_twips = 360 + (indent_spaces // 2) * 280
            bullet = "◦ " if indent_spaces >= 2 else "• "
            body_elems.append(_p_xml(bullet + m_b.group(2).strip(), indent_left=indent_twips))
            i += 1
            continue

        # 일반 단락
        body_elems.append(_p_xml(stripped))
        i += 1

    sect_pr = (
        '<w:sectPr>'
        '<w:pgSz w:w="11906" w:h="16838"/>'
        '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>'
        '</w:sectPr>'
    )
    doc_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{''.join(body_elems)}{sect_pr}</w:body>"
        "</w:document>"
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", CONTENT_TYPES_XML)
        zf.writestr("_rels/.rels", RELS_XML)
        zf.writestr("word/_rels/document.xml.rels", DOC_RELS_XML)
        zf.writestr("word/styles.xml", STYLES_XML)
        zf.writestr("word/document.xml", doc_xml.encode("utf-8"))


# ---------------------------------------------------------------------------
# 메인 실행
# ---------------------------------------------------------------------------

def main() -> None:
    OUT_MD.mkdir(parents=True, exist_ok=True)
    OUT_DOCX.mkdir(parents=True, exist_ok=True)

    regs = json.loads((ROOT / "regs.json").read_text(encoding="utf-8"))
    regs_by_name = {r["name"]: r for r in regs}
    kb_items = json.loads((ROOT / "kb" / "exam_kb.json").read_text(encoding="utf-8"))["items"]

    past_sets = []
    for gid, label in RECENT_PAST_IDS:
        data = json.loads((ROOT / "site" / "data" / "quiz" / f"{gid}.json").read_text(encoding="utf-8"))
        past_sets.append({"id": gid, "label": label, "items": data["items"]})

    docs: list[tuple[str, str]] = [
        ("00_출제범위_기출패턴_조직구조", build_00_scope_and_patterns(past_sets, kb_items)),
        ("01_2027_개정사항_출제1순위", build_01_revisions()),
        ("02_최근3개년_4급기출_및_해설", build_02_recent_past(past_sets, kb_items)),
    ]

    for fname, title, law_names in LAW_GROUPS:
        docs.append((fname, build_law_group_md(fname, title, law_names, regs_by_name)))

    docs.append(("07_취약유형_오답노트", build_07_wrong_note()))

    print("=== Google Drive / 제미나이 에이전트 출제 소스 생성 결과 ===")
    total_md_bytes = 0
    total_docx_bytes = 0
    for stem, md_text in docs:
        md_path = OUT_MD / f"{stem}.md"
        docx_path = OUT_DOCX / f"{stem}.docx"
        md_path.write_text(md_text, encoding="utf-8")
        markdown_to_docx(md_text, docx_path)
        msz = md_path.stat().st_size
        dsz = docx_path.stat().st_size
        total_md_bytes += msz
        total_docx_bytes += dsz
        print(f"  {stem}: .md {msz/1024:6.1f} KB | .docx {dsz/1024:6.1f} KB")

    prompt_path = OUT_ROOT / "PROMPT_제미나이_에이전트.md"
    prompt_text = build_prompt_md()
    prompt_path.write_text(prompt_text, encoding="utf-8")
    print(f"  PROMPT_제미나이_에이전트.md: {prompt_path.stat().st_size/1024:5.1f} KB")
    print(f"합계: .md {total_md_bytes/1024:.1f} KB | .docx {total_docx_bytes/1024:.1f} KB")


if __name__ == "__main__":
    main()
