"""Render the offline movement bank. Run from the repository root.

44.1 kHz stereo, 600 ms slots, 24 slots per arena (see src/footsteps.js).
Only fixed, SHA-256 checked CC0 recordings are read. Source credits in README.md.
"""
from pathlib import Path
import hashlib
import io
import json
import math
import re
import subprocess
import sys
import urllib.request
import zipfile

cache = Path('node_modules/.orchestra/steps')
sys.path.insert(0, str(cache.parent / 'lib'))
import numpy as np
import soundfile as sf
from imageio_ffmpeg import get_ffmpeg_exe
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

SR = 44100
SLOT = round(.6 * SR)
sources = {
    'impact-sounds.zip': '029d734af1582474edf3a694d1b0cebc97c1c152f2f39fa34d4c2bafc5de77f8',
    'rpg-audio.zip': '6dbeaf8544da958d8f2adcb4a4a4b76c1ade34a05f8ab9edccd327da7375f38b',
    'Fantozzi-footsteps.7z': '415d360e0911c1c1c5355ee94023b772e6f4044f59b9b580610e7dbffd1840fd',
}


def fetch(name):
    path = cache / name
    if not path.exists():
        cache.mkdir(exist_ok=True, parents=True)
        client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor())
        if name.endswith('.zip'):
            page = 'https://kenney.nl/assets/' + path.stem
            client.addheaders = [('Referer', page)]
            html = client.open(page, timeout=15).read().decode()
            key = re.search("data-download-id='([^']+)'", html)[1]
            with client.open('https://kenney.nl/download-link/' + key, timeout=15) as response:
                url = json.load(response)['url']
        else:
            url = 'https://opengameart.org/sites/default/files/' + name
        data = client.open(url, timeout=30).read()
    else:
        data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != sources[name]:
        raise ValueError(f'Unexpected source version for {name}. See audio/README.md')
    if not path.exists():
        path.write_bytes(data)
    return path


def read_samples():
    recordings = {}

    def decode(key, data):
        x, rate = sf.read(io.BytesIO(data), always_2d=True)
        x = x.mean(axis=1)
        if rate != SR:
            factor = math.gcd(rate, SR)
            x = resample_poly(x, SR // factor, rate // factor)
        recordings[key] = x

    for name in sources:
        path = fetch(name)
        if name.endswith('.zip'):
            with zipfile.ZipFile(path) as pack:
                for entry in pack.namelist():
                    key = Path(entry).stem
                    if entry.endswith('.ogg') and key.startswith((
                            'footstep', 'impactSoft_heavy', 'beltHandle', 'cloth',
                            'handleSmallLeather', 'dropLeather')):
                        decode(key, pack.read(entry))
        else:
            for surface in ['Stone', 'Sand']:
                for foot in 'LR':
                    for n in range(1, 4):
                        key = f'{surface}{foot}{n}'
                        member = f'Fantozzi-footsteps/flac/Fantozzi-{key}.flac'
                        decode(key, subprocess.check_output(['tar', '-xOf', path, member]))
    return recordings


def band(x, lo, hi):
    return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x, axis=0)


def spatialize(y, stage, rng):
    # Stone courtyard, high vaulted hall, broken basalt with short dark reflections.
    length, wet, ceiling = [(.30, .104, 6200), (.55, .293, 7300), (.39, .169, 4100)][stage]
    reflection = np.zeros_like(y)
    t = np.arange(round(SR * length)) / SR
    for ch in range(2):
        ir = band(rng.normal(size=len(t)), 190, ceiling) * np.exp(-6.8 * t / length)
        ir *= np.minimum(1, np.maximum(0, (t - .019) / .023))
        ir /= np.linalg.norm(ir)
        for dt, amp in [(.012, .56), (.033, -.39), (.058, .24)]:
            ir[round((dt * [1, 1.46, .85][stage] + .0037 * ch) * SR)] += amp
        reflection[:, ch] = fftconvolve(y.mean(axis=1), ir)[:SLOT]
    return y + wet * reflection


