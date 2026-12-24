"""Cuts the game's sound files from studio recordings. Needs ffmpeg, numpy and scipy.

    python3 tools/audio/build.py <folder for the raw recordings> [sound ...]

Missing recordings are downloaded into that folder (about 350 MB). Name sounds to rebuild only those.
Sources and licence: see sources.json and ASSETS.md.
"""
import json, os, re, subprocess, sys, urllib.parse
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../public/audio/game')
SOURCES = json.load(open(os.path.join(HERE, 'sources.json')))
RAW = sys.argv[1]
_cache = {}


def raw(name):
    if name not in _cache:
        have = [os.path.join(RAW, f'{name}.{e}') for e in ('flac', 'wav')]
        path = next((p for p in have if os.path.exists(p)), None)
        if not path:
            path = have[0]
            s = SOURCES[name]
            url = f"https://archive.org/download/{s['item']}/" + urllib.parse.quote(re.sub(r'\.\w+$', '.flac', s['file']))
            subprocess.run(['curl', '-sfL', '-o', path, url], check=True)
        pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        _cache[name] = np.frombuffer(pcm, np.float32).astype(float)
    return _cache[name]


def filt(x, hz, kind, zero=False):
    return (sosfiltfilt if zero else sosfilt)(butter(2, hz, kind, fs=SR, output='sos'), x)


def cut(name, start, length, db=0, pitch=1.0, hp=30, lp=None, fade=0.05, rise=0.002, at=0.0):
    """One layer: a piece of a recording, set to a fixed loudness and then moved by `db`."""
    a = int(start * SR)
    x = raw(name)[a:a + int(length * pitch * SR)]
    if pitch != 1:
        x = np.interp(np.arange(0, len(x) - 1, pitch), np.arange(len(x)), x)
    x = filt(x, hp, 'high')
    if lp:
        x = filt(x, lp, 'low')
    x = loud(x) * 10 ** (db / 20)
    n, m = int(fade * SR), max(1, int(rise * SR))
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    x[:m] *= np.linspace(0, 1, m)
    return np.concatenate([np.zeros(int(at * SR)), x])


def loud(x, target=-14):
    """Sets the loudest 50 ms to a fixed level."""
    w = int(0.05 * SR)
    p = np.convolve(x ** 2, np.ones(w) / w, 'same').max()
    return x * 10 ** (target / 20) / np.sqrt(p + 1e-12)


def mix(*layers):
    out = np.zeros(max(map(len, layers)))
    for x in layers:
        out[:len(x)] += x
    return out


def limit(x, top=0.92):
    """Rounds off peaks above two thirds of full scale and leaves the rest alone."""
    k = top * 0.66
    a = np.abs(x)
    return np.where(a <= k, x, np.sign(x) * (k + (top - k) * np.tanh((a - k) / (top - k))))


def looped(x, seconds, blend=0.25, tonal=False):
    """A piece that repeats without a seam. Tonal sounds are cut to whole cycles first."""
    n, b = int(seconds * SR), int(blend * SR)
    if tonal:
        head, spread = x[:b], int(0.05 * SR)
        n = max(range(n - spread, min(n + spread, len(x) - b)), key=lambda i: np.dot(head, x[i:i + b]) / (np.linalg.norm(x[i:i + b]) + 1e-9))
    x = x[:n + b].copy()
    t = np.linspace(0, 1, b)
    # In step, the two ends add up. Out of step, only their power does.
    up, down = (t, 1 - t) if tonal else (np.sqrt(t), np.sqrt(1 - t))
    x[:b] = x[:b] * up + x[n:n + b] * down
    return x[:n]


def steady(name, start, length, hz0, hz1):
    """A piece of a rev sweep, stretched so its pitch stands still. Returns it with that pitch."""
    x = raw(name)[int(start * SR):int((start + length) * SR)]
    f = np.linspace(hz0, hz1, len(x))
    phase = np.cumsum(f) / f.mean()
    return np.interp(np.arange(phase[0], phase[-1]), phase, x), f.mean()


def engine(name, start, hz, hz1=None, seconds=1.6, hp=35, lp=None, bright=0):
    if hz1:
        x, hz = steady(name, start, seconds + 0.5, hz, hz1)
    else:
        x = raw(name)[int(start * SR):int((start + seconds + 0.5) * SR)]
    x = filt(x, hp, 'high', True)
    if lp:
        x = filt(x, lp, 'low', True)
    # Exhaust microphones miss the top end that small speakers rely on.
    x = x + bright * filt(x, 600, 'high', True)
    return dict(loop=looped(x, seconds, 0.2, True), hz=hz)


def bed(*layers, seconds, blend=0.4):
    return dict(loop=mix(*[looped(x, seconds, blend) for x in layers]))


