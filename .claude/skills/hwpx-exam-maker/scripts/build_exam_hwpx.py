#!/usr/bin/env python3
"""Generate Korean exam HWPX files (question and/or answer sheets) from JSON."""

from __future__ import annotations

import argparse
import copy
import datetime
import json
import sys
import zipfile
from pathlib import Path
from typing import Any

from lxml import etree

HP_NS = "http://www.hancom.co.kr/hwpml/2011/paragraph"
HH_NS = "http://www.hancom.co.kr/hwpml/2011/head"
OPF_NS = "http://www.idpf.org/2007/opf/"

HP = f"{{{HP_NS}}}"
HH = f"{{{HH_NS}}}"
OPF = f"{{{OPF_NS}}}"

CHAR_NORMAL = "9"
COLUMN_WIDTH_HWP = 25229
DEFAULT_AUTHOR = "전권능"
CIRCLED_DIGITS = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"]


def _hp(tag: str, **attrs: str) -> etree._Element:
    return etree.Element(f"{HP}{tag}", attrs)


def _sub_hp(parent: etree._Element, tag: str, **attrs: str) -> etree._Element:
    return etree.SubElement(parent, f"{HP}{tag}", attrs)


def _make_run(char_pr_id: str, text: str | None = None) -> etree._Element:
    run = _hp("run", charPrIDRef=char_pr_id)
    t = _sub_hp(run, "t")
    if text:
        t.text = text
    return run


def _make_p(
    runs: list[tuple[str, str]],
    para_pr_id: str = "0",
    style_id: str = "0",
    page_break: bool = False,
    column_break: bool = False,
) -> etree._Element:
    p = _hp(
        "p",
        id="0",
        paraPrIDRef=para_pr_id,
        styleIDRef=style_id,
        pageBreak="1" if page_break else "0",
        columnBreak="1" if column_break else "0",
        merged="0",
    )
    if not runs:
        p.append(_make_run(CHAR_NORMAL, ""))
    else:
        for char_id, txt in runs:
            p.append(_make_run(char_id, txt))
    return p


def _blank_p(
    char_pr_id: str = CHAR_NORMAL,
    page_break: bool = False,
    column_break: bool = False,
) -> etree._Element:
    return _make_p([(char_pr_id, "")], page_break=page_break, column_break=column_break)