def render(samples, stage, slot):
    rng = np.random.default_rng(703 + 100 * stage + slot)
    y = np.zeros((SLOT, 2))
    side = 1 if slot % 2 else -1
    n = slot % 6
    variant = ('R' if side > 0 else 'L') + str(n // 2 + 1)
    walk, run = slot < 6, 6 <= slot < 12
    jump, land = 12 <= slot < 15, 15 <= slot < 18
    brake, dash, start = 18 <= slot < 20, 20 <= slot < 22, slot >= 22

    def layer(source, vol, delay, duration, low, high, speed=1, pan=0, trim=None, attack=.0015, decay=.032):
        x = samples[source] if isinstance(source, str) else source
        # Align the start of the heel strike, not the loudest point of the step.
        if trim is None:
            a = max(0, np.argmax(abs(x) > .068 * max(abs(x))) - int(.0022 * SR))
        else:
            a = round(SR * trim)
        offset = round(delay * SR)
        size = min(round(duration * SR), SLOT - offset, int((len(x) - a) / speed))
        t = np.arange(size) / SR
        segment = np.interp(a + np.arange(size) * speed, np.arange(len(x)), x)
        segment = band(segment, low, high)
        envelope = np.clip(t / attack, 0, 1) * np.clip((size / SR - t) / decay, 0, 1) ** 1.6
        # Balance short attacks and softer scrapes by their strongest 20 ms.
        energy = np.convolve(segment ** 2, np.ones(882) / 882, 'same')
        value = segment * envelope * vol / np.sqrt(energy.max() + 1e-12)
        y[offset:offset + size] += value[:, None] * np.sqrt([1 - pan, 1 + pan])

    def air(length, rise, level):
        # Sweeping, stereo cloth displacement with no pitched oscillator.
        for channel in (0, 1):
            noise = rng.standard_normal(round(length * SR))
            u = np.arange(len(noise)) / SR
            for low, high, gain, peak in [(100, 610, 1, rise), (670, 3600, .39, rise * .68)]:
                stream = band(noise, low, high)
                envelope = (u / peak) ** 2 * np.exp(2 - 2 * u / peak)
                envelope *= np.clip((length - u) / .064, 0, 1)
                y[:len(u), channel] += level * gain * envelope * stream / stream.std()

    def slipstream():
        # Sweep resonances past the listener in sequence, then leave a soft air tail.
        # Shared body and channel-specific high bands keep the low end centred.
        t = np.arange(SLOT) / SR
        for hz, centre, spread, amp in [
                (5300, .055, .026, .043), (2810, .079, .031, .073),
                (1520, .100, .038, .101), (791, .118, .043, .154),
                (398, .140, .060, .206), (175, .154, .068, .183),
                (2650, .259, .070, .041)]:
            signal = rng.normal(size=SLOT)
            for channel in range(2):
                wave = band(signal if hz < 500 else rng.normal(size=SLOT), .68*hz, 1.34*hz)
                envelope = np.exp(-.5*((t-centre-.006*channel)/spread)**2)
                y[:,channel] += amp*wave/wave.std()*envelope*np.minimum(1, t/.032)

    hard = f'footstep_concrete_00{(slot + stage) % 5}'
    leather = ['footstep00', 'footstep05', 'footstep01', 'footstep08', 'footstep02', 'footstep07'][n]
    stone = 'Stone' + variant
    sand = 'Sand' + variant
    weight = f'impactSoft_heavy_00{slot % 5}'
    rate = [1, 1.048, .914][stage] * rng.uniform(.963, 1.036)
    gear = 'beltHandle' + str(1 + slot % 2)
    if walk or run or land:
        # Distinct heel, sole and toe. A sprint shortens the double impact.
        touch = .019 if run else .036 if walk else .028
        touch *= rng.uniform(.83, 1.14)
        layer(leather, .625, 0, .13 if run else .169, 93, 3900, rate * (.90 if not run else .985))
        layer(hard, .34, .002, .071, 120, 3950, rate * .79)
        layer(weight, .48 if land else .345 if run else .21, .005, .126, 54, 245, 1.19 if land else 1.45)
        layer(stone, [.126, .192, .148][stage], touch, .081 if run else .121, 540, 6270, rate * 1.06)
        if stage != 1:
            layer(sand, .12 if not stage else .084, touch * .55, .119, 870, 8050, rate, -.12 * side)
        if land:
            layer('footstep09', .48, .046, .163, 72, 2300, .88)
            layer('dropLeather', .29, .011, .22, 87, 3200, .98, side * .17)
            layer(gear, .026, .045, .144, 1670, 6700, .71, -.23 * side)
            air(.284, .05, .049)
        else:
            layer('cloth3' if side < 0 else 'cloth2', .144 if run else .104,
                  .012, .16 if run else .19, 420, 5300, 1.31, -.23 * side, attack=.019)
            if n in (1, 4, 5):
                layer(gear, .026 if run else .017, .038, .117, 2100, 7900, .83, side * .31)
    elif brake or start:
        layer(sand, .186, .003, .158, 685, 5250, .97, -.15 * side, attack=.009)
        layer(stone, .143, .008, .164, 470, 5100, .94, .08 * side, trim=.057)
        layer('handleSmallLeather', .26, 0, .152, 180, 5200, 1.25)
        layer(hard, .49, .047 if brake else .003, .086, 96, 2150, .74)
        layer('cloth2', .24, .014, .179, 132, 3100, 1.06, .2 * side)
    elif jump:
        layer(hard, .55, 0, .087, 93, 3900, .89)
        layer(leather, .5, .004, .11, 122, 3300)
        layer(stone, .14, .021, .129, 590, 6500)
        layer('cloth3', .37, .009, .246, 260, 5300, 1.21, side * .17)
        layer(gear, .016, .026, .145, 1960, 5600, .85, -.17 * side)
        air(.35, .062, .175)
    elif dash:
        layer(hard, .31, 0, .073, 110, 3800, .78)
        layer('dropLeather', .4, 0, .19, 84, 1600, 1.25)
        layer('cloth2', .33, .031, .21, 250, 5660, 1.12, side * .17)
        layer(sand, .14, .127, .164, 610, 6000, 1.12)
        air(.395, .082, .168)
        slipstream()

    y = spatialize(band(y, 44, 15200), stage, rng)
    # Retain headroom for rapid overlapping contacts and the music bus.
    ref = y[:round(SR * (.28 if dash or jump else .175))]
    y = .91 * np.tanh(y * (.158 / ref.std()))
    y[:44] *= np.linspace(0, 1, 44)[:, None]
    y[-1323:] *= np.linspace(1, 0, 1323)[:, None]
    return y


def preview(bank):
    """Short, music-free listening copy. The build only embeds the main bank."""
    span = round(SR * 5.6)
    mix = np.zeros((3 * span, 2))
    for room in range(3):
        def play(slot, at, volume, pan, end=None):
            a = (room * 24 + slot) * SLOT
            out = room * span + round(at * SR)
            x = bank[a:a + SLOT]
            p = pan if end is None else pan + (end-pan)*np.minimum(1, np.arange(SLOT) / (.23*SR))
            mix[out:out+SLOT] += x * volume * np.column_stack(
                np.broadcast_arrays(np.sqrt(1-p), np.sqrt(1+p)))

        play(22, 0, .075, -.33)
        for i, slot in enumerate([0, 3, 4, 1, 2, 5]):
            play(slot, .2+.223*i, .235, -.33+i*.079+(-1)**i*.049)
        for i, slot in enumerate([8, 11, 6, 9, 10, 7]):
            play(slot, 1.61+.168*i, .281, .18-i*.097+(-1)**i*.062)
        play(18, 2.59, .143, -.35)
        play(12+room, 3.03, .255, -.35, -.14)
        play(15+room, 3.61, .408, -.13)
        play(20+room%2, 4.46, .381, -.63, .61)
    return mix * (.84 / np.max(np.abs(mix)))


def encode(path, audio):
    subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-f', 'f32le',
                    '-ar', str(SR), '-ac', '2', '-i', 'pipe:0', '-c:a', 'libmp3lame',
                    '-q:a', '1', path], input=audio.astype('<f4').tobytes(), check=True)


def main():
    samples = read_samples()
    reel = np.concatenate([render(samples, stage, slot) for stage in range(3) for slot in range(24)])
    encode('audio/movement.mp3', reel)
    encode('audio/movement-preview.mp3', preview(reel))
    mastered, hz = sf.read('audio/movement.mp3')
    assert hz == SR and mastered.shape == reel.shape
    for clip in mastered.reshape(72, SLOT, 2):
        assert np.max(np.abs(clip)) < 1 and .05 < clip[:8000].std() < .24
        assert np.max(np.abs(clip[-441:])) < .012
    print('72 stereo cues, 43.2 seconds, peak', round(float(abs(mastered).max()), 3))


if __name__ == '__main__':
    main()

