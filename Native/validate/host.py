#!/usr/bin/env python3
"""Run offline VST3 checks. Only load the products from a trusted D’APRÈS build."""
import argparse
import hashlib
import json
import os
import platform
import subprocess
import sys
from pathlib import Path

# Set before importing NumPy, also in worker processes.
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np
import pedalboard

PRODUCTS = ("Resonance", "Frost", "Inflection")
RATES = (44100, 48000, 96000)
BLOCKS = (32, 127, 512, 2048)
PREFIX = "DapresHostResult="
SILENCE = 1e-6
ACTIVE = 1e-5
MAX_PEAK = 1.0001


def peak(samples):
    return float(np.max(np.abs(samples)))


def rms(samples):
    return float(np.sqrt(np.mean(np.square(samples, dtype=np.float64))))


def render(plugin, name, rate=48000, block=127, stimulus="active", velocity=96, reset=True):
    """One second, 2 channels. Never write the rendered audio to disk."""
    if name == "Frost":
        x = np.zeros((2, rate), dtype=np.float32)
        start = rate // 10
        if stimulus == "active":
            x[:, start] = [0.75, -0.5]
        elif stimulus == "burst":
            length = rate // 25
            x[:, start:start+length] = np.random.default_rng(29).uniform(-.25,.25,(2,length))
        y = plugin.process(x, sample_rate=rate, buffer_size=block, reset=reset)
    else:
        messages = [] if stimulus == "silence" else [
            (bytes([0x90, 52, velocity]), 0.1), (bytes([0x80, 52, 0]), 0.8)
        ]
        y = plugin.process(messages, duration=1.0, sample_rate=rate,
                           num_channels=2, buffer_size=block, reset=reset)
    if y.shape != (2, rate):
        raise ValueError(f"想定外のフレーム数またはチャンネル数 {y.shape} / {rate} Hz")
    if not np.isfinite(y).all():
        raise ValueError(f"NaN または無限大を検出 {rate} Hz / {block} frames")
    return y


def param_values(plugin):
    values = {k: float(p.raw_value) for k, p in sorted(plugin.parameters.items())}
    for key, value in values.items():
        if not 0 <= value <= 1:
            raise ValueError(f"正規化パラメータの範囲外です。{key} = {value}")
    return values


def state_check(load, name, results):
    """Round-trip non-default host state across instances, without byte equality assumptions."""
    a, b = load(), load()
    initial = param_values(a)
    initial_b = param_values(b)
    if not initial or initial != initial_b:
        raise ValueError("2つのインスタンスの初期設定が一致しません。")
    results["parameters"] = list(initial)
    # Push normalized values through the public host parameter interface.
    # Exclude framework-provided bypass and program selectors.
    for key, before in initial.items():
        if key in {"bypass","program","preset","midi_channel","midi_program"}:
            continue
        param = a.parameters[key]
        # Send legal values on the plug-in's grid. A VST3 controller may
        # cache a host's unrounded value until a state reload quantizes it.
        # Quarter points are exact steps for our tempo/root/range controls.
        target = 0.25 if before > 0.5 else 0.75
        if param.type in (str, bool):
            intervals = len(param.valid_values)-1
            target = round(target*intervals)/intervals if intervals else 0.0
        param.raw_value = target
    render(a, name)
    modified = param_values(a)
    changed = [k for k in initial if abs(modified[k]-initial[k]) > 1e-4]
    results["changed_parameters"] = changed
    if not changed:
        raise ValueError("試験用の操作がパラメータに反映されません。")
    blob = a.raw_state
    if not blob:
        raise ValueError("保存した状態が空です。")
    results["state_bytes"] = len(blob)
    if initial_b != param_values(b):
        raise ValueError("片方の操作が別インスタンスの設定に干渉しました。")
    # Exercise both in the same process. Instance B must keep its initial settings.
    baseline = render(b, name)
    if initial_b != param_values(b):
        raise ValueError("処理後に別インスタンスの設定が変化しました。")
    b.raw_state = blob
    recalled = param_values(b)
    if set(recalled) != set(modified):
        raise ValueError("復元後のパラメータの集合が一致しません。")
    error = {k: abs(recalled[k]-modified[k]) for k in modified}
    results["max_recall_error"] = max(error.values())
    mismatched=[k for k in error if not np.isfinite(error[k]) or error[k] > 1e-4]
    if mismatched:
        raise ValueError("保存と復元後の値が不一致です。 " + ", ".join(mismatched))
    restored = render(b, name)
    if param_values(b) != recalled:
        raise ValueError("復元した値が処理後に変化しました。")
    results["state_audio_difference"] = rms(baseline-restored)


