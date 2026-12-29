"""2인 대화형 팟캐스트 라디오 생성기 (Qwen3-TTS-12Hz-1.7B-Base 한국어 보이스 클로닝).

대본(audio/팟캐스트/*.md)을 읽어 한국어 네이티브 남·여 참조 음성으로 클로닝 합성하고,
24kHz 모노 CBR 64kbps MP3 + 동명 .report.json 을 생성한다. --link 로 앱에 바로 연결 가능.

실행 예:
  python -X utf8 tools/tts_podcast.py audio/팟캐스트/bosu_15_가족수당.md --dry
  $env:HF_HOME="D:\\tts-qwen\\hf-cache"; $env:TMP="D:\\tts-qwen\\tmp"; $env:TEMP="D:\\tts-qwen\\tmp"; $env:TORCH_HOME="D:\\tts-qwen\\torch-cache"
  D:\\tts-qwen\\venv\\Scripts\\python.exe -u -X utf8 tools/tts_podcast.py audio/팟캐스트/bosu_15_가족수당.md --out audio/.cache/tts-samples/03_2인팟캐스트_보수15조_v2.mp3
  D:\\tts-qwen\\venv\\Scripts\\python.exe -u -X utf8 tools/tts_podcast.py audio/팟캐스트/bosu_15_가족수당.md --link

대본 형식:
  # 제목
  규정: 보수운영규정
  규정ID: compensation
  트랙ID: podcast_15_family
  조문: 15

  ## 소제목 (marks 구간 표지)
  진행: 짧은 질문/호응 (50~70자 권장)
  해설: 짧은 원문 핵심/기출 함정 설명 (50~70자 권장)
"""
import argparse
import hashlib
import inspect
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import types
from pathlib import Path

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

DEFAULT_MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B-Base"
DEFAULT_VOICE_A = ROOT / "audio" / "podcast" / "voices" / "female_sohee.wav"
DEFAULT_VOICE_B = ROOT / "audio" / "podcast" / "voices" / "male_hyunsu.wav"
CACHE_DIR = ROOT / "audio" / ".cache" / "podcast-seg-cache"
TARGET_SR = 24000
MP3_BITRATE = "64k"
MAX_CHUNK_CHARS = 75
GAP_TURN = 0.45
GAP_SUB = 0.25
GAP_SECTION = 0.85

META_KEYS = {
    "규정": "law",
    "규정ID": "law_id",
    "트랙ID": "track_id",
    "조문": "article",
}


def normalize_text(text):
    """기존 tts_build.spoken() 재사용 + 쉼표·공백 정리."""
    s = tb.spoken(text)
    s = re.sub(r"\s*,\s*,+", ", ", s)
    s = re.sub(r"\s+([,.?!])", r"\1", s)
    return s.strip()


def split_sentences(text, max_len=MAX_CHUNK_CHARS):
    """긴 턴은 문장부호(. ? !) 기준으로 max_len 이하 소구간으로 분할."""
    text = text.strip()
    if len(text) <= max_len:
        return [text]
    parts = [p.strip() for p in re.split(r"(?<=[.?!])\s+", text) if p.strip()]
    out, buf = [], ""
    for p in parts:
        if not buf:
            buf = p
        elif len(buf) + 1 + len(p) <= max_len:
            buf += " " + p
        else:
            out.append(buf)
            buf = p
    if buf:
        out.append(buf)
    # 문장 하나가 여전히 max_len 초과면 쉼표 기준으로 한 번 더 쪼갠다
    final = []
    for chunk in out:
        if len(chunk) <= max_len:
            final.append(chunk)
            continue
        subs = [s.strip() for s in chunk.split(",") if s.strip()]
        sb = ""
        for s in subs:
            if not sb:
                sb = s
            elif len(sb) + 2 + len(s) <= max_len:
                sb += ", " + s
            else:
                final.append(sb)
                sb = s
        if sb:
            final.append(sb)
    return final or [text]


def split_half(text):
    """언어 붕괴 재시도 2회 실패 시 쉼표/공백 기준 절반으로 강제 분할."""
    mid = len(text) // 2
    best = None
    for sep in (", ", " "):
        idxs = [i for i, ch in enumerate(text) if text[i:i + len(sep)] == sep and 4 < i < len(text) - 4]
        if idxs:
            best = min(idxs, key=lambda i: abs(i - mid))
            return [text[:best].strip().rstrip(","), text[best + len(sep):].strip()]
    return [text]


