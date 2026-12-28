"""Qwen3-TTS 로컬 파일럿: 보수운영규정 3종 샘플 MP3(64kbps 모노) 및 비교 청취 HTML 생성.

실행 예 (D: 격리 환경):
  $env:HF_HOME="D:\\tts-qwen\\hf-cache"
  D:\\tts-qwen\\venv\\Scripts\\python.exe -X utf8 tools/tts_qwen_sample.py --list-speakers
  D:\\tts-qwen\\venv\\Scripts\\python.exe -X utf8 tools/tts_qwen_sample.py

출력: audio/.cache/tts-samples/ (Git 제외)
  - 01_원문낭독_보수15조.mp3
  - 02_실전QA함정_보수3조_15조.mp3
  - 03_2인팟캐스트_보수15조.mp3
  - index.html (브라우저 비교 청취 페이지)
  - report.json (실측 VRAM·생성시간·RTF·오디오 길이·크기)

주의: RTX 2070 (Turing, Compute 7.5) 은 BF16·FlashAttention 2 미지원이므로
      반드시 FP16 + sdpa(또는 eager 폴백)로 로드한다.
"""
import argparse
import hashlib
import html
import inspect
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import soundfile as sf

import types

# 저장소 루트 임포트 경로 추가 (tools/tts_build.py 의 spoken/ordinals 재사용)
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT / "tools") not in sys.path:
    sys.path.insert(0, str(ROOT / "tools"))

# D: 전용 Qwen venv 에는 edge_tts 가 없으므로 텍스트 정규화 함수 임포트 시에만 스텁 허용
if "edge_tts" not in sys.modules:
    try:
        import edge_tts  # noqa: F401
    except ModuleNotFoundError:
        sys.modules["edge_tts"] = types.ModuleType("edge_tts")

import tts_build as tb  # noqa: E402

DEFAULT_MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice"
DEFAULT_OUT = ROOT / "audio" / ".cache" / "tts-samples"
TARGET_SR = 24000
MP3_BITRATE = "64k"

# 화자 후보 우선순위 (get_supported_speakers() 결과와 대조해 자동 매핑)
FEMALE_PREFS = ["Sohee", "sohee", "Vivian", "vivian", "Serena", "serena", "Ono_Anna", "ono_anna"]
MALE_PREFS = ["Ryan", "ryan", "Ethan", "ethan", "Aiden", "aiden", "Uncle_Fu", "uncle_fu", "Dylan", "dylan", "Eric", "eric"]