def run_checks(name, path):
    out = dict(product=name, cases=[], failures=[], metrics={})
    def check(title, fn):
        try:
            details=fn()
            out["cases"].append(dict(test=title, ok=True, **(details or {})))
        except Exception as exc:
            out["cases"].append(dict(test=title, ok=False))
            out["failures"].append(f"{title} / {type(exc).__name__} / {exc}")
    def require(condition, text):
        if not condition:
            raise ValueError(text)
    def load():
        return pedalboard.load_plugin(str(path))
    p=load()
    out["host_info"] = dict(name=p.name, manufacturer=p.manufacturer_name, version=p.version,
                            instrument=bool(p.is_instrument))
    def identity():
        require(name.casefold() == p.name.casefold(), "製品名が一致しません。")
        require(p.is_instrument if name!="Frost" else p.is_effect, "音源とFXの種類が一致しません。")
        require(bool(p.manufacturer_name) and bool(p.version), "メーカー名または版が空です。")
    check("identity", identity)

    def idle():
        audio = render(p,name,stimulus="silence")
        out["metrics"]["idle_peak"] = peak(audio)
        if name=="Inflection":
            # The host may supply an active transport even with no MIDI.
            out["metrics"]["idle_mode"] = "active" if peak(audio)>SILENCE else "silent"
        else:
            require(peak(audio)<=SILENCE, "無入力時に音が出ています。")
    check("idle", idle)

    def process_trial(rate, block):
        audio=render(p,name,rate,block)
        power=peak(audio)
        require(min(peak(audio[0]), peak(audio[1]))>ACTIVE, "左右のいずれかが無音です。")
        require(power<=MAX_PEAK, f"ピークが試験上限を超えました。{power:.6g}")
        details = dict(rate=rate, frames=block, peak=power, rms=rms(audio),
                       host_reported_latency=int(p.reported_latency_samples),
                       left_peak=peak(audio[0]), right_peak=peak(audio[1]))
        if name == "Frost":
            # Catch stale host compensation by checking the very first render
            # after a sample-rate change as well as the subsequent render.
            def dry_offset(y):
                return int(np.argmax(np.abs(y[0]))) - rate//10
            offset = dry_offset(audio)
            steady = render(p, name, rate, block)
            details.update(dry_offset=offset, repeated_dry_offset=dry_offset(steady),
                           repeated_host_reported_latency=int(p.reported_latency_samples))
            require(offset == 0 and dry_offset(steady) == 0,
                    f"ホスト補正後に原音がずれました。初回 {offset:+d}、再試行 {dry_offset(steady):+d} サンプル")
            require(abs(steady[0,rate//10] - .375) < 1e-5 and
                    abs(steady[1,rate//10] + .250) < 1e-5, "既定の原音比率が一致しません。")
        expected = 160 if name == "Frost" else 32
        require(int(p.reported_latency_samples) == details["host_reported_latency"] == expected,
                f"ホスト報告レイテンシー {details['host_reported_latency']}、期待値 {expected} サンプル")
        return details
    for rate in RATES:
        for block in BLOCKS:
            check(f"audio/{rate}/{block}",lambda:process_trial(rate,block))

    def note_probe():
        soft=render(load(),name,velocity=24)
        loud=render(load(),name,velocity=112)
        quiet=rms(soft)
        strong=rms(loud)
        out["metrics"].update(rms_velocity24=quiet,rms_velocity112=strong,
                              velocity_difference=rms(loud-soft), pre_note_peak=peak(loud[:,:4800]))
        if name=="Resonance":
            require(peak(loud[:,:4800])<=SILENCE,"指定したノートより前に発音しました。")
            require(strong > quiet*1.01,"MIDI強弱による出力差が小さすぎます。")
        require(peak(loud)>ACTIVE,"MIDI試験で発音しません。")
    def tail_probe():
        reference = load()
        impulse = render(reference, name)
        burst = render(reference, name, stimulus="burst")
        # Impulse at 100 ms. Noise burst ends at 140 ms. Observe from 150 ms on.
        a, b = peak(impulse[:,7200:]), peak(burst[:,7200:])
        out["metrics"].update(impulse_tail_peak=a, burst_tail_peak=b,
                              impulse_tail_rms=rms(impulse[:,7200:]),
                              burst_tail_rms=rms(burst[:,7200:]), burst_peak=peak(burst))
        # This edition uses a fixed grain seed. Exercise fresh allocations
        # repeatedly so that a missing initialization cannot hide in one run.
        worst = 0.0
        for _ in range(16):
            fresh = load()
            worst = max(worst, peak(impulse-render(fresh,name)),
                        peak(burst-render(fresh,name,stimulus="burst")))
        out["metrics"].update(fresh_instances=16, max_fresh_difference=worst)
        require(a>ACTIVE, "インパルス後に残響がありません。")
        require(b>ACTIVE, "40msの試験バースト後に残響がありません。")
        require(worst<=1e-6, "同じ信号を使った別インスタンスの処理結果が一致しません。")
        require(peak(burst)<=MAX_PEAK,"短い試験バーストでピークが上限を超えました。")
    check("tail" if name=="Frost" else "midi", tail_probe if name=="Frost" else note_probe)
    check("state/instances",lambda:state_check(load,name,out["metrics"]))
    out["passed"] = sum(c["ok"] for c in out["cases"])
    return out


def run_isolated(name,path):
    # A native crash or a hang is a host-test failure, not a skipped product.
    try:
        r = subprocess.run([sys.executable, str(Path(__file__).resolve()),"--worker",name,str(path)],
                           capture_output=True,text=True,errors="replace",timeout=150)
        lines = [s for s in r.stdout.splitlines() if s.startswith(PREFIX)]
        if r.returncode or len(lines)!=1:
            error=(r.stderr.strip() or r.stdout.strip())[-750:]
            raise RuntimeError(f"worker exit {r.returncode}  {error}")
        return json.loads(lines[0][len(PREFIX):])
    except Exception as exc:
        return dict(product=name, passed=0,cases=[],failures=[str(exc)])


def main():
    if len(sys.argv)==4 and sys.argv[1]=="--worker":
        result=run_checks(sys.argv[2],Path(sys.argv[3]))
        print(PREFIX+json.dumps(result,allow_nan=False),flush=True)
        return 0
    parser=argparse.ArgumentParser(description="D’APRÈS VST3  /  Pedalboard")
    parser.add_argument('build',type=Path,help="CMake のビルドディレクトリ")
    parser.add_argument('--config',default='Release',choices=['Release','Debug','RelWithDebInfo','MinSizeRel'])
    parser.add_argument('--product',choices=PRODUCTS)
    parser.add_argument('--json',type=Path,help="新規のJSONファイルに結果を保存")
    opt=parser.parse_args()
    if opt.json and opt.json.exists(): parser.error("保存先は既に存在します。別のパスを指定してください。")
    report=dict(platform=platform.system(),machine=platform.machine(),python=platform.python_version(),
                pedalboard=pedalboard.__version__,numpy=np.__version__,format="VST3",config=opt.config,
                rates=list(RATES),blocks=list(BLOCKS),products=[])
    for name in ([opt.product] if opt.product else PRODUCTS):
        bundle=(opt.build/f"{name}_artefacts"/opt.config/"VST3"/f"{name}.vst3").resolve()
        if bundle.is_dir():
            item=run_isolated(name,bundle)
            files=[p for p in (bundle/"Contents").glob("*/*") if p.is_file() and
                   (p.suffix in (".so",".vst3") or p.parent.name=="MacOS")]
            item["binary_sha256"] = {str(f.relative_to(bundle)):hashlib.sha256(f.read_bytes()).hexdigest()
                                      for f in sorted(files)}
        else:
            item=dict(product=name,passed=0,cases=[],failures=[f"バンドルがありません。{bundle}"])
        report["products"].append(item)
        print(f"{name:<12} {item['passed']}/{len(item['cases'])} " + ("FAIL" if item["failures"] else "PASS"))
        for failure in item['failures']: print("  "+failure)
        if item.get("metrics"): print(" ",json.dumps(item["metrics"],ensure_ascii=False))
    if opt.json:
        with opt.json.open("x",encoding="utf-8") as f:
            json.dump(report,f,indent=2,ensure_ascii=False,allow_nan=False)
            f.write("\n")
    return int(any(p["failures"] for p in report["products"]))


if __name__=="__main__":
    sys.exit(main())