ENGINES = {
    # Plymouth Hemi Cuda V8
    'engine_apex_0': lambda: engine('eng_cuda', 9, 10.8, seconds=2.2, lp=5000),
    'engine_apex_1': lambda: engine('eng_cuda', 97, 18.3, lp=5000),
    'engine_apex_2': lambda: engine('eng_cuda', 210, 30.65, lp=5000),
    'engine_apex_3': lambda: engine('eng_cuda', 250, 39.1, lp=5000),
    # BMW S1000RR superbike
    'engine_viper_0': lambda: engine('eng_s1000', 10, 43.2, bright=3),
    'engine_viper_1': lambda: engine('eng_s1000', 55, 66.6, bright=3),
    'engine_viper_2': lambda: engine('eng_s1000', 68, 115, bright=3),
    'engine_viper_3': lambda: engine('eng_s1000', 80, 163, bright=3),
    'engine_viper_4': lambda: engine('eng_s1000', 93, 242, bright=3),
    # Husaberg 500 dirt bike, one long pull
    'engine_ruckus_0': lambda: engine('eng_husa', 18.4, 28.5, 30.5, seconds=1.2),
    'engine_ruckus_1': lambda: engine('eng_husa', 24.4, 39, 42, seconds=1.0),
    'engine_ruckus_2': lambda: engine('eng_husa', 30.4, 48.5, 51.5, seconds=1.0),
    'engine_ruckus_3': lambda: engine('eng_husa', 36.2, 61, 65.5, seconds=0.9),
    # Eight-motor camera drone
    'engine_phantom_0': lambda: engine('eng_drone', 40, 225, seconds=2.4, hp=90),
    # Keeway 50 cc moped, one long pull
    'engine_checkout_0': lambda: engine('eng_moped', 2.5, 49, 50.5, seconds=1.4),
    'engine_checkout_1': lambda: engine('eng_moped', 13.5, 70.3, 72.3, seconds=1.2),
    'engine_checkout_2': lambda: engine('eng_moped', 23.5, 90.5, 95.5, seconds=1.0),
    'engine_checkout_3': lambda: engine('eng_moped', 36, 125.5, 126.5, seconds=1.4),
    # M8 Greyhound armoured car
    'engine_bunker_0': lambda: engine('eng_m8', 7, 13.3, seconds=2),
    'engine_bunker_1': lambda: engine('eng_m8', 55, 18.95),
    'engine_bunker_2': lambda: engine('eng_m8', 64, 21.96),
    'engine_bunker_3': lambda: engine('eng_m8', 85, 26.8),
}

