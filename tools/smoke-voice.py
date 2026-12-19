"""Records the smoker's voice: the line, the horse's line, every saying in tools/smoke-sayings.txt and, for lighting up near
death, every one in tools/smoke-sayings-dying.txt.

    python tools/smoke-voice.py [voice] [deepen] [only]

voice: a Microsoft neural voice (default de-DE-ChristophNeural). deepen: below 1 plays it back like a slowed tape, lower and
slower (0.88 is about two semitones), 1 leaves it (the chosen take: Christoph, 1). Needs `pip install edge-tts av numpy` and the internet; only the game's own
lines are sent. only: which to record again, like 1,31,d2 (dN: a dying one; the line and the horse are then left as they are). Writes public/sounds/smoke-line.mp3, smoke-horse.mp3, smoke-ahh-1.mp3 … and smoke-dying-1.mp3 …
"""
import os, subprocess, sys, tempfile
import av, numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "sounds")
LINE, HORSE = "Erstma ene Rohchen.", "Gaul muss auch erstma ene Rohchen."


def say(voice, text, dst, rate):
    subprocess.run([sys.executable, "-m", "edge_tts", "--voice", voice, f"--rate={rate}", "--pitch=-10Hz", "--text", text, "--write-media", dst],
                   check=True, capture_output=True)
    if os.path.getsize(dst) == 0: raise SystemExit(f"{voice} gave nothing for: {text}")


def deepen(src, dst, k):
    c = av.open(src); rate = c.streams.audio[0].codec_context.sample_rate
    r = av.AudioResampler(format="flt", layout="mono", rate=rate); x = []
    for f in c.decode(audio=0):
        for g in r.resample(f): x.append(g.to_ndarray().reshape(-1))
    c.close(); x = np.concatenate(x)
    y = np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x).astype(np.float32)
    o = av.open(dst, "w"); s = o.add_stream("libmp3lame", rate=rate); s.codec_context.layout = "mono"; s.codec_context.bit_rate = 64000
    fr = av.AudioFrame.from_ndarray(y.reshape(1, -1), format="flt", layout="mono"); fr.sample_rate = rate
    for p in s.encode(fr): o.mux(p)
    for p in s.encode(None): o.mux(p)
    o.close()


def record(voice, k, text, name, rate):
    dst = os.path.join(OUT, name + ".mp3")
    if k == 1: return say(voice, text, dst, rate)
    with tempfile.TemporaryDirectory() as tmp:
        raw = os.path.join(tmp, "raw.mp3"); say(voice, text, raw, rate); deepen(raw, dst, k)


def main():
    voice = sys.argv[1] if len(sys.argv) > 1 else "de-DE-ChristophNeural"
    k = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
    lines = lambda f: [l.strip() for l in open(os.path.join(ROOT, "tools", f), encoding="utf-8") if l.strip() and not l.startswith("#")]
    only = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
    if not only: record(voice, k, LINE, "smoke-line", "-5%"); record(voice, k, HORSE, "smoke-horse", "-5%")
    for tag, name, sayings in [("", "smoke-ahh", lines("smoke-sayings.txt")), ("d", "smoke-dying", lines("smoke-sayings-dying.txt"))]:
        for i, text in enumerate(sayings, 1):
            if only and f"{tag}{i}" not in only: continue
            record(voice, k, text, f"{name}-{i}", "-15%"); print(f"{tag}{i:>2} {text}")
        print(f"{name}: {len(sayings)}; it must match public/js/audio.js")


if __name__ == "__main__":
    main()
