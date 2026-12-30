#!/usr/bin/env python3
"""Offline Frost Freeze test. Use only a trusted local VST3. No audio is saved."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import sys
import zlib

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np
import pedalboard

RATE = 48000
BLOCK = 127
MODES = ("Grains", "Stretch", "Loop delay", "Spectral")
PCM = re.compile(rb'frostPCM="([^"]*)"')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def process(plugin, x, rate=RATE, reset=True):
    audio = plugin.process(x, sample_rate=rate, buffer_size=BLOCK, reset=reset)
    require(audio.ndim == 2 and audio.shape[0] == 2 and audio.shape[1] > 0,
            "ステレオ信号が返りません。")
    require(np.isfinite(audio).all(), "非有限値を検出しました。")
    return float(np.max(np.abs(audio)))


def payload(plugin):
    # VST3 standard preset data includes the component's XML state.
    fields = PCM.findall(plugin.preset_data)
    if not fields:
        return None
    require(len(fields) == 1, "録音データの重複があります。")
    binary = base64.b64decode(fields[0], validate=True)
    require(len(binary) == 130840, "FRZ1 の長さが一致しません。")
    magic, span, left, right, flags = struct.unpack_from("<4sIIII", binary)
    require(magic == b"FRZ1" and span == 65408 and flags == 0, "FRZ1 の形式が不正です。")
    require(left == right and left < 32696 and left % 8 == 0, "書込位置が不正です。")
    require(zlib.crc32(binary[:-4]) == struct.unpack_from("<I", binary, len(binary)-4)[0],
            "FRZ1 のCRCが一致しません。")
    return binary


def trial(path, index):
    def load():
        return pedalboard.load_plugin(str(path))

    mode = MODES[index]
    p = load()
    require(p.is_effect and p.name == "Frost", "Frost エフェクトを指定してください。")
    require(p.parameters["mode"].valid_values == list(MODES), "モード構成が異なります。")
    initial = p.raw_state
    p.parameters["mode"].raw_value = index / 3
    p.parameters["mix"].raw_value = 1.
    p.parameters["reverb"].raw_value = 0.
    p.parameters["feedback"].raw_value = 0.
    source = np.random.default_rng(301).uniform(-.24, .24, (2, RATE * 3 // 2)).astype(np.float32)
    process(p, source)
    require(payload(p) is None, "Freezeがオフの状態に録音が含まれています。")
    p.parameters["freeze"].raw_value = 1.
    process(p, np.zeros((2, RATE // 4), np.float32), reset=False)
    require(p.parameters["freeze"].raw_value == 1., "Freezeが反映されません。")
    require(abs(p.parameters["mode"].raw_value - index / 3) < 1e-5, "モードが異なります。")
    blob = p.raw_state
    frozen = payload(p)
    result = dict(mode=mode, host_state_bytes=len(blob))
    if index == 3:
        require(frozen is None, "Spectral に生のメモリが含まれています。")
        require(len(blob) < 16384, "Spectral の保存データが大きすぎます。")
        result["pcm_bytes"] = 0
        return result

    require(frozen is not None, "FRZ1 が記録されません。")
    samples = np.frombuffer(frozen, dtype="<i2", count=65408, offset=20).reshape(2, -1)
    require(np.count_nonzero(samples) > 20000, "録音バッファが空です。")
    require(not np.array_equal(samples[0], samples[1]), "ステレオの左右が一致しています。")
    result.update(pcm_bytes=samples.nbytes, cursor=struct.unpack_from("<I", frozen, 8)[0])
    # Test the standard VST3 preset route independently of the host session
    # state. Keep the container intact while changing only the FRZ1 field.
    preset = p.preset_data
    field = PCM.search(preset)
    probe = load()
    for offset in (field.start(1), field.end(1)-1, field.start(1)+145):
        bad = bytearray(preset)
        bad[offset] = ord("B") if bad[offset] == ord("A") else ord("A")
        probe.preset_data = bytes(bad)
        require(payload(probe) is None and probe.parameters["freeze"].raw_value == 0.,
                "破損したプリセットで状態が変更されました。")
    probe.preset_data = preset
    require(payload(probe) == frozen, "VST3プリセット経由で録音を復元できません。")
    result.update(rejected_bad_presets=3, vstpreset_round_trip=True)
    other = load()
    other.raw_state = blob
    require(payload(other) == frozen, "再生前の保存状態が一致しません。")
    result["recalled_peaks"] = {}
    for rate in (48000, 44100, 96000):
        peak = process(other, np.zeros((2, rate), np.float32), rate=rate)
        require(peak > 1e-5, f"{rate} Hzで復元した録音から発音しません。")
        require(payload(other) == frozen, f"{rate} Hzで録音または書込位置が変化しました。")
        result["recalled_peaks"][str(rate)] = peak

    # Switch to a preset with no recording. A silent source must stay silent.
    other.raw_state = initial
    peak = process(other, np.zeros((2, RATE), np.float32))
    require(peak <= 1e-6 and payload(other) is None, "以前の録音が残っています。")
    result["cleared_peak"] = peak
    return result


def main():
    parser = argparse.ArgumentParser(description="Frost VST3 Freeze 保存・再生試験")
    parser.add_argument("build", type=Path, help="CMake のビルドディレクトリ")
    parser.add_argument("--json", type=Path, help="新しい結果ファイル")
    options = parser.parse_args()
    if options.json and options.json.exists():
        parser.error("保存先が既に存在します。")
    vst = (options.build / "Frost_artefacts/Release/VST3/Frost.vst3").resolve()
    if not vst.is_dir():
        parser.error("Frost.vst3 が見つかりません。")
    report = dict(pedalboard=pedalboard.__version__, numpy=np.__version__, tests=[])
    report["binary_sha256"] = {
        str(f.relative_to(vst)): hashlib.sha256(f.read_bytes()).hexdigest()
        for f in (vst / "Contents").glob("*/*")
        if f.is_file() and (f.suffix in (".so", ".vst3") or f.parent.name == "MacOS")
    }
    for index, name in enumerate(MODES):
        try:
            item = dict(ok=True, **trial(vst, index))
        except Exception as error:
            item = dict(mode=name, ok=False, error=str(error))
        report["tests"].append(item)
        print("PASS" if item["ok"] else "FAIL", json.dumps(item, ensure_ascii=False))
    if options.json:
        with options.json.open("x", encoding="utf-8") as stream:
            json.dump(report, stream, ensure_ascii=False, indent=2, allow_nan=False)
            stream.write("\n")
    return int(not all(t["ok"] for t in report["tests"]))


if __name__ == "__main__":
    sys.exit(main())