def build_scripts():
    """보수운영규정 원문·기출 근거 DB(kbq.py art 보수운영규정:3, :15) 기반 3종 샘플 대본.

    각 항목: (role, text, gap_sec, display_label)
      role: 'A' (메인 내레이터/해설자, 여성 우선) | 'B' (질문자/후배, 남성 우선)
      display_label: 비교 HTML 대본 표시용
    """
    # 1. 원문 정밀 낭독: 보수운영규정 제15조(가계보전수당 / 가족수당) ①~⑦ 전체
    s1 = [
        ("A", "보수운영규정 제15조, 가계보전수당, 가족수당.", 0.6, "머리"),
        ("A", "제1항. 직원 및 고용원으로서 부양가족이 있는 자에 대하여는 별표 제6호에 의한 가족수당을 지급하되, 부양가족의 수는 4인 이내로 한다. 다만, 자녀의 경우에는 부양가족의 수가 4인을 초과하더라도 가족수당을 지급한다.", 0.8, "제1항"),
        ("A", "제2항. 제1항에서 부양가족이란 부양의무를 가진 직원 및 고용원과 주민등록표상 세대를 같이 하는 자로서 해당 직원 및 고용원의 주소 또는 거소에서 현실적으로 생계를 같이 하는 다음 각 호의 어느 하나에 해당하는 자를 말한다. 다만, 취학, 요양 또는 주거의 형편이나 직원 및 고용원의 근무형편에 의하여 직원 및 고용원과 별거하고 있는 가족, 즉 제1호에 해당하는 사람, 제2호에 해당하는 사람 중 직원의 배우자와 세대를 같이 하는 사람, 제3호에 해당하는 사람 중 직원 본인과 배우자의 자녀로 한정한다, 은 부양가족에 포함한다.", 0.8, "제2항 본문·단서"),
        ("A", "제1호. 배우자.", 0.5, "제2항 제1호"),
        ("A", "제2호. 본인 및 배우자의 60세, 여성인 경우에는 55세 이상의 직계존속 및 60세 미만의 직계존속 중 장애상태의 정도가 심한 자.", 0.6, "제2항 제2호"),
        ("A", "제3호. 20세 미만의 직계비속 및 20세 이상의 직계비속 중 장애상태의 정도가 심한 자.", 0.6, "제2항 제3호"),
        ("A", "제4호. 본인 및 배우자의 부모가 사망하거나 장애상태의 정도가 심한 자인 경우 본인 및 배우자의 20세 미만의 형제자매 및 20세 이상의 형제자매 중 장애상태의 정도가 심한 자.", 0.8, "제2항 제4호"),
        ("A", "제3항. 제2항 제2호 내지 제3호, 제4호의 규정에 의한 장애상태의 정도가 심한 자란, 공무원연금법 시행령 제54조의 규정에 의한 장애등급 제1급 내지 제6급에 해당하는 자를 말한다.", 0.8, "제3항"),
        ("A", "제4항. 제1항의 규정에 불구하고 동일한 부양가족에 대하여 부양하는 직원 및 고용원이 2인 이상일 때 또는 부부가 직원 및 고용원인 때에는 그 중 1인의 직원 및 고용원에게만 수당을 지급한다.", 0.8, "제4항"),
        ("A", "제5항. 가족수당을 지급받고자 하는 직원 및 고용원, 국외파견 등의 사유로 국내에 거주하지 아니하는 직원 및 고용원은 그의 가족, 은 부양가족신고서를 기관장 또는 소속기관장에게 제출하여야 한다. 단, 부양가족 신고를 한 달로부터 가족수당을 지급하며 소급하여 지급하지 아니한다.", 0.8, "제5항"),
        ("A", "제6항. 가족수당은 그 지급사유가 발생한 날이 속하는 달부터 소멸한 날이 속하는 달분까지 지급한다.", 0.8, "제6항"),
        ("A", "제7항. 기관장 또는 소속기관장은 소속 직원 및 고용원이 거짓으로 제1항의 수당을 지급 받은 때에는 그 지급받은 수당에 해당하는 금액을 변상하도록 하고, 해당 직원 및 고용원에 대하여는 1년의 범위 안에서 가족수당의 지급을 정지한다.", 0.6, "제7항"),
    ]

    # 2. 실전 Q&A + 기출 함정: Q(B) → 3.0초 공백 → A(A) → 0.8초 → 함정(B) → 1.5초
    s2 = [
        ("A", "보수운영규정 실전 큐앤에이, 기출 함정 점검입니다. 질문을 듣고 삼 초 안에 떠올려 보세요.", 1.0, "오프닝"),
        ("B", "첫 번째 문제입니다. 보수운영규정 제3조에서 말하는 보수, 즉 통상임금에 포함되는 항목은 무엇입니까?", 3.0, "Q1 (제3조)"),
        ("A", "봉급과 업무수당, 위험수당, 장기근속수당, 출납수당, 전산업무수당, 직급보조비, 처우개선비, 직책보조비, 의사 및 약사 등 확보조정비, 상여수당 월할금액입니다.", 0.8, "A1"),
        ("B", "잠깐, 기출 함정! 실제 기출에서는 이 목록에 가족수당을 끼워 넣어 오답을 만들었습니다. 가족수당은 통상임금에 포함되지 않습니다.", 1.5, "함정1"),
        ("B", "두 번째 문제입니다. 제3조의 초임급 정의와, 상여수당 지급기준액에서 제외하는 세 가지 항목은 무엇입니까?", 3.0, "Q2 (제3조)"),
        ("A", "초임급은 임용될 때에 최초로 확정될 호봉의 봉급액을 말합니다. 그리고 상여수당 지급기준액은 통상임금 중 직책보조비, 의사 및 약사 등 확보조정비, 상여수당 월할금액을 제외한 금액입니다.", 0.8, "A2"),
        ("B", "잠깐, 기출 함정! 초임급의 봉급액을 보수액으로 바꾸고, 제외 항목의 직책보조비를 직급보조비로 바꿔 출제했습니다. 직책보조비, 꼭 구별하세요.", 1.5, "함정2"),
        ("B", "세 번째 문제입니다. 제15조 가족수당에서 부양가족 수의 한도와, 그 한도를 초과해도 지급하는 예외 대상은 누구입니까?", 3.0, "Q3 (제15조)"),
        ("A", "부양가족의 수는 사 인 이내로 합니다. 다만, 자녀의 경우에는 부양가족의 수가 사 인을 초과하더라도 가족수당을 지급합니다.", 0.8, "A3"),
        ("B", "잠깐, 기출 함정! 예외 대상인 자녀를 직계존속 중 오십오 세 이상의 여자로 바꿔 출제했습니다. 사 인 초과 예외는 오직 자녀입니다.", 1.5, "함정3"),
        ("B", "네 번째 문제입니다. 가족수당은 언제부터 지급하며, 거짓으로 지급받았을 때의 제재는 무엇입니까?", 3.0, "Q4 (제15조)"),
        ("A", "부양가족 신고를 한 달로부터 지급하며 소급하여 지급하지 않습니다. 거짓으로 지급받은 때에는 해당 금액을 변상하도록 하고, 일 년의 범위 안에서 가족수당의 지급을 정지합니다.", 0.8, "A4"),
        ("B", "잠깐, 기출 함정! 지급정지 기간 일 년을 이 년으로 바꿔 낸 문제가 있습니다. 일 년의 범위 안, 정확히 기억하세요.", 0.6, "함정4"),
    ]

    # 3. 2인 팟캐스트 해설 라디오: 보수운영규정 제15조 가족수당
    s3 = [
        ("B", "선배님, 오늘 출근길 라디오는 보수운영규정 제15조 가족수당이네요. 이거 시험에 진짜 자주 나오죠?", 0.5, "진행"),
        ("A", "맞아요. 제15조만 기출에 여덟 번이나 연결됐어요. 딱 세 덩어리로만 잡으면 절대 안 헷갈립니다. 먼저 인원 한도부터 볼까요?", 0.5, "해설"),
        ("B", "네, 부양가족은 최대 사 인까지죠?", 0.45, "질문"),
        ("A", "원칙은 사 인 이내인데, 예외가 딱 하나 있어요. 바로 자녀! 자녀는 사 인을 초과하더라도 가족수당을 지급합니다. 기출에서 이걸 오십오 세 이상 여성 직계존속으로 슬쩍 바꿔 냈으니까 주의하세요.", 0.55, "해설"),
        ("B", "오, 그럼 부모님이나 배우자랑 떨어져 사는 경우에는 아예 못 받나요?", 0.5, "질문"),
        ("A", "좋은 질문이에요. 원칙은 주민등록표상 세대와 현실 생계를 같이해야 하지만, 취학이나 요양, 주거 또는 근무형편으로 별거 중이어도 인정되는 세 가지가 딱 정해져 있어요. 첫째 배우자, 둘째 직원의 배우자와 세대를 같이 하는 직계존속, 셋째 직원 본인과 배우자의 자녀. 딱 이 세 경우로 한정됩니다.", 0.6, "해설"),
        ("B", "형제자매는 별거하면 포함 안 되는 거네요. 그럼 부부가 둘 다 직원일 때는요?", 0.5, "질문"),
        ("A", "동일한 부양가족에 대해 직원이 두 명 이상이거나 부부가 직원일 때는 그중 한 명에게만 지급해요. 중복은 안 됩니다.", 0.55, "해설"),
        ("B", "마지막으로 신고 시기랑 부정수령 제재도 짚어 주세요!", 0.45, "질문"),
        ("A", "부양가족신고서를 낸 달부터 지급하고, 소급 지급은 절대 안 됩니다. 그리고 거짓으로 받았다면 받은 금액을 변상하고, 일 년의 범위 안에서 지급을 정지합니다. 기출에서 이 년으로 바꿔 낸 함정, 일 년으로 확실히 눌러 두세요.", 0.55, "해설"),
        ("B", "사 인 예외는 자녀, 별거는 배우자·배우자와 세대 같이 하는 존속·자녀, 신고는 소급 불가, 거짓 수령은 변상 플러스 일 년 정지. 오늘 정리 완벽했습니다!", 0.6, "마무리"),
    ]

    return [
        {
            "id": "01_원문낭독_보수15조",
            "title": "① 원문 정밀 낭독 — 보수운영규정 제15조(가족수당)",
            "desc": "단일 여성 내레이터(화자 A). 항·호 사이 0.5~0.8초 호흡.",
            "turns": s1,
            "instructs": {
                "A": "차분하고 명료한 한국어 아나운서 톤으로 규정 원문을 또박또박 읽어 주세요.",
                "B": "자연스럽고 또렷한 한국어 라디오 진행자 톤으로 말해 주세요.",
            },
        },
        {
            "id": "02_실전QA함정_보수3조_15조",
            "title": "② 실전 Q&A + 기출 함정 — 제3조·제15조",
            "desc": "질문(B) → 3초 공백(인출 시간) → 원문 정답(A) → 기출 함정 짚기(B).",
            "turns": s2,
            "instructs": {
                "A": "신뢰감 있고 차분한 강사 톤으로 핵심 정답을 정확하게 전달해 주세요.",
                "B": "또렷하고 활기찬 퀴즈 진행자 톤으로 질문하고 함정을 강조해 주세요.",
            },
        },
        {
            "id": "03_2인팟캐스트_보수15조",
            "title": "③ 2인 팟캐스트 해설 라디오 — 보수운영규정 제15조",
            "desc": "선배 해설자(A)와 후배 질문자(B)가 대화 템포(0.45~0.6초)로 핵심만 정리.",
            "turns": s3,
            "instructs": {
                "A": "친절하고 여유 있는 선배 팟캐스트 진행자처럼 자연스러운 대화 톤으로 설명해 주세요.",
                "B": "궁금해하며 호응하는 밝은 후배 진행자처럼 자연스럽게 대화해 주세요.",
            },
        },
    ]


