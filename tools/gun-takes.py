"""Packs the recorded gunshots in public/sounds/gun-*.mp3. Needed only to change them: the results are in the repository.

    pip install lameenc
    python tools/gun-takes.py <folder with <gun>_n0.wav, _n1 (near), _f0, _f1 (far); 16 bit, mono>

Where the recordings come from: public/sounds/CREDITS.md. The silence at both ends is cut off and the end fades out.
"""
import array
import os
import sys
import wave

import lameenc

GUNS = 'revolver twins rifle carbine shotgun sawedoff buffalo gatling'.split()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'sounds')


def pack(path):
    with wave.open(path) as w:
        assert w.getnchannels() == 1 and w.getsampwidth() == 2, path
        rate, a = w.getframerate(), array.array('h', w.readframes(w.getnframes()))
    peak = max(abs(x) for x in a)
    start = max(0, next(i for i, x in enumerate(a) if abs(x) > peak * 0.03) - rate // 1000)
    end = min(len(a), max(i for i, x in enumerate(a) if abs(x) > peak * 0.01) + rate // 20)
    cut, fade = a[start:end], rate // 10
    for i in range(1, fade + 1):
        cut[-i] = int(cut[-i] * i / fade)
    enc = lameenc.Encoder()
    enc.set_bit_rate(96)
    enc.set_in_sample_rate(rate)
    enc.set_channels(1)
    enc.set_quality(2)
    enc.silence()
    return enc.encode(cut.tobytes()) + enc.flush()


for gun in GUNS:
    for take in ('n0', 'n1', 'f0', 'f1'):
        with open(os.path.join(OUT, f'gun-{gun}-{take}.mp3'), 'wb') as f:
            f.write(pack(os.path.join(sys.argv[1], f'{gun}_{take}.wav')))
