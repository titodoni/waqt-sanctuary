#!/usr/bin/env python3
"""Generate waqt_chime.wav: a short, soft, original chime. Our own work; license = project license.
Sine partials with exponential decay, 2 soft strikes, ~2.2s, 16-bit mono 44.1kHz.
Usage: python3 scripts/make-chime.py [out.wav]
"""
import math, struct, sys, wave

SR = 44100
DUR = 2.2
OUT = sys.argv[1] if len(sys.argv) > 1 else "artifacts/waqt/android/app/src/main/res/raw/waqt_chime.wav"

# (start_s, base_hz, gain)
STRIKES = [(0.0, 523.25, 1.0), (0.38, 783.99, 0.8)]
# (ratio, amp, decay_per_s)
PARTIALS = [(1.0, 1.0, 2.2), (2.0, 0.35, 3.2), (3.01, 0.12, 4.5), (4.2, 0.05, 6.0)]

n = int(SR * DUR)
buf = [0.0] * n
for start, f0, g in STRIKES:
    s0 = int(start * SR)
    for i in range(s0, n):
        t = (i - s0) / SR
        attack = min(1.0, t / 0.012)  # soft 12 ms attack avoids click
        v = 0.0
        for r, a, d in PARTIALS:
            v += a * math.exp(-d * t) * math.sin(2 * math.pi * f0 * r * t)
        buf[i] += g * attack * v
peak = max(abs(x) for x in buf) or 1.0
fade = int(0.05 * SR)
frames = bytearray()
for i, x in enumerate(buf):
    x = x / peak * 0.5  # about -6 dBFS: gentle
    if i > n - fade:
        x *= (n - i) / fade
    frames += struct.pack("<h", int(max(-1, min(1, x)) * 32767))
with wave.open(OUT, "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(bytes(frames))
print("wrote", OUT, f"{DUR}s")