def parse_script(path):
    """2인 팟캐스트 마크다운 대본 파싱."""
    raw = Path(path).read_text(encoding="utf-8-sig")
    meta = {"title": Path(path).stem, "law": "", "law_id": "", "track_id": "", "article": ""}
    sections = []
    cur = {"title": "", "turns": []}

    for line in raw.splitlines():
        s = line.strip()
        if not s or s.startswith((">", "<!--", "```", "---", "근거:", "출처:")):
            continue
        if s.startswith("# "):
            meta["title"] = s[2:].strip()
            continue
        if s.startswith("## "):
            if cur["turns"] or cur["title"]:
                sections.append(cur)
            cur = {"title": s[3:].strip(), "turns": []}
            continue
        m_meta = re.match(r"^(규정|규정ID|트랙ID|조문)\s*:\s*(.+)$", s)
        if m_meta:
            meta[META_KEYS[m_meta.group(1)]] = m_meta.group(2).strip()
            continue
        m_turn = re.match(r"^(해설|진행|선배|후배|A|B)\s*:\s*(.+)$", s)
        if m_turn:
            who = m_turn.group(1)
            role = "A" if who in ("해설", "선배", "A") else "B"
            text = m_turn.group(2).strip()
            cur["turns"].append({"role": role, "who": who, "raw_text": text})
            continue
    if cur["turns"] or cur["title"]:
        sections.append(cur)

    # 빈 섹션 제거
    sections = [sec for sec in sections if sec["turns"]]
    if not sections:
        raise ValueError(f"대화 턴이 없습니다: {path}")
    return meta, sections


def duration_bounds(text):
    """공백 제외 글자 수 기반 정상 발화 길이 [min_sec, max_sec] (언어 드리프트·폭주 감지)."""
    n = len(re.sub(r"\s+", "", text))
    min_sec = max(0.6, n * 0.06)
    max_sec = max(4.5, n * 0.30 + 2.5)
    return min_sec, max_sec


def peak_normalize(wav, target_db=-1.0):
    import numpy as np
    wav = np.asarray(wav, dtype=np.float32).reshape(-1)
    peak = float(np.max(np.abs(wav))) if wav.size else 0.0
    if peak < 1e-6:
        return wav
    return (wav * ((10.0 ** (target_db / 20.0)) / peak)).astype(np.float32)


def resample_linear(wav, src_sr, dst_sr):
    import numpy as np
    if src_sr == dst_sr:
        return wav.astype(np.float32)
    n_out = max(1, int(round(len(wav) * dst_sr / src_sr)))
    x_old = np.linspace(0.0, 1.0, len(wav), endpoint=False)
    x_new = np.linspace(0.0, 1.0, n_out, endpoint=False)
    return np.interp(x_new, x_old, wav).astype(np.float32)


def encode_mp3(wav_path, mp3_path):
    import imageio_ffmpeg
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run([
        ff, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(wav_path),
        "-ac", "1", "-ar", str(TARGET_SR),
        "-codec:a", "libmp3lame", "-b:a", MP3_BITRATE,
        str(mp3_path),
    ], check=True)