SOUNDS = {
    'skid': lambda: bed(cut('skid_circles', 99, 5, hp=180), cut('skid_wet', 17.4, 3.5, -2, hp=500, pitch=0.7), seconds=3),
    'brake': lambda: bed(cut('skid_wet', 17.5, 2.2, hp=350), seconds=1.6),
    'wind': lambda: bed(cut('wind', 40, 6, hp=120), seconds=5),
    'scrape': lambda: bed(cut('steeldrag', 3.75, 3.1, hp=150), seconds=2.6),
    'reverse': lambda: bed(cut('reverse_vette', 3.4, 2, hp=220), seconds=1.4),
    'wall_light': lambda: mix(cut('metalhit4', 0.155, 0.5, -3), cut('woodhit', 0.005, 0.2, -4, pitch=0.7, lp=1500)),
    'wall_heavy': lambda: mix(cut('hitcrash199', 0.05, 1.2, hp=70, fade=0.4), cut('carlight', 0, 1.6, -5, lp=7000, fade=0.5)),
    'bump': lambda: mix(cut('carsmash', 0.83, 0.8, -1, fade=0.3), cut('hitcrash199', 0.08, 0.4, -2, pitch=1.25, fade=0.2)),
    'rocket_launch': lambda: mix(cut('rocket_shot', 0.02, 1.9, hp=60, lp=6000, fade=0.7), cut('fw_launch', 0.15, 0.9, -9, lp=5000, fade=0.4)),
    'rocket_fly': lambda: bed(cut('fw_launch', 0.9, 2.3), cut('ignition', 3, 2.3, -4, hp=120, pitch=1.4), seconds=1.8),
    'explosion_rocket': lambda: mix(cut('expl_large8', 0, 3, hp=40, fade=1), cut('expl_large8', 0, 2.4, -4, hp=350, fade=1)),
    'explosion_grenade': lambda: mix(cut('expl_large7', 0.03, 2.4, hp=40, fade=0.8), cut('expl_large7', 0.03, 2.4, -4, hp=300, fade=0.8), cut('expl_notail', 0, 1.2, -4, pitch=1.15, hp=200, fade=0.4)),
    'explosion_mine': lambda: mix(cut('expl_med', 0, 2.6, fade=0.8), cut('carlight', 0, 1.3, -10, at=0.12, fade=0.4)),
    'gun_shot_0': lambda: cut('gun_m1919', 0.283, 0.55, fade=0.25),
    'gun_shot_1': lambda: cut('gun_m1919', 4.603, 0.55, fade=0.25),
    'gun_hit_kart': lambda: cut('bul_metal', 0.095, 0.5, hp=250, fade=0.2),
    'gun_hit_wall': lambda: cut('bul_concrete', 0.075, 0.26, fade=0.1),
    'grenade_throw': lambda: mix(cut('swish2', 1.02, 0.5, fade=0.2), cut('cock', 0.37, 0.16, -9)),
    'grenade_bounce': lambda: cut('pipe', 0.44, 0.45, fade=0.2),
    'mine_drop': lambda: mix(cut('barrel', 0, 0.35, fade=0.25, hp=120), cut('switch', 0.015, 0.15, -3, at=0.12), cut('minebeep', 0, 0.09, -10, fade=0.01, at=0.26)),
    'mine_fizzle': lambda: cut('pwrdown', 0, 0.8, fade=0.4),
    'shield_on': lambda: cut('barrier', 0.2, 1.4, fade=0.7, hp=60),
    'shield_hum': lambda: bed(cut('forcefield', 10, 5, hp=70), seconds=4),
    'shield_block': lambda: mix(cut('capshield', 0.55, 1.1, fade=0.5), cut('bul_metal', 0.1, 0.4, -6, fade=0.2)),
    'shield_off': lambda: cut('barrier', 31.6, 1.3, fade=0.7, hp=60),
    'crate_pickup': lambda: mix(cut('woodhit', 0.005, 0.5, -2, hp=120, fade=0.2), cut('lvlup', 0, 1.1, -2, hp=200, at=0.04, fade=0.6)),
    'crate_back': lambda: mix(cut('swish5', 0.14, 0.4, -4, fade=0.2), cut('uiselect', 1.49, 0.3, -4, at=0.12, fade=0.1)),
    'hit_confirm': lambda: mix(cut('switch', 0.015, 0.12, pitch=1.2), cut('bul_metal', 0.1, 0.1, -5, pitch=1.4)),
    'hurt': lambda: mix(cut('hitcrash90', 0.3, 0.6, hp=130, fade=0.3), cut('bul_metal', 0.1, 0.3, -5, hp=250, fade=0.15)),
    'low_health': lambda: mix(cut('minebeep', 0, 0.12, pitch=0.35, lp=3000, fade=0.02), cut('minebeep', 0, 0.12, pitch=0.35, lp=3000, fade=0.02, at=0.2)),
    'empty': lambda: cut('cock', 0.36, 0.2, fade=0.06),
    'ko': lambda: mix(cut('expl_notail', 0, 1.3, fade=0.5), cut('carsmash', 0.83, 0.9, -2, at=0.02, fade=0.3), cut('carsmash', 3.86, 2, -5, at=0.35, fade=0.6)),
    'ko_yours': lambda: cut('lvlup', 0, 2.2, hp=200, fade=1.2),
    'respawn': lambda: cut('compup', 0, 1.7, fade=0.4),
    'ui_hover': lambda: cut('btn', 0.045, 0.1, pitch=1.3),
    'ui_click': lambda: cut('switch', 0.015, 0.18),
    'ui_open': lambda: cut('uiback', 0.55, 0.5, fade=0.2),
    'ui_back': lambda: cut('uiback', 2.06, 0.5, fade=0.2, pitch=1.15),
    'ui_select': lambda: cut('uiselect', 0.49, 0.4, fade=0.15),
    'ui_confirm': lambda: mix(cut('uiselect', 4.49, 0.5, fade=0.2), cut('cock', 0.3, 0.28, -5)),
    'flame': lambda: bed(cut('ignition', 2.2, 5, hp=220, pitch=1.3), cut('housefire', 30, 5, -5, hp=500), cut('burner', 8, 5, -5, hp=700), seconds=4),
    'ignite': lambda: mix(cut('torch', 0.1, 0.95, fade=0.3, pitch=1.1, hp=120), cut('flamer', 0.55, 0.9, -1, hp=180, fade=0.5)),
    'horn': lambda: cut('hornvolvo', 10.93, 0.95, fade=0.12, rise=0.01, hp=120),
    'swing': lambda: cut('swish2', 1.76, 0.45, fade=0.2),
    'hit': lambda: mix(cut('stick13', 0.255, 0.45, fade=0.2), cut('woodhit', 0.005, 0.25, -4, fade=0.1)),
}
# Audio kept either side of a loop. MP3 shifts files by a few milliseconds; a loop taken from the middle is unaffected.
PAD = 0.12


def save(name, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '112k',
                    os.path.join(OUT, f'{name}.mp3')], input=pcm, check=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(HERE, '../../src/client/audio/recordings.json')
    index = json.load(open(path)) if os.path.exists(path) else {}
    everything = {**ENGINES, **SOUNDS}
    for name in sys.argv[2:] or everything:
        made = everything[name]()
        entry = {}
        if isinstance(made, dict):
            x = limit(loud(made['loop'], -16))
            entry = {'loop': round(len(x) / SR, 6), **({'hz': round(made['hz'], 2)} if 'hz' in made else {})}
            p = int(PAD * SR)
            x = np.concatenate([x[-p:], x, x[:p]])
        else:
            x = limit(loud(made, -11))
        save(name, x)
        index[name] = entry
        print(name, entry, f'{len(x) / SR:.2f}s peak {np.abs(x).max():.2f}')
    json.dump({k: index[k] for k in everything if k in index}, open(path, 'w'), indent=1)


main()