def normalize_for_qwen(text):
    """기존 tts_build.spoken() 재사용 + 추가 괄호/기호 정리."""
    s = tb.spoken(text)
    s = re.sub(r"\s*,\s*,+", ", ", s)
    s = re.sub(r"\s+([,.?!])", r"\1", s)
    return s.strip()


def load_model(model_id, device="cuda:0"):
    import torch
    from qwen_tts import Qwen3TTSModel

    fp_sig = inspect.signature(Qwen3TTSModel.from_pretrained)
    dtype_kw = "dtype" if "dtype" in fp_sig.parameters else "torch_dtype"
    base_kwargs = {
        "device_map": device,
        dtype_kw: torch.float16,
    }

    last_err = None
    for attn in ("sdpa", "eager"):
        try:
            kwargs = dict(base_kwargs)
            kwargs["attn_implementation"] = attn
            print(f"[로드 시도] model={model_id} {dtype_kw}=float16 attn={attn}")
            model = Qwen3TTSModel.from_pretrained(model_id, **kwargs)
            print(f"[로드 성공] attn={attn}")
            return model, attn
        except Exception as e:
            last_err = e
            print(f"[로드 실패] attn={attn}: {e}")

    # attn_implementation 인자 없이 재시도
    try:
        print(f"[로드 시도] model={model_id} (attn 기본값)")
        model = Qwen3TTSModel.from_pretrained(model_id, **base_kwargs)
        return model, "default"
    except Exception as e:
        raise RuntimeError(f"모델 로드 실패: {last_err} / {e}") from e