def volumedetect(mp3_path):
    import imageio_ffmpeg
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    proc = subprocess.run(
        [ff, "-hide_banner", "-i", str(mp3_path), "-af", "volumedetect", "-f", "null", os.devnull],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    txt = proc.stderr + proc.stdout
    mm = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", txt)
    mx = re.search(r"max_volume:\s*([-\d.]+)\s*dB", txt)
    return {
        "mean_volume_db": float(mm.group(1)) if mm else None,
        "max_volume_db": float(mx.group(1)) if mx else None,
    }


def load_base_model(model_id, device="cuda:0"):
    import torch
    from qwen_tts import Qwen3TTSModel

    fp_sig = inspect.signature(Qwen3TTSModel.from_pretrained)
    dtype_kw = "dtype" if "dtype" in fp_sig.parameters else "torch_dtype"
    base_kwargs = {"device_map": device, dtype_kw: torch.float16}
    last_err = None
    for attn in ("sdpa", "eager"):
        try:
            print(f"[로드 시도] model={model_id} {dtype_kw}=float16 attn={attn}")
            m = Qwen3TTSModel.from_pretrained(model_id, attn_implementation=attn, **base_kwargs)
            print(f"[로드 성공] attn={attn}")
            return m, attn
        except Exception as e:
            last_err = e
            print(f"[로드 실패] attn={attn}: {e}")
    raise RuntimeError(f"Base 모델 로드 실패: {last_err}")


def read_ref_text(wav_path):
    txt_path = Path(wav_path).with_suffix(".txt")
    if not txt_path.exists():
        raise FileNotFoundError(f"참조 음성 전사 파일(.txt)이 필요합니다: {txt_path}")
    return txt_path.read_text(encoding="utf-8-sig").strip()


def synth_one(model, text, prompt, voice_sig, cache_dir, model_id, max_retries=3):
    """단일 소구간 합성 + 길이 이상 감지 및 자동 재합성/분할 가드."""
    import numpy as np
    import soundfile as sf

    key = hashlib.sha1(f"{model_id}|{voice_sig}|{text}".encode("utf-8")).hexdigest()[:16]
    wav_cache = cache_dir / f"{key}.wav"
    min_sec, max_sec = duration_bounds(text)
    if wav_cache.exists():
        wav, sr = sf.read(str(wav_cache), dtype="float32")
        dur = len(wav) / sr
        if min_sec <= dur <= max_sec:
            return wav, sr, 0.0, True, 0
        wav_cache.unlink(missing_ok=True)

    total_elapsed = 0.0
    retries = 0
    for attempt in range(1, max_retries + 1):
        t0 = time.perf_counter()
        wavs, sr = model.generate_voice_clone(
            text=text,
            language="Korean",
            voice_clone_prompt=prompt,
        )
        total_elapsed += time.perf_counter() - t0
        wav = peak_normalize(resample_linear(np.asarray(wavs[0], dtype=np.float32).reshape(-1), int(sr), TARGET_SR))
        dur = len(wav) / TARGET_SR
        if min_sec <= dur <= max_sec:
            sf.write(str(wav_cache), wav, TARGET_SR, subtype="PCM_16")
            return wav, TARGET_SR, total_elapsed, False, retries
        retries += 1
        print(f"    [길이 이상 감지] 시도 {attempt}/{max_retries}: {dur:.2f}s (허용 {min_sec:.2f}~{max_sec:.2f}s) · '{text[:30]}'")

    # 3회 모두 이상이면 절반 분할 후 각각 1회씩 합성 (재귀 폭주 방지)
    halves = split_half(text)
    if len(halves) == 2 and all(len(h) >= 4 for h in halves):
        print(f"    [자동 분할 재합성] '{halves[0][:24]}' / '{halves[1][:24]}'")
        parts = []
        for h in halves:
            wavs, sr = model.generate_voice_clone(text=h, language="Korean", voice_clone_prompt=prompt)
            parts.append(peak_normalize(resample_linear(np.asarray(wavs[0], dtype=np.float32).reshape(-1), int(sr), TARGET_SR)))
            parts.append(np.zeros(int(round(TARGET_SR * 0.15)), dtype=np.float32))
        wav = np.concatenate(parts[:-1])
        sf.write(str(wav_cache), wav, TARGET_SR, subtype="PCM_16")
        return wav, TARGET_SR, total_elapsed, False, retries

    # 최후 폴백: 마지막 결과 반환(경고는 보고서에 기록)
    print(f"    [경고] 허용 범위 이탈 상태 유지: {len(wav)/TARGET_SR:.2f}s")
    return wav, TARGET_SR, total_elapsed, False, retries


def link_to_app(meta, mp3_path, duration_sec, marks):
    """site/data/tts/<law_id>/<track_id>.mp3 복사 및 <law_id>.json kind='podcast' 등록."""
    import shutil

    law_id = meta.get("law_id")
    law_name = meta.get("law")
    track_id = meta.get("track_id") or Path(mp3_path).stem
    if not law_id or not law_name:
        raise ValueError("--link 를 쓰려면 대본에 '규정:' 과 '규정ID:' 메타데이터가 필요합니다.")

    out_dir = ROOT / "site" / "data" / "tts" / law_id
    out_dir.mkdir(parents=True, exist_ok=True)
    dst_mp3 = out_dir / f"{track_id}.mp3"
    shutil.copyfile(mp3_path, dst_mp3)
    rel_file = f"data/tts/{law_id}/{track_id}.mp3"

    man_path = ROOT / "site" / "data" / "tts" / f"{law_id}.json"
    if man_path.exists():
        man = json.loads(man_path.read_text(encoding="utf-8"))
    else:
        man = {"law": law_name, "tracks": []}

    marks_with_end = []
    for i, m in enumerate(marks):
        mc = dict(m)
        mc["end"] = marks[i + 1]["t"] if i + 1 < len(marks) else round(duration_sec, 2)
        marks_with_end.append(mc)

    entry = {
        "kind": "podcast",
        "title": meta["title"],
        "file": rel_file,
        "sec": int(round(duration_sec)),
        "bytes": dst_mp3.stat().st_size,
        "marks": marks_with_end,
    }
    idx = next((i for i, t in enumerate(man["tracks"]) if t["file"] == rel_file), -1)
    if idx >= 0:
        man["tracks"][idx] = entry
    else:
        man["tracks"].append(entry)
    man_path.write_text(json.dumps(man, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[앱 연결 완료] {rel_file} -> {man_path.name} (tracks={len(man['tracks'])})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("script", type=Path, help="2인 팟캐스트 마크다운 대본 경로")
    parser.add_argument("--out", type=Path, default=None, help="출력 MP3 경로")
    parser.add_argument("--link", action="store_true", help="site/data/tts/ 에 연결")
    parser.add_argument("--dry", action="store_true", help="대본 분할·정규화 확인만")
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--voice-a", type=Path, default=DEFAULT_VOICE_A)
    parser.add_argument("--voice-b", type=Path, default=DEFAULT_VOICE_B)
    args = parser.parse_args()

    meta, sections = parse_script(args.script)
    total_chunks = 0
    print(f"=== {meta['title']} ({meta.get('law') or '-'} / {meta.get('article') or '-'}) ===")
    for si, sec in enumerate(sections, 1):
        print(f"  ## {si}. {sec['title']}")
        for ti, turn in enumerate(sec["turns"], 1):
            norm = normalize_text(turn["raw_text"])
            chunks = split_sentences(norm)
            turn["norm_text"] = norm
            turn["chunks"] = chunks
            total_chunks += len(chunks)
            flag = " [분할]" if len(chunks) > 1 else ""
            print(f"    [{turn['role']}/{turn['who']}] ({len(norm)}자){flag} {norm}")
    print(f"총 섹션 {len(sections)}개 / 턴 {sum(len(s['turns']) for s in sections)}개 / 합성 소구간 {total_chunks}개")
    if args.dry:
        return

    import numpy as np
    import soundfile as sf
    import torch

    out_mp3 = args.out
    if out_mp3 is None:
        stem = meta.get("track_id") or args.script.stem
        out_mp3 = ROOT / "audio" / ".cache" / "podcast-out" / f"{stem}.mp3"
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    ref_a_txt = read_ref_text(args.voice_a)
    ref_b_txt = read_ref_text(args.voice_b)
    sig_a = f"{args.voice_a.name}:{hashlib.sha1(args.voice_a.read_bytes()).hexdigest()[:8]}"
    sig_b = f"{args.voice_b.name}:{hashlib.sha1(args.voice_b.read_bytes()).hexdigest()[:8]}"

    t_load = time.perf_counter()
    model, attn = load_base_model(args.model)
    load_sec = time.perf_counter() - t_load
    print(f"[모델 로드 시간] {load_sec:.1f}초")

    if torch.cuda.is_available():
        torch.cuda.reset_peak_memory_stats()

    print("[화자 프롬프트 생성] A(여성), B(남성) 1회 계산·캐시")
    prompt_a = model.create_voice_clone_prompt(ref_audio=str(args.voice_a), ref_text=ref_a_txt, x_vector_only_mode=False)
    prompt_b = model.create_voice_clone_prompt(ref_audio=str(args.voice_b), ref_text=ref_b_txt, x_vector_only_mode=False)
    prompts = {"A": (prompt_a, sig_a), "B": (prompt_b, sig_b)}

    audio_parts = []
    marks = []
    turn_logs = []
    cur_samples = 0
    gen_sec_total = 0.0
    speech_sec_total = 0.0
    total_retries = 0

    for si, sec in enumerate(sections, 1):
        if sec["title"]:
            marks.append({
                "t": round(cur_samples / TARGET_SR, 2),
                "no": meta.get("article") or str(si),
                "label": sec["title"],
            })
        for ti, turn in enumerate(sec["turns"], 1):
            prompt, vsig = prompts[turn["role"]]
            t_wavs = []
            t_elapsed = 0.0
            t_retries = 0
            t_cached = True
            for ci, ch in enumerate(turn["chunks"]):
                wav, sr, el, cached, ret = synth_one(model, ch, prompt, vsig, CACHE_DIR, args.model)
                t_wavs.append(wav)
                t_elapsed += el
                t_retries += ret
                t_cached = t_cached and cached
                if ci < len(turn["chunks"]) - 1:
                    t_wavs.append(np.zeros(int(round(TARGET_SR * GAP_SUB)), dtype=np.float32))
            turn_wav = np.concatenate(t_wavs)
            dur = len(turn_wav) / TARGET_SR
            min_b, max_b = duration_bounds(turn["norm_text"])
            audio_parts.append(turn_wav)
            cur_samples += len(turn_wav)

            is_last_in_sec = (ti == len(sec["turns"]))
            is_last_overall = is_last_in_sec and (si == len(sections))
            gap = 0.6 if is_last_overall else (GAP_SECTION if is_last_in_sec else GAP_TURN)
            gap_arr = np.zeros(int(round(TARGET_SR * gap)), dtype=np.float32)
            audio_parts.append(gap_arr)
            cur_samples += len(gap_arr)

            gen_sec_total += t_elapsed
            speech_sec_total += dur
            total_retries += t_retries
            status_tag = "캐시" if t_cached else f"{t_elapsed:.1f}s"
            ret_tag = f" 재시도{t_retries}" if t_retries else ""
            print(f"  [{si}.{ti}] {turn['role']}({len(turn['norm_text'])}자) {dur:.1f}s (허용 {min_b:.1f}~{max_b:.1f}s) · {status_tag}{ret_tag}")
            turn_logs.append({
                "section": sec["title"],
                "role": turn["role"],
                "who": turn["who"],
                "raw_text": turn["raw_text"],
                "norm_text": turn["norm_text"],
                "chunks": len(turn["chunks"]),
                "sec": round(dur, 2),
                "min_sec": round(min_b, 2),
                "max_sec": round(max_b, 2),
                "anomaly": not (min_b <= dur <= max_b + 0.5),
                "retries": t_retries,
                "gen_sec": round(t_elapsed, 2),
                "cached": t_cached,
                "gap": gap,
            })

    full_wav = np.concatenate(audio_parts)
    total_dur = len(full_wav) / TARGET_SR
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = Path(tf.name)
    try:
        sf.write(str(tmp_wav), full_wav, TARGET_SR, subtype="PCM_16")
        encode_mp3(tmp_wav, out_mp3)
    finally:
        tmp_wav.unlink(missing_ok=True)

    vol = volumedetect(out_mp3)
    size_kb = out_mp3.stat().st_size / 1024.0
    rtf = gen_sec_total / max(speech_sec_total, 0.01)
    peak_vram_gb = torch.cuda.max_memory_allocated() / (1024 ** 3) if torch.cuda.is_available() else 0.0

    report = {
        "title": meta["title"],
        "law": meta.get("law", ""),
        "law_id": meta.get("law_id", ""),
        "article": meta.get("article", ""),
        "model": args.model,
        "attn": attn,
        "voice_a": args.voice_a.name,
        "voice_b": args.voice_b.name,
        "mp3_path": str(out_mp3),
        "duration_sec": round(total_dur, 2),
        "speech_sec": round(speech_sec_total, 2),
        "gen_sec": round(gen_sec_total, 2),
        "rtf": round(rtf, 3),
        "size_kb": round(size_kb, 1),
        "retries": total_retries,
        "peak_vram_gb": round(peak_vram_gb, 3),
        "marks": marks,
        **vol,
        "turns": turn_logs,
    }
    rep_path = out_mp3.with_suffix(".report.json")
    rep_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\n[완료] {out_mp3} | {total_dur:.1f}s | {size_kb:.1f}KB | 합성 {gen_sec_total:.1f}s (RTF {rtf:.2f}) | VRAM {peak_vram_gb:.2f}GB | 재시도 {total_retries}회 | {vol}")

    if args.link:
        link_to_app(meta, out_mp3, total_dur, marks)


if __name__ == "__main__":
    main()
