"""Run python3 tools/audio/build.py RAW_DIR with numpy and ffmpeg.
Place each licensed FLAC there as SOURCE_ID.flac (see sources.json).
"""
import json
from pathlib import Path
import subprocess
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
RAW = Path(sys.argv[1])
OUT = ROOT / 'public/audio/game'
RATE = 44100
PAD = round(.12 * RATE)


def decode(source, end):
    args = ['ffmpeg', '-v', 'error', '-threads', '1', '-i', RAW / (source + '.flac'),
            '-t', str(end + .1), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.check_output(args), '<f4')


def level(x, target):
    # Preserve transient dynamics. Never compress or clip a loud peak to reach the target.
    return x * min(.84 / np.max(abs(x)), target / np.sqrt(np.mean(x*x)))


def render(key, raw, start, duration, overlap=0, attack=None):
    first = round(start * RATE)
    x = raw[first:first + round(duration * RATE)].copy()
    assert len(x) == round(duration * RATE) and len(x) > RATE * .03, key
    entry = {}
    if overlap:
        # Crossfade at the tail. The wrap then joins consecutive source samples.
        n = round(overlap * RATE)
        assert len(x) > 2 * n, key
        phase = np.linspace(0, np.pi / 2, n)
        x[-n:] = x[-n:] * np.cos(phase) + x[:n] * np.sin(phase)
        x = x[n:]
        entry['loop'] = round(len(x) / RATE, 7)
    else:
        n = min(len(x) // 4, round(.08 * RATE))
        x[:32] *= np.linspace(0, 1, 32)
        x[-n:] *= np.linspace(1, 0, n)

    target = .155 if key.startswith('engine_') else .19
    x = level(x, target)
    if attack:
        source, offset, seconds, join, *gain = attack
        n = round(join * RATE)
        i = round(offset * RATE)
        lead = decode(source, offset + seconds)[i:i + round(seconds * RATE)]
        assert len(lead) == round(seconds * RATE) and 0 < n < min(len(lead), len(x)), key
        lead = level(lead, target) * (gain[0] if gain else 1)
        lead[:32] *= np.linspace(0, 1, 32)
        fade = np.linspace(0, 1, n)
        if overlap:
            # Join to a copy of the loop tail so the repeat stays intact.
            lead[-n:] = lead[-n:] * (1 - fade) + x[-n:] * fade
            entry['intro'] = round(len(lead) / RATE, 7)
            x = np.r_[np.zeros(PAD), lead, x, x[:PAD]]
        else:
            lead[-n:] = lead[-n:] * (1 - fade) + x[:n] * fade
            x = np.r_[lead, x[n:]]
    elif overlap:
        x = np.r_[x[-PAD:], x, x[:PAD]]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE),
                    '-ac', '1', '-i', '-', '-threads', '1', '-q:a', '0', OUT / (key + '.mp3')],
                   input=x.astype('<f4').tobytes(), check=True)
    return entry


index = {}
for source, info in json.loads(Path(__file__).with_name('sources.json').read_text()).items():
    if not info['cuts']:
        continue  # attack only
    samples = decode(source, max(c[0] + c[1] for c in info['cuts'].values()))
    for key, cut in info['cuts'].items():
        index[key] = render(key, samples, *cut)
(ROOT / 'src/client/audio/recordings.json').write_text(json.dumps(index, indent=1) + '\n')