def pick_speakers(model):
    speakers = []
    if hasattr(model, "get_supported_speakers"):
        try:
            speakers = list(model.get_supported_speakers() or [])
        except Exception as e:
            print(f"[경고] get_supported_speakers 실패: {e}")

    if not speakers:
        return "Sohee", "Ryan", []

    def choose(prefs, exclude=None):
        low_map = {s.lower(): s for s in speakers}
        for p in prefs:
            if p.lower() in low_map and low_map[p.lower()] != exclude:
                return low_map[p.lower()]
        for s in speakers:
            if s != exclude:
                return s
        return speakers[0]

    sp_a = choose(FEMALE_PREFS)
    sp_b = choose(MALE_PREFS, exclude=sp_a)
    return sp_a, sp_b, speakers


def peak_normalize(wav, target_db=-1.0):
    wav = np.asarray(wav, dtype=np.float32).reshape(-1)
    peak = float(np.max(np.abs(wav))) if wav.size else 0.0
    if peak < 1e-6:
        return wav
    target = 10.0 ** (target_db / 20.0)
    return (wav * (target / peak)).astype(np.float32)


def resample_linear(wav, src_sr, dst_sr):
    if src_sr == dst_sr:
        return wav.astype(np.float32)
    n_out = max(1, int(round(len(wav) * dst_sr / src_sr)))
    x_old = np.linspace(0.0, 1.0, len(wav), endpoint=False)
    x_new = np.linspace(0.0, 1.0, n_out, endpoint=False)
    return np.interp(x_new, x_old, wav).astype(np.float32)


