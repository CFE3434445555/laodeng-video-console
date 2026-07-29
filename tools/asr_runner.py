#!/usr/bin/env python3
"""Local FunASR runner used by the video console.

It deliberately has no GUI and writes only portable review artifacts:
SRT, sentence JSON and silence JSON. Model files are cached outside the repo.
"""
import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path


def ts(value):
    value = max(0, float(value))
    ms = round(value * 1000)
    return f"{ms // 3600000:02}:{(ms // 60000) % 60:02}:{(ms // 1000) % 60:02},{ms % 1000:03}"


def seconds_from(value):
    value = float(value or 0)
    return value / 1000 if value > 1000 else value


def sentence_bounds(item, fallback_start):
    points = item.get("timestamp") or item.get("timestamps") or []
    if points and isinstance(points[0], (list, tuple)):
        return seconds_from(points[0][0]), seconds_from(points[-1][-1])
    return seconds_from(item.get("start", item.get("start_time", fallback_start))), seconds_from(item.get("end", item.get("end_time", fallback_start)))


def parse_sentences(result):
    raw = result[0] if isinstance(result, list) and result else result
    info = raw.get("sentence_info") or raw.get("sentences") or []
    sentences = []
    cursor = 0.0
    for item in info:
        text = str(item.get("text", "")).strip()
        if not text:
            continue
        start, end = sentence_bounds(item, cursor)
        if end <= start:
            end = start + max(0.6, len(text) * 0.16)
        cursor = end
        sentences.append({"index": len(sentences) + 1, "text": text, "start_s": round(start, 3), "end_s": round(end, 3)})
    if not sentences:
        text = str(raw.get("text", "")).strip()
        if text:
            sentences.append({"index": 1, "text": text, "start_s": 0.0, "end_s": max(1.0, len(text) * 0.18)})
    return raw, sentences


def detect_silence(media, ffmpeg):
    command = [ffmpeg, "-hide_banner", "-i", str(media), "-af", "silencedetect=noise=-40dB:d=0.5", "-f", "null", "-"]
    process = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", errors="replace")
    starts, segments = [], []
    for line in process.stderr.splitlines():
        start = re.search(r"silence_start:\s*([\d.]+)", line)
        end = re.search(r"silence_end:\s*([\d.]+).*?silence_duration:\s*([\d.]+)", line)
        if start:
            starts.append(float(start.group(1)))
        elif end and starts:
            begin = starts.pop(0)
            finish, duration = float(end.group(1)), float(end.group(2))
            if duration >= 0.5:
                segments.append({"start_s": round(begin, 3), "end_s": round(finish, 3), "duration_s": round(duration, 3)})
    return segments


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("media", nargs="?")
    parser.add_argument("--output_dir", required=False)
    parser.add_argument("--self-check", action="store_true")
    args = parser.parse_args()
    if args.self_check:
        from funasr import AutoModel  # noqa: F401
        print("FunASR runtime import OK")
        return
    if not args.media or not args.output_dir:
        parser.error("media and --output_dir are required")
    media = Path(args.media).resolve()
    if not media.exists():
        raise FileNotFoundError(f"Media not found: {media}")
    output = Path(args.output_dir).resolve()
    output.mkdir(parents=True, exist_ok=True)
    os.environ.setdefault("MODELSCOPE_CACHE", str(output.parent.parent / ".runtime" / "modelscope-cache"))
    from funasr import AutoModel
    model = AutoModel(
        model="iic/speech_seaco_paraformer_large_asr_nat-zh-cn-16k-common-vocab8404-pytorch",
        vad_model="damo/speech_fsmn_vad_zh-cn-16k-common-pytorch",
        punc_model="damo/punc_ct-transformer_zh-cn-common-vocab272727-pytorch",
        disable_update=True,
    )
    result = model.generate(input=str(media), sentence_timestamp=True, return_raw_text=True, is_final=True)
    raw, sentences = parse_sentences(result)
    if not sentences:
        raise RuntimeError("ASR returned no sentence timestamps")
    base = media.stem
    srt = "\n\n".join(f"{item['index']}\n{ts(item['start_s'])} --> {ts(item['end_s'])}\n{item['text']}" for item in sentences) + "\n"
    (output / f"{base}.srt").write_text(srt, encoding="utf-8")
    payload = {"video": str(media), "model": "paraformer", "full_text": str(raw.get("text", "")), "sentence_count": len(sentences), "sentences": sentences}
    (output / f"{base}_asr_result.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    silence = detect_silence(media, os.environ.get("FFMPEG_PATH", "ffmpeg"))
    silence_payload = {"total_silent_segments": len(silence), "all_silent_segments": silence}
    (output / f"{base}_silence_analysis.json").write_text(json.dumps(silence_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, "srt": str(output / f"{base}.srt"), "sentences": len(sentences)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