def _estimate_lines(lines: list[str], chars_per_line: int = 26) -> int:
    total = 0
    for line in lines:
        total += max(1, (len(line) + chars_per_line - 1) // chars_per_line)
    return max(1, total)


def _make_box_table(
    lines: list[str],
    tbl_id: int,
    z_order: int,
    char_pr_id: str = CHAR_NORMAL,
    chars_per_line: int = 26,
    height_per_line: int = 1950,
    height_pad: int = 400,
) -> etree._Element:
    """Create a 1x1 bordered box table matching the template's box style."""
    p = _make_p([])
    # Replace empty run with table run
    p.remove(p[0])
    run = _sub_hp(p, "run", charPrIDRef=char_pr_id)

    est_lines = _estimate_lines(lines, chars_per_line=chars_per_line)
    height = max(2000, est_lines * height_per_line + height_pad)

    tbl = _sub_hp(
        run,
        "tbl",
        id=str(tbl_id),
        zOrder=str(z_order),
        numberingType="TABLE",
        textWrap="TOP_AND_BOTTOM",
        textFlow="BOTH_SIDES",
        lock="0",
        dropcapstyle="None",
        pageBreak="CELL",
        repeatHeader="1",
        rowCnt="1",
        colCnt="1",
        cellSpacing="0",
        borderFillIDRef="4",
        noAdjust="0",
    )
    _sub_hp(
        tbl,
        "sz",
        width=str(COLUMN_WIDTH_HWP),
        widthRelTo="ABSOLUTE",
        height=str(height),
        heightRelTo="ABSOLUTE",
        protect="0",
    )
    _sub_hp(
        tbl,
        "pos",
        treatAsChar="0",
        affectLSpacing="0",
        flowWithText="1",
        allowOverlap="0",
        holdAnchorAndSO="0",
        vertRelTo="PARA",
        horzRelTo="COLUMN",
        vertAlign="TOP",
        horzAlign="LEFT",
        vertOffset="0",
        horzOffset="0",
    )
    _sub_hp(tbl, "outMargin", left="283", right="283", top="283", bottom="283")
    _sub_hp(tbl, "inMargin", left="510", right="510", top="141", bottom="141")

    tr = _sub_hp(tbl, "tr")
    tc = _sub_hp(
        tr,
        "tc",
        name="",
        header="0",
        hasMargin="0",
        protect="0",
        editable="0",
        dirty="0",
        borderFillIDRef="3",
    )
    sub_list = _sub_hp(
        tc,
        "subList",
        id="",
        textDirection="HORIZONTAL",
        lineWrap="BREAK",
        vertAlign="CENTER",
        linkListIDRef="0",
        linkListNextIDRef="0",
        textWidth="0",
        textHeight="0",
        hasTextRef="0",
        hasNumRef="0",
    )
    for line in lines or [""]:
        sub_list.append(_make_p([(char_pr_id, line)], para_pr_id="0", style_id="0"))

    _sub_hp(tc, "cellAddr", colAddr="0", rowAddr="0")
    _sub_hp(tc, "cellSpan", colSpan="1", rowSpan="1")
    _sub_hp(tc, "cellSz", width=str(COLUMN_WIDTH_HWP), height=str(height))
    _sub_hp(tc, "cellMargin", left="510", right="510", top="141", bottom="141")
    return p


def _normalize_col_widths(col_widths: list[int] | None, total_cols: int, target_width: int = 24942) -> list[int]:
    if not col_widths or len(col_widths) != total_cols:
        base = target_width // total_cols
        widths = [base] * total_cols
        widths[-1] += target_width - sum(widths)
        return widths
    total = sum(col_widths)
    if total <= 0:
        return _normalize_col_widths(None, total_cols, target_width)
    if total == target_width:
        return list(col_widths)
    scaled = [max(400, int(round(w * target_width / total))) for w in col_widths]
    diff = target_width - sum(scaled)
    scaled[-1] += diff
    return scaled


def _make_grid_table(
    table_spec: dict[str, Any],
    tbl_id: int,
    z_order: int,
    char_pr_id: str = CHAR_NORMAL,
    header_char_pr_id: str = CHAR_NORMAL,
) -> etree._Element:
    """Create a multi-row, multi-column table with optional colspan/rowspan/header styling."""
    rows_spec: list[list[Any]] = table_spec.get("rows", [])
    if not rows_spec:
        return _make_box_table([""], tbl_id, z_order, char_pr_id=char_pr_id)

    # Determine column count from first row or col_widths
    col_widths_raw = table_spec.get("col_widths")
    if col_widths_raw:
        total_cols = len(col_widths_raw)
    else:
        total_cols = sum(
            (cell.get("colspan", 1) if isinstance(cell, dict) else 1)
            for cell in rows_spec[0]
        )
    total_rows = len(rows_spec)
    col_widths = _normalize_col_widths(col_widths_raw, total_cols, target_width=24942)
    row_height_unit = int(table_spec.get("row_height", 1400))
    total_height = row_height_unit * total_rows

    p = _make_p([])
    p.remove(p[0])
    run = _sub_hp(p, "run", charPrIDRef=char_pr_id)

    tbl = _sub_hp(
        run,
        "tbl",
        id=str(tbl_id),
        zOrder=str(z_order),
        numberingType="TABLE",
        textWrap="TOP_AND_BOTTOM",
        textFlow="BOTH_SIDES",
        lock="0",
        dropcapstyle="None",
        pageBreak="CELL",
        repeatHeader="1",
        rowCnt=str(total_rows),
        colCnt=str(total_cols),
        cellSpacing="0",
        borderFillIDRef="3",
        noAdjust="0",
    )
    _sub_hp(
        tbl,
        "sz",
        width=str(sum(col_widths)),
        widthRelTo="ABSOLUTE",
        height=str(total_height),
        heightRelTo="ABSOLUTE",
        protect="0",
    )
    _sub_hp(
        tbl,
        "pos",
        treatAsChar="0",
        affectLSpacing="0",
        flowWithText="1",
        allowOverlap="0",
        holdAnchorAndSO="0",
        vertRelTo="PARA",
        horzRelTo="COLUMN",
        vertAlign="TOP",
        horzAlign="LEFT",
        vertOffset="0",
        horzOffset="0",
    )
    _sub_hp(tbl, "outMargin", left="283", right="283", top="283", bottom="283")
    _sub_hp(tbl, "inMargin", left="510", right="510", top="141", bottom="141")

    occupied: set[tuple[int, int]] = set()
    for r_idx, row_cells in enumerate(rows_spec):
        tr = _sub_hp(tbl, "tr")
        c_cursor = 0
        for cell_item in row_cells:
            while (r_idx, c_cursor) in occupied:
                c_cursor += 1
            if isinstance(cell_item, dict):
                text = str(cell_item.get("text", ""))
                colspan = int(cell_item.get("colspan", 1))
                rowspan = int(cell_item.get("rowspan", 1))
                is_header = bool(cell_item.get("header", False))
                align = str(cell_item.get("align", "center" if is_header else "left"))
            else:
                text = str(cell_item)
                colspan = 1
                rowspan = 1
                is_header = False
                align = "left"

            for dr in range(rowspan):
                for dc in range(colspan):
                    occupied.add((r_idx + dr, c_cursor + dc))

            cell_w = sum(col_widths[c_cursor : c_cursor + colspan])
            cell_h = row_height_unit * rowspan
            border_fill_id = "7" if is_header else "3"
            para_pr_id = "19" if align == "center" else ("20" if align == "left" else "0")

            tc = _sub_hp(
                tr,
                "tc",
                name="",
                header="1" if is_header else "0",
                hasMargin="0",
                protect="0",
                editable="0",
                dirty="0",
                borderFillIDRef=border_fill_id,
            )
            sub_list = _sub_hp(
                tc,
                "subList",
                id="",
                textDirection="HORIZONTAL",
                lineWrap="BREAK",
                vertAlign="CENTER",
                linkListIDRef="0",
                linkListNextIDRef="0",
                textWidth="0",
                textHeight="0",
                hasTextRef="0",
                hasNumRef="0",
            )
            cell_cid = header_char_pr_id if is_header else char_pr_id
            for line in text.splitlines() or [""]:
                sub_list.append(_make_p([(cell_cid, line)], para_pr_id=para_pr_id, style_id="0"))

            _sub_hp(tc, "cellAddr", colAddr=str(c_cursor), rowAddr=str(r_idx))
            _sub_hp(tc, "cellSpan", colSpan=str(colspan), rowSpan=str(rowspan))
            _sub_hp(tc, "cellSz", width=str(cell_w), height=str(cell_h))
            _sub_hp(tc, "cellMargin", left="510", right="510", top="141", bottom="141")
            c_cursor += colspan

    return p


def _format_choice(idx: int, text: str) -> str:
    stripped = text.strip()
    if stripped and stripped[0] in CIRCLED_DIGITS:
        return stripped
    prefix = CIRCLED_DIGITS[idx] if idx < len(CIRCLED_DIGITS) else f"({idx + 1})"
    return f"{prefix} {stripped}"


FONT_LANG_ATTRS = ("hangul", "latin", "hanja", "japanese", "other", "symbol", "user")


def _infer_font_weight(font_name: str) -> str:
    lower = font_name.lower()
    if "light" in lower:
        return "3"
    if "semibold" in lower or "bold" in lower:
        return "7"
    if "medium" in lower:
        return "6"
    return "5"


def _register_custom_fonts(header_root: etree._Element, font_cfg: dict[str, Any]) -> dict[str, str]:
    """Register requested font faces across all 7 <hh:fontface> groups without duplicates."""
    fontfaces = header_root.findall(f".//{HH}fontface")
    if not fontfaces:
        raise ValueError("header.xml does not contain any <hh:fontface>")

    body_name = str(font_cfg.get("body") or "Pretendard").strip()
    role_names = {
        "header": str(font_cfg.get("header") or body_name).strip(),
        "body": body_name,
        "medium": str(font_cfg.get("medium") or body_name).strip(),
        "light": str(font_cfg.get("light") or body_name).strip(),
    }

    # Build a unified name -> id map using the max existing id across all fontfaces.
    unique_names: list[str] = []
    for name in role_names.values():
        if name and name not in unique_names:
            unique_names.append(name)

    existing_name_to_id: dict[str, str] = {}
    max_id = -1
    for ff in fontfaces:
        for f in ff.findall(f"{HH}font"):
            fid = int(f.attrib["id"])
            if fid > max_id:
                max_id = fid
            face = f.attrib.get("face", "")
            if face and face not in existing_name_to_id:
                existing_name_to_id[face] = f.attrib["id"]

    name_to_id: dict[str, str] = {}
    next_id = max_id + 1
    for name in unique_names:
        if name in existing_name_to_id:
            name_to_id[name] = existing_name_to_id[name]
        else:
            name_to_id[name] = str(next_id)
            next_id += 1

    for ff in fontfaces:
        present_faces = {f.attrib.get("face", "") for f in ff.findall(f"{HH}font")}
        for name in unique_names:
            if name in present_faces:
                continue
            font_el = etree.SubElement(
                ff,
                f"{HH}font",
                id=name_to_id[name],
                face=name,
                type="TTF",
                isEmbedded="0",
            )
            etree.SubElement(
                font_el,
                f"{HH}typeInfo",
                familyType="FCAT_GOTHIC",
                weight=_infer_font_weight(name),
                proportion="4",
                contrast="0",
                strokeVariation="1",
                armStyle="1",
                letterform="1",
                midline="1",
                xHeight="1",
            )
        ff.attrib["fontCnt"] = str(len(ff.findall(f"{HH}font")))

    return {role: name_to_id[name] for role, name in role_names.items()}


def _set_font_ref(char_pr: etree._Element, font_id: str) -> None:
    font_ref = char_pr.find(f"{HH}fontRef")
    if font_ref is None:
        font_ref = etree.SubElement(char_pr, f"{HH}fontRef")
    for attr in FONT_LANG_ATTRS:
        font_ref.attrib[attr] = font_id


def _inject_answer_char_styles(
    header_root: etree._Element,
    font_cfg: dict[str, Any] | None = None,
) -> dict[str, str]:
    """Clone charPr id='9' in header.xml to add normal/bold/red/explanation styles."""
    char_props = header_root.find(f".//{HH}charProperties")
    if char_props is None:
        raise ValueError("header.xml does not contain <hh:charProperties>")

    base_cp = char_props.find(f"{HH}charPr[@id='9']")
    if base_cp is None:
        base_cp = char_props.find(f"{HH}charPr")
    if base_cp is None:
        raise ValueError("header.xml does not contain any <hh:charPr>")

    existing_ids = [int(cp.attrib["id"]) for cp in char_props.findall(f"{HH}charPr")]
    next_id = max(existing_ids) + 1

    def clone_style(
        color: str,
        height: str | None = None,
        bold: bool = False,
        font_id: str | None = None,
    ) -> str:
        nonlocal next_id
        cp = copy.deepcopy(base_cp)
        sid = str(next_id)
        next_id += 1
        cp.attrib["id"] = sid
        cp.attrib["textColor"] = color
        if height is not None:
            cp.attrib["height"] = height
        if font_id is not None:
            _set_font_ref(cp, font_id)
        existing_bold = cp.find(f"{HH}bold")
        if bold and existing_bold is None:
            etree.SubElement(cp, f"{HH}bold")
        elif not bold and existing_bold is not None:
            cp.remove(existing_bold)
        char_props.append(cp)
        return sid

    if font_cfg:
        font_ids = _register_custom_fonts(header_root, font_cfg)
        body_height = str(int(font_cfg.get("body_height", 1100)))
        explain_height = str(int(font_cfg.get("explain_height", 1000)))
        note_height = str(int(font_cfg.get("note_height", 1000)))

        # Update header cell charPr (id='7') and default empty paragraph charPr (id='0')
        hdr_cp = char_props.find(f"{HH}charPr[@id='7']")
        if hdr_cp is not None:
            _set_font_ref(hdr_cp, font_ids["header"])
        def_cp = char_props.find(f"{HH}charPr[@id='0']")
        if def_cp is not None:
            _set_font_ref(def_cp, font_ids["body"])

        styles = {
            "normal": clone_style("#000000", height=body_height, bold=False, font_id=font_ids["body"]),
            "medium": clone_style("#000000", height=body_height, bold=False, font_id=font_ids["medium"]),
            "note": clone_style("#000000", height=note_height, bold=False, font_id=font_ids["light"]),
            "bold_black": clone_style("#000000", height=body_height, bold=True, font_id=font_ids["header"]),
            "bold_red": clone_style("#CC0000", height=body_height, bold=True, font_id=font_ids["header"]),
            "explain": clone_style("#CC0000", height=explain_height, bold=False, font_id=font_ids["body"]),
        }
    else:
        styles = {
            "normal": CHAR_NORMAL,
            "medium": CHAR_NORMAL,
            "note": CHAR_NORMAL,
            "bold_black": clone_style("#000000", bold=True),
            "bold_red": clone_style("#CC0000", bold=True),
            "explain": clone_style("#CC0000", height="1100", bold=False),
        }

    char_props.attrib["itemCnt"] = str(len(char_props.findall(f"{HH}charPr")))
    return styles


def _update_header_table(p0: etree._Element, title: str, date_str: str, author: str) -> None:
    """Update the 2x2 page header table inside paragraph 0."""
    tcs = p0.findall(f".//{HP}header//{HP}tbl//{HP}tc")
    if len(tcs) < 3:
        raise ValueError("Template header table does not have expected 3+ cells")

    replacements = {
        (0, 0): title,
        (0, 1): f"출제일 : {date_str}",
        (1, 1): f"출제자 : {author}",
    }
    for tc in tcs:
        addr = tc.find(f"{HP}cellAddr")
        if addr is None:
            continue
        col = int(addr.attrib.get("colAddr", "-1"))
        row = int(addr.attrib.get("rowAddr", "-1"))
        if (col, row) not in replacements:
            continue
        p = tc.find(f".//{HP}p")
        if p is None:
            continue
        # Remove stale linesegarray so Hangul recalculates layout cleanly
        for lsa in p.findall(f"{HP}linesegarray"):
            p.remove(lsa)
        runs = p.findall(f"{HP}run")
        if not runs:
            p.append(_make_run("7", replacements[(col, row)]))
        else:
            for r in runs[1:]:
                p.remove(r)
            t = runs[0].find(f"{HP}t")
            if t is None:
                t = _sub_hp(runs[0], "t")
            t.text = replacements[(col, row)]


def _normalize_lines(val: Any) -> list[str]:
    if val is None:
        return []
    if isinstance(val, list):
        out: list[str] = []
        for item in val:
            out.extend(str(item).splitlines() or [""])
        return out
    return str(val).splitlines() or [""]


def _render_question_paragraphs(
    q: dict[str, Any],
    idx: int,
    mode: str,
    styles: dict[str, str],
    tbl_counter: list[int],
    preview_lines: list[str],
    body_height: int = 1300,
) -> list[etree._Element]:
    """Build all <hp:p> elements for a single question."""
    elems: list[etree._Element] = []
    num = q.get("num", idx + 1)
    qtype = str(q.get("type", "blank")).lower()
    prompt = str(q.get("prompt", "")).strip()
    page_brk = bool(q.get("page_break_before", False))
    col_brk = bool(q.get("column_break_before", False))
    blank_after = int(q.get("blank_lines_after", 1))
    is_answer = mode == "answer"
    normal_style = styles.get("normal", CHAR_NORMAL)
    medium_style = styles.get("medium", normal_style)
    note_style = styles.get("note", normal_style)
    compact_box = body_height <= 1150

    def next_tbl_id() -> tuple[int, int]:
        tid = tbl_counter[0]
        z = tbl_counter[1]
        tbl_counter[0] += 1
        tbl_counter[1] += 1
        return tid, z

    if qtype == "ox":
        suffix = str(q.get("ox_suffix", " (O/X)"))
        ans = str(q.get("answer", "")).strip()
        if is_answer and ans:
            runs = [(normal_style, f"{num}. {prompt} "), (styles["bold_red"], f"( {ans} )")]
            preview_lines.append(f"{num}. {prompt} ( {ans} )")
        else:
            runs = [(normal_style, f"{num}. {prompt}{suffix}")]
            preview_lines.append(f"{num}. {prompt}{suffix}")
        elems.append(_make_p(runs, page_break=page_brk, column_break=col_brk))
    else:
        stem = f"{num}. {prompt}"
        elems.append(_make_p([(normal_style, stem)], page_break=page_brk, column_break=col_brk))
        preview_lines.append(stem)

        if q.get("box") is not None:
            box_lines = _normalize_lines(q["box"])
            tid, z = next_tbl_id()
            if compact_box:
                elems.append(
                    _make_box_table(
                        box_lines,
                        tid,
                        z,
                        char_pr_id=normal_style,
                        chars_per_line=29,
                        height_per_line=1650,
                        height_pad=350,
                    )
                )
            else:
                elems.append(_make_box_table(box_lines, tid, z, char_pr_id=normal_style))
            preview_lines.extend(box_lines)

        if q.get("table") is not None:
            tid, z = next_tbl_id()
            elems.append(
                _make_grid_table(
                    q["table"],
                    tid,
                    z,
                    char_pr_id=normal_style,
                    header_char_pr_id=medium_style,
                )
            )
            for r in q["table"].get("rows", []):
                preview_lines.append(
                    " | ".join(str(c.get("text", "") if isinstance(c, dict) else c) for c in r)
                )

        if q.get("note"):
            for nline in _normalize_lines(q["note"]):
                elems.append(_make_p([(note_style, nline)]))
                preview_lines.append(nline)

        if qtype == "mcq":
            choices = [str(c) for c in q.get("choices", [])]
            ans_val = q.get("answer")
            if isinstance(ans_val, list):
                ans_set = {int(a) for a in ans_val}
            elif ans_val is not None and str(ans_val).strip().isdigit():
                ans_set = {int(str(ans_val).strip())}
            else:
                ans_set = set()

            if q.get("choices_inline", False):
                runs: list[tuple[str, str]] = []
                ptext: list[str] = []
                for c_idx, c_text in enumerate(choices):
                    formatted = _format_choice(c_idx, c_text)
                    sep = "  " if c_idx > 0 else ""
                    if sep:
                        runs.append((normal_style, sep))
                    cid = styles["bold_red"] if (is_answer and (c_idx + 1) in ans_set) else normal_style
                    runs.append((cid, formatted))
                    ptext.append(formatted)
                elems.append(_make_p(runs))
                preview_lines.append("  ".join(ptext))
            else:
                for c_idx, c_text in enumerate(choices):
                    formatted = _format_choice(c_idx, c_text)
                    cid = styles["bold_red"] if (is_answer and (c_idx + 1) in ans_set) else normal_style
                    elems.append(_make_p([(cid, formatted)]))
                    preview_lines.append(formatted)
        elif qtype == "blank" and is_answer:
            ans_val = q.get("answer", "")
            if isinstance(ans_val, list):
                ans_str = ", ".join(str(a) for a in ans_val)
            else:
                ans_str = str(ans_val)
            if ans_str:
                ans_line = f"정답 : {ans_str}"
                elems.append(_make_p([(styles["bold_red"], ans_line)]))
                preview_lines.append(ans_line)

    if is_answer and q.get("explanation"):
        for idx_e, eline in enumerate(_normalize_lines(q["explanation"])):
            prefix = "해설 : " if idx_e == 0 else "       "
            full_line = f"{prefix}{eline}"
            elems.append(_make_p([(styles["explain"], full_line)]))
            preview_lines.append(full_line)

    for _ in range(max(0, blank_after)):
        elems.append(_blank_p(char_pr_id=normal_style))

    return elems


def _update_content_hpf(hpf_root: etree._Element, author: str) -> None:
    now_iso = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for meta in hpf_root.findall(f".//{OPF}meta"):
        name = meta.attrib.get("name")
        if name == "creator":
            meta.text = author
        elif name in ("CreatedDate", "ModifiedDate"):
            meta.text = now_iso


def build_hwpx(exam: dict[str, Any], template_path: Path, out_path: Path, mode: str) -> None:
    title = str(exam.get("title", "직원운영규정")).strip()
    date_str = str(exam.get("date") or datetime.date.today().isoformat()).strip()
    author = str(exam.get("author") or DEFAULT_AUTHOR).strip()
    questions: list[dict[str, Any]] = exam.get("questions", [])

    with zipfile.ZipFile(template_path, "r") as zin:
        entries = {info.filename: (info, zin.read(info.filename)) for info in zin.infolist()}

    header_root = etree.fromstring(entries["Contents/header.xml"][1])
    section_root = etree.fromstring(entries["Contents/section0.xml"][1])
    hpf_root = etree.fromstring(entries["Contents/content.hpf"][1])

    font_cfg = exam.get("font")
    if isinstance(font_cfg, dict):
        body_height = int(font_cfg.get("body_height", 1100))
    else:
        font_cfg = None
        body_height = 1300

    styles = _inject_answer_char_styles(header_root, font_cfg=font_cfg)

    # Keep only P00 (secPr + colPr + header) in section0.xml
    if len(section_root) == 0:
        raise ValueError("Template section0.xml has no paragraphs")
    p0 = section_root[0]
    for child in list(section_root)[1:]:
        section_root.remove(child)

    _update_header_table(p0, title, date_str, author)

    tbl_counter = [1300000001, 1]
    preview_lines = [title, f"출제일 : {date_str}    출제자 : {author}", ""]
    for idx, q in enumerate(questions):
        q_elems = _render_question_paragraphs(
            q, idx, mode, styles, tbl_counter, preview_lines, body_height=body_height
        )
        for el in q_elems:
            section_root.append(el)

    _update_content_hpf(hpf_root, author)

    xml_kwargs = {"xml_declaration": True, "encoding": "UTF-8", "standalone": True}
    updated_bytes: dict[str, bytes] = {
        "Contents/header.xml": etree.tostring(header_root, **xml_kwargs),
        "Contents/section0.xml": etree.tostring(section_root, **xml_kwargs),
        "Contents/content.hpf": etree.tostring(hpf_root, **xml_kwargs),
        "Preview/PrvText.txt": "\r\n".join(preview_lines).encode("utf-8"),
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    ordered_names = [
        "mimetype",
        "version.xml",
        "Contents/header.xml",
        "Contents/section0.xml",
        "Contents/content.hpf",
        "settings.xml",
        "META-INF/container.xml",
        "META-INF/container.rdf",
        "META-INF/manifest.xml",
        "Preview/PrvText.txt",
    ]
    # Add any remaining template entries except stale PrvImage.png
    for fname in entries:
        if fname not in ordered_names and fname != "Preview/PrvImage.png":
            ordered_names.append(fname)

    with zipfile.ZipFile(out_path, "w") as zout:
        for fname in ordered_names:
            if fname not in entries and fname not in updated_bytes:
                continue
            data = updated_bytes.get(fname) if fname in updated_bytes else entries[fname][1]
            compress = (
                zipfile.ZIP_STORED
                if fname in ("mimetype", "version.xml")
                else zipfile.ZIP_DEFLATED
            )
            zinfo = zipfile.ZipInfo(filename=fname, date_time=datetime.datetime.now().timetuple()[:6])
            zinfo.compress_type = compress
            zout.writestr(zinfo, data)


def verify_hwpx(
    path: Path,
    expected_title: str,
    expected_date: str,
    expected_author: str,
    expected_fonts: list[str] | None = None,
) -> list[str]:
    """Validate structural integrity of generated HWPX file. Returns list of error strings."""
    errors: list[str] = []
    if not path.exists():
        return [f"Missing file: {path}"]

    with zipfile.ZipFile(path, "r") as z:
        bad = z.testzip()
        if bad is not None:
            errors.append(f"Corrupt ZIP entry: {bad}")

        infos = z.infolist()
        if not infos or infos[0].filename != "mimetype":
            errors.append("First ZIP entry is not 'mimetype'")
        else:
            if infos[0].compress_type != zipfile.ZIP_STORED:
                errors.append("'mimetype' must use ZIP_STORED")
            if z.read("mimetype") != b"application/hwp+zip":
                errors.append("Unexpected 'mimetype' content")

        try:
            header_root = etree.fromstring(z.read("Contents/header.xml"))
            section_root = etree.fromstring(z.read("Contents/section0.xml"))
            etree.fromstring(z.read("Contents/content.hpf"))
        except Exception as exc:
            errors.append(f"XML parse error: {exc}")
            return errors

        char_props = header_root.find(f".//{HH}charProperties")
        if char_props is None:
            errors.append("Missing <hh:charProperties>")
        else:
            actual_cnt = len(char_props.findall(f"{HH}charPr"))
            declared_cnt = int(char_props.attrib.get("itemCnt", "-1"))
            if actual_cnt != declared_cnt:
                errors.append(f"charProperties itemCnt={declared_cnt} != actual {actual_cnt}")

        for ff in header_root.findall(f".//{HH}fontface"):
            lang = ff.attrib.get("lang", "?")
            actual_fcnt = len(ff.findall(f"{HH}font"))
            declared_fcnt = int(ff.attrib.get("fontCnt", "-1"))
            if actual_fcnt != declared_fcnt:
                errors.append(f"fontface[{lang}] fontCnt={declared_fcnt} != actual {actual_fcnt}")
            if expected_fonts and lang in ("HANGUL", "LATIN"):
                present = {f.attrib.get("face", "") for f in ff.findall(f"{HH}font")}
                for fname in expected_fonts:
                    if fname not in present:
                        errors.append(f"fontface[{lang}] missing expected font: {fname!r}")

        tbl_ids = [t.attrib.get("id") for t in section_root.findall(f".//{HP}tbl")]
        if len(tbl_ids) != len(set(tbl_ids)):
            errors.append("Duplicate table IDs found in section0.xml")

        header_text = "".join(t.text or "" for t in section_root[0].iter(f"{HP}t"))
        for token in (expected_title, expected_date, expected_author):
            if token not in header_text:
                errors.append(f"Header missing expected token: {token!r}")

        try:
            prv = z.read("Preview/PrvText.txt").decode("utf-8")
            if not prv.strip():
                errors.append("Preview/PrvText.txt is empty")
        except Exception as exc:
            errors.append(f"Preview/PrvText.txt error: {exc}")

    return errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build exam .hwpx files from JSON.")
    parser.add_argument("input", nargs="?", help="Path to exam JSON file")
    parser.add_argument("--input", dest="input_opt", help="Path to exam JSON file")
    parser.add_argument(
        "--template",
        default=str(Path(__file__).resolve().parent.parent / "resources" / "template.hwpx"),
        help="Path to template .hwpx",
    )
    parser.add_argument("--out-dir", default=".", help="Output directory")
    parser.add_argument("--prefix", default=None, help="Output filename prefix")
    parser.add_argument("--mode", choices=("question", "answer", "both"), default="both")
    parser.add_argument("--no-verify", action="store_true", help="Skip post-build verification")
    args = parser.parse_args(argv)

    input_path_str = args.input_opt or args.input
    if not input_path_str:
        parser.error("An input JSON file is required.")

    input_path = Path(input_path_str)
    exam = json.loads(input_path.read_text(encoding="utf-8"))

    title = str(exam.get("title", "직원운영규정")).strip()
    date_str = str(exam.get("date") or datetime.date.today().isoformat()).strip()
    author = str(exam.get("author") or DEFAULT_AUTHOR).strip()
    compact_date = date_str.replace("-", "").replace(".", "").replace(" ", "")
    prefix = args.prefix or f"{compact_date} {title}({author})"

    out_dir = Path(args.out_dir)
    template_path = Path(args.template)
    modes = ["question", "answer"] if args.mode == "both" else [args.mode]

    font_cfg = exam.get("font")
    expected_fonts: list[str] | None = None
    if isinstance(font_cfg, dict):
        expected_fonts = []
        for role in ("header", "body", "medium", "light"):
            val = font_cfg.get(role)
            if val and str(val).strip() not in expected_fonts:
                expected_fonts.append(str(val).strip())

    generated: list[Path] = []
    for m in modes:
        suffix = "문제" if m == "question" else "정답"
        out_path = out_dir / f"{prefix} {suffix}.hwpx"
        build_hwpx(exam, template_path, out_path, m)
        generated.append(out_path)
        print(f"[OK] Generated: {out_path}")
        if not args.no_verify:
            errs = verify_hwpx(out_path, title, date_str, author, expected_fonts=expected_fonts)
            if errs:
                print(f"[FAIL] Verification errors for {out_path}:", file=sys.stderr)
                for e in errs:
                    print(f"  - {e}", file=sys.stderr)
                return 1
            print(f"[PASS] Verified: {out_path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