def encode_mp3(wav_path, mp3_path):
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [
        ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(wav_path),
        "-ac", "1", "-ar", str(TARGET_SR),
        "-codec:a", "libmp3lame", "-b:a", MP3_BITRATE,
        str(mp3_path),
    ]
    subprocess.run(cmd, check=True)


def volumedetect(mp3_path):
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [
        ffmpeg, "-hide_banner", "-i", str(mp3_path),
        "-af", "volumedetect", "-f", "null", os.devnull,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    txt = proc.stderr + proc.stdout
    mean_m = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", txt)
    max_m = re.search(r"max_volume:\s*([-\d.]+)\s*dB", txt)
    return {
        "mean_volume_db": float(mean_m.group(1)) if mean_m else None,
        "max_volume_db": float(max_m.group(1)) if max_m else None,
    }


def synthesize_turn(model, text, speaker, instruct, use_instruct, cache_dir, model_id):
    key_raw = f"{model_id}|{speaker}|{instruct if use_instruct else ''}|{text}"
    key = hashlib.sha1(key_raw.encode("utf-8")).hexdigest()[:16]
    wav_cache = cache_dir / f"{key}.wav"
    if wav_cache.exists():
        wav, sr = sf.read(str(wav_cache), dtype="float32")
        return wav, sr, 0.0, True

    kwargs = {
        "text": text,
        "language": "Korean",
        "speaker": speaker,
    }
    if use_instruct and instruct:
        kwargs["instruct"] = instruct

    t0 = time.perf_counter()
    wavs, sr = model.generate_custom_voice(**kwargs)
    elapsed = time.perf_counter() - t0
    wav = np.asarray(wavs[0], dtype=np.float32).reshape(-1)
    wav = peak_normalize(wav, target_db=-1.0)
    wav = resample_linear(wav, int(sr), TARGET_SR)
    sf.write(str(wav_cache), wav, TARGET_SR, subtype="PCM_16")
    return wav, TARGET_SR, elapsed, False


def write_html(out_dir, report):
    cards = []
    for item in report["samples"]:
        rows = "".join(
            f'<div class="turn role-{html.escape(t["role"])}">'
            f'<span class="badge">{html.escape(t["label"])} · {html.escape(t["speaker"])}</span>'
            f'<p>{html.escape(t["raw_text"])}</p>'
            f'<small>무음 {t["gap"]}s · 발화 {t["sec"]:.1f}s</small></div>'
            for t in item["turns"]
        )
        cards.append(
            f'<section class="card">'
            f'<h2>{html.escape(item["title"])}</h2>'
            f'<p class="desc">{html.escape(item["desc"])}</p>'
            f'<audio controls preload="metadata" src="{html.escape(item["mp3_name"])}"></audio>'
            f'<div class="meta">'
            f'길이 <b>{item["duration_sec"]:.1f}초</b> · '
            f'크기 <b>{item["size_kb"]:.1f}KB</b> · '
            f'평균 음량 <b>{item["mean_volume_db"]} dB</b> · '
            f'최대 음량 <b>{item["max_volume_db"]} dB</b> · '
            f'합성 <b>{item["gen_sec"]:.1f}초</b> (RTF {item["rtf"]:.2f})'
            f'</div>'
            f'<details><summary>대본 보기 ({len(item["turns"])}구간)</summary><div class="script">{rows}</div></details>'
            f'</section>'
        )

    doc = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Qwen3-TTS 보수운영규정 3종 샘플 비교</title>
<style>
  :root {{ color-scheme: light dark; }}
  body {{ font-family: system-ui, -apple-system, 'Malgun Gothic', sans-serif; max-width: 820px; margin: 0 auto; padding: 20px 16px 48px; line-height: 1.55; }}
  h1 {{ font-size: 22px; margin: 0 0 6px; }}
  .info {{ font-size: 13px; opacity: .8; margin-bottom: 20px; padding: 10px 12px; border: 1px solid color-mix(in srgb, currentColor 20%, transparent); border-radius: 10px; }}
  .card {{ border: 1px solid color-mix(in srgb, currentColor 20%, transparent); border-radius: 14px; padding: 16px; margin-bottom: 16px; }}
  .card h2 {{ font-size: 17px; margin: 0 0 4px; }}
  .desc {{ font-size: 13px; opacity: .8; margin: 0 0 10px; }}
  audio {{ width: 100%; margin: 6px 0 8px; }}
  .meta {{ font-size: 12px; opacity: .85; margin-bottom: 8px; }}
  details summary {{ cursor: pointer; font-size: 13px; font-weight: 600; }}
  .script {{ margin-top: 8px; display: grid; gap: 6px; }}
  .turn {{ padding: 8px 10px; border-radius: 8px; background: color-mix(in srgb, currentColor 6%, transparent); }}
  .turn.role-B {{ border-left: 3px solid #2563eb; }}
  .turn.role-A {{ border-left: 3px solid #dc2626; }}
  .badge {{ font-size: 11px; font-weight: 700; opacity: .85; }}
  .turn p {{ margin: 2px 0; font-size: 13px; }}
  .turn small {{ font-size: 11px; opacity: .65; }}
</style>
</head>
<body>
<h1>Qwen3-TTS 보수운영규정 3종 샘플 비교</h1>
<div class="info">
  모델: <b>{html.escape(report["model"])}</b> · attn: <b>{html.escape(report["attn"])}</b> ·
  화자 A(해설): <b>{html.escape(report["speaker_a"])}</b> · 화자 B(질문): <b>{html.escape(report["speaker_b"])}</b> ·
  포맷: <b>{TARGET_SR}Hz 모노 MP3 {MP3_BITRATE}</b> · 피크 VRAM: <b>{report["peak_vram_gb"]:.2f} GB</b>
</div>
{''.join(cards)}
</body>
</html>
"""
    (out_dir / "index.html").write_text(doc, encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--speaker-a", default="")
    parser.add_argument("--speaker-b", default="")
    parser.add_argument("--no-instruct", action="store_true")
    parser.add_argument("--smoke-only", action="store_true", help="1문장 발음·VRAM 점검만 수행")
    parser.add_argument("--list-speakers", action="store_true")
    args = parser.parse_args()

    import torch

    out_dir = args.out
    cache_dir = out_dir / ".seg-cache"
    out_dir.mkdir(parents=True, exist_ok=True)
    cache_dir.mkdir(parents=True, exist_ok=True)

    t_load = time.perf_counter()
    model, attn = load_model(args.model)
    load_sec = time.perf_counter() - t_load

    auto_a, auto_b, speakers = pick_speakers(model)
    sp_a = args.speaker_a or auto_a
    sp_b = args.speaker_b or auto_b

    print(f"[지원 화자({len(speakers)})] {speakers}")
    print(f"[선택 화자] A(해설)={sp_a} / B(질문)={sp_b}")
    print(f"[모델 로드 시간] {load_sec:.1f}초")

    if args.list_speakers:
        return

    sig = inspect.signature(model.generate_custom_voice)
    supports_instruct = ("instruct" in sig.parameters) and (not args.no_instruct)
    if "0.6B" in args.model:
        # 0.6B 모델은 instruct 효과가 없거나 불안정할 수 있어 기본 비활성
        supports_instruct = False
    print(f"[instruct 사용] {supports_instruct} (시그니처: {list(sig.parameters.keys())})")

    if torch.cuda.is_available():
        torch.cuda.reset_peak_memory_stats()

    if args.smoke_only:
        test_text = normalize_for_qwen("보수운영규정 제15조 가족수당. 부양가족의 수는 4인 이내로 한다. 다만, 자녀의 경우에는 예외로 한다.")
        wav, sr, elapsed, _ = synthesize_turn(
            model, test_text, sp_a,
            "차분하고 명료한 한국어 아나운서 톤으로 또박또박 읽어 주세요.",
            supports_instruct, cache_dir, args.model,
        )
        smoke_wav = out_dir / "_smoke.wav"
        smoke_mp3 = out_dir / "_smoke.mp3"
        sf.write(str(smoke_wav), wav, sr, subtype="PCM_16")
        encode_mp3(smoke_wav, smoke_mp3)
        dur = len(wav) / sr
        vram = torch.cuda.max_memory_allocated() / (1024 ** 3) if torch.cuda.is_available() else 0.0
        vol = volumedetect(smoke_mp3)
        print(f"[스모크 완료] {smoke_mp3} | 길이 {dur:.2f}s | 합성 {elapsed:.2f}s (RTF {elapsed/max(dur,0.01):.2f}) | VRAM {vram:.2f}GB | {vol}")
        return

    speaker_map = {"A": sp_a, "B": sp_b}
    samples_report = []

    for script in build_scripts():
        print(f"\n=== 생성 시작: {script['title']} ===")
        chunks = []
        turn_logs = []
        gen_sec_total = 0.0
        speech_sec_total = 0.0

        for idx, (role, raw_text, gap_sec, label) in enumerate(script["turns"], 1):
            norm_text = normalize_for_qwen(raw_text)
            sp = speaker_map[role]
            inst = script["instructs"].get(role, "")
            wav, sr, elapsed, cached = synthesize_turn(
                model, norm_text, sp, inst, supports_instruct, cache_dir, args.model
            )
            dur = len(wav) / sr
            gen_sec_total += elapsed
            speech_sec_total += dur
            chunks.append(wav)
            if gap_sec > 0:
                chunks.append(np.zeros(int(round(sr * gap_sec)), dtype=np.float32))
            turn_logs.append({
                "role": role,
                "speaker": sp,
                "label": label,
                "raw_text": raw_text,
                "spoken_text": norm_text,
                "gap": gap_sec,
                "sec": round(dur, 2),
                "gen_sec": round(elapsed, 2),
                "cached": cached,
            })
            tag = "캐시" if cached else f"{elapsed:.1f}s"
            print(f"  [{idx:02d}/{len(script['turns']):02d}] {label} ({sp}) {dur:.1f}s · {tag}")

        full_wav = np.concatenate(chunks)
        total_dur = len(full_wav) / TARGET_SR
        mp3_name = f"{script['id']}.mp3"
        mp3_path = out_dir / mp3_name
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
            tmp_wav = Path(tf.name)
        try:
            sf.write(str(tmp_wav), full_wav, TARGET_SR, subtype="PCM_16")
            encode_mp3(tmp_wav, mp3_path)
        finally:
            tmp_wav.unlink(missing_ok=True)

        vol = volumedetect(mp3_path)
        size_kb = mp3_path.stat().st_size / 1024.0
        rtf = gen_sec_total / max(speech_sec_total, 0.01)
        print(f"  => {mp3_name} | {total_dur:.1f}s | {size_kb:.1f}KB | 합성 {gen_sec_total:.1f}s (RTF {rtf:.2f}) | {vol}")
        samples_report.append({
            "id": script["id"],
            "title": script["title"],
            "desc": script["desc"],
            "mp3_name": mp3_name,
            "duration_sec": round(total_dur, 2),
            "speech_sec": round(speech_sec_total, 2),
            "gen_sec": round(gen_sec_total, 2),
            "rtf": round(rtf, 3),
            "size_kb": round(size_kb, 1),
            **vol,
            "turns": turn_logs,
        })

    peak_vram_gb = torch.cuda.max_memory_allocated() / (1024 ** 3) if torch.cuda.is_available() else 0.0
    report = {
        "model": args.model,
        "attn": attn,
        "load_sec": round(load_sec, 2),
        "supported_speakers": speakers,
        "speaker_a": sp_a,
        "speaker_b": sp_b,
        "supports_instruct": supports_instruct,
        "peak_vram_gb": round(peak_vram_gb, 3),
        "samples": samples_report,
    }
    (out_dir / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_html(out_dir, report)
    print(f"\n[전체 완료] 피크 VRAM: {peak_vram_gb:.2f} GB | 비교 페이지: {out_dir / 'index.html'}")


if __name__ == "__main__":
    main()
