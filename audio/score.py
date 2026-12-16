"""Render three original seamless stereo movements.
Run from the project root after audio/samples.py. No audio network requests at runtime.
"""
import pathlib, sys, subprocess, functools
from samples import cache
sys.path.insert(0,str(cache/'lib'))
import numpy as np
import soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt
from imageio_ffmpeg import get_ffmpeg_exe

S=44100
out=pathlib.Path('audio')
pitch={}
for f in sorted(cache.glob('*.wav')):
    if '-' in f.stem:
        name,n=f.stem.split('-')
        note=12*(int(n[-1])+(1 if name=='harp' else 2))+[0,2,4,5,7,9,11]['CDEFGAB'.index(n[0])]+int('#' in n)
        pitch.setdefault(name,{})[note]=f.stem

@functools.lru_cache(None)
def read(name, long_take=False):
    x,s=sf.read(cache/(name+'.wav'),frames=-1 if long_take else 5*S,always_2d=True,dtype='float32')
    assert s==S
    mono=x.mean(axis=1)
    start=max(0,np.argmax(abs(mono)>abs(mono).max()*.044)-int(.009*S))
    x=x[start:]
    if x.shape[1]==1:x=np.repeat(x,2,axis=1)
    # Bring dynamic layers into a comparable range using the strongest 50 ms.
    power=np.sqrt(np.mean(np.square(x[:(len(x)//2205)*2205].reshape(-1,4410)),axis=1))
    return x/max(.00003,power.max())

def eq(y,low=32,high=16500):
    return sosfilt(butter(2,[low,high],'band',fs=S,output='sos'),y,axis=0).astype('f')

def space(y,length,wet,rng):
    # Different early reflections on each wall and a decorrelated, damped late tail.
    result=y.copy()
    t=np.arange(int(length*S))/S
    for side in [0,1]:
        impulse=eq(rng.normal(size=len(t)),160,6750)*np.exp(-6*t/length)*np.minimum(1,t*16)
        impulse[:int(.024*S)]=0
        impulse/=np.linalg.norm(impulse)
        for delay,a in zip([.019,.034,.067,.094,.122],[.31,.26,-.18,.15,.12]):
            impulse[round(S*(delay+.004*side))]+=a
        mix=y[:,side]*.74+y[:,1-side]*.32
        result[:,side]+=wet*fftconvolve(mix,impulse.astype('f'))[:len(y)]
    return result

def save(name,y,bitrate):
    print(name, 'seconds',round(len(y)/S,2),'dB RMS',round(20*np.log10(np.std(y)),1),'stereo correlation',round(np.corrcoef(y.T)[0,1],2),flush=True)
    subprocess.run([get_ffmpeg_exe(),'-loglevel','error','-y','-f','f32le','-ar',str(S),'-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a',bitrate,str(out/(name+'.mp3'))],input=y.astype('<f4').tobytes(),check=True)

def sample(instrument,key,secs,detune):
    bank=pitch.get(instrument)
    root=min(bank,key=lambda k:abs(key-k)) if bank else 0
    src=read(bank[root] if bank else instrument, secs > 5)
    ratio=2**((key-root+detune)/12)
    n=min(round(secs*S),int((len(src)-2)/ratio))
    u=np.arange(n,dtype='f')*ratio
    i=u.astype('i')
    return src[i]+(src[i+1]-src[i])*(u-i)[:,None]

def pan(x,p):
    c=x.mean(axis=1,keepdims=True)
    return (c+.81*(x-c))*np.sqrt([1-p,1+p])

# Concert pitch. Bass, bowed inner part and a sustained upper voice.
# Each group of four measures has its own dynamic contour.
HARMONY = [
    [  # D minor, an open fifth on the ramparts
        (38, 45, 62), (38, 53, 57), (34, 50, 57), (36, 52, 55),
        (31, 50, 58), (34, 53, 62), (33, 50, 57), (33, 52, 57),
        (38, 53, 57), (36, 52, 55), (34, 50, 53), (38, 45, 53),
        (41, 48, 57), (40, 48, 55), (31, 50, 58), (38, 53, 57),
        (34, 53, 62), (31, 50, 58), (40, 50, 55), (33, 52, 57),
        (38, 45, 53), (36, 48, 55), (34, 50, 57), (33, 52, 57),
    ],
    [  # G minor, suspended seconds in the chapel
        (31, 50, 58), (31, 53, 57), (39, 46, 55), (34, 50, 53),
        (36, 51, 55), (31, 50, 57), (39, 46, 55), (38, 45, 57),
        (31, 50, 55), (34, 53, 62), (41, 48, 57), (39, 46, 55),
        (36, 51, 58), (38, 50, 57), (31, 46, 53), (41, 48, 57),
        (39, 46, 55), (34, 50, 53), (36, 51, 55), (38, 45, 57),
        (31, 50, 58), (31, 53, 57), (39, 46, 55), (38, 45, 55),
    ],
    [  # D pedal, the semitone above it returns at the throne
        (38, 45, 50), (38, 45, 53), (38, 46, 51), (38, 45, 50),
        (34, 41, 50), (31, 46, 50), (39, 46, 55), (33, 45, 52),
        (38, 45, 53), (38, 46, 51), (36, 43, 51), (38, 45, 50),
        (31, 50, 58), (34, 53, 57), (39, 46, 55), (38, 45, 53),
        (38, 45, 50), (38, 46, 51), (34, 41, 50), (33, 45, 52),
        (38, 45, 53), (36, 43, 51), (39, 46, 55), (38, 45, 50),
    ],
]
TEMPO = (72, 64, 80)
TRACKS = ('wind', 'tides', 'umbra')
DYNAMICS = [
    (.62, .75, .85, .72, .54, .66, .8, .57, .9, .83, .76, .54,
     .64, .75, .82, .89, 1, .85, .78, .64, .53, .64, .72, .48),
    (.54, .66, .73, .6, .82, .69, .57, .46, .69, .8, .83, .62,
     .51, .6, .77, .83, .93, .86, .75, .63, .62, .56, .47, .45),
    (.8, .71, .89, .58, .78, .87, 1, .65, .83, .69, .63, .48,
     .66, .79, .77, .86, 1, .92, .86, .75, .8, .65, .76, .58),
]

# Entries are timed in quarter notes within the movement. Each soloist
# leaves room for the next one. Long rests let the landscape come through.
SOLOS = [
    [
        ('horn', 2, .18, [(57, 2.5), (53, 1), (50, 3.7)]),
        ('cello', 9.5, .22, [(50, 1.5), (53, 1), (52, 2.7)]),
        ('flute', 18, .125, [(62, 1.5), (65, .5), (69, 2.75), (65, 1), (62, 2.8)]),
        ('horn', 30.5, .195, [(52, 1.5), (57, 2.8), (62, 1.2), (60, 2), (55, 1.8)]),
        ('cello', 40, .185, [(53, 2.8), (52, 1.2), (50, 2.8)]),
        ('flute', 49.5, .115, [(60, 1.5), (65, 1), (64, 2.8), (62, .75), (60, .5), (58, 3)]),
        ('horn', 61, .18, [(53, 1), (57, 2), (62, 3), (65, 1), (62, 3)]),
        ('cello', 71, .22, [(46, 1), (50, 2.5), (46, 1.5), (45, 3.5)]),
        ('flute', 82, .09, [(69, 2), (67, 1.5), (64, .5), (62, 3.5)]),
    ],
    [
        ('flute', 3, .118, [(62, 1), (69, 2.5), (67, 1.5), (63, 3)]),
        ('cello', 13.5, .19, [(53, 1.5), (50, 1), (51, 2.8), (55, 1), (50, 3.8)]),
        ('flute', 24.5, .09, [(70, 1.5), (67, 1), (63, 1), (62, 2.7)]),
        ('horn', 34, .135, [(50, 2), (53, 1.5), (58, 2.5), (57, 3.2)]),
        ('flute', 43.5, .125, [(65, .5), (67, 3), (70, 1.5), (67, 1.5), (63, 2), (62, 3)]),
        ('cello', 56.5, .185, [(50, 1.5), (46, 2), (48, 2), (53, 2), (55, 3.3)]),
        ('flute', 66.5, .135, [(67, 1.5), (74, 2.5), (72, 1), (70, .5), (67, 2.5), (63, 1.5), (62, 2.5)]),
        ('cello', 81, .14, [(46, 1.5), (50, 1.5), (53, 3), (50, 3.6)]),
    ],
    [
        ('bone', 1, .16, [(38, 2.75), (45, 3.5)]),
        ('horn', 8, .165, [(51, 2.75), (46, 1.25), (50, 2.5)]),
        ('cello', 18.5, .195, [(50, 1.5), (55, 2), (58, 2), (55, 2.7), (51, 1.3), (52, 2.3)]),
        ('horn', 32, .19, [(57, 3.5), (58, 2), (55, 2.5), (51, 2), (48, 2), (50, 3)]),
        ('cello', 51, .19, [(50, 1), (53, 2.5), (50, 1.5), (51, 3), (46, 1), (45, 3)]),
        ('bone', 63, .13, [(45, 1), (38, 3.65), (39, 3.6)]),
        ('horn', 68, .175, [(58, 2.5), (55, 1.5), (53, 3), (50, 1), (52, 3.2)]),
        ('cello', 80.5, .175, [(45, 1.5), (50, 2), (48, 1.5), (43, 2.5), (46, 2.5), (39, 1.5), (38, 3)]),
    ],
]

# Position and upper roll-off. The brass sits farther back than the harp.
SEATS = {
    'bass': (.08, 1450), 'cello': (.31, 2800), 'vln': (-.5, 3400),
    'horn': (-.24, 1800), 'bone': (.21, 1350), 'flute': (-.12, 2850),
    'harp': (.46, 4400), 'short': (.23, 1800), 'timp': (-.18, 1300),
    'skin': (-.04, 900), 'gong': (.41, 1250),
}


def score(stage):
    rng = np.random.default_rng(901 + stage)
    beat = 60 / TEMPO[stage]
    bars = HARMONY[stage]
    total = round(len(bars) * 4 * beat * S)
    mix = np.zeros((total, 2), dtype='f')

    def play(inst, key, when, beats, level, attack=.18, release=.34, pos=None):
        position, color = SEATS[inst]
        start = round((when * beat + rng.uniform(-.015, .015)) * S) % total
        sound = sample(inst, key, beats * beat + release, rng.uniform(-.033, .033))
        t = np.arange(len(sound)) / S
        # Cosine crossfades join slow bow changes and soften detached notes.
        fade_in = np.minimum(1, t / attack)
        fade_out = np.minimum(1, (len(sound) / S - t) / release)
        env = np.sin(.5 * np.pi * fade_in) * np.sin(.5 * np.pi * fade_out)
        if attack > .05:
            env *= .72 + .28 * np.sin(np.pi * t / t[-1])
        voice = pan(eq(sound, 32, color), position if pos is None else pos)
        voice *= (level * rng.uniform(.94, 1.04) * env)[:, None]
        split = min(len(sound), total - start)
        mix[start:start + split] += voice[:split]
        mix[:len(sound) - split] += voice[split:]

    # Stagger entrances, bow the pedal across bar lines and let the upper
    # strings fall away completely between some of the calls.
    for bar, (root, inner, top) in enumerate(bars):
        t = 4 * bar
        level = DYNAMICS[stage][bar]
        if bar % 2 == 0 or bars[bar - 1][0] != root:
            tied = bar % 2 == 0 and bar + 1 < len(bars) and bars[bar + 1][0] == root
            play('bass', root, t - .26, 7.92 if tied else 3.92, .2 * level, .59, .79)
        # Thin the harmony around woodwind entries and the chapel's solo cello.
        if bar not in ((4, 11, 20), (3, 4, 5, 14, 15, 20, 21, 22), (11,))[stage]:
            play('cello', inner, t - .36, 3.91, .17 * level, .63, .88)
        if bar not in (3, 7, 11, 19, 23):
            inst = 'vln' if top >= 55 else 'cello'
            play(inst, top, t + .13, 3.68, .127 * level, .94, 1.02, -.46)
        if bar in (1, 8, 13, 16, 17):
            play('vln', inner + 12, t + .43, 3.2, .071 * level, 1.1, 1.16, -.19)
        if stage == 2 and bar in (1, 2, 5, 8, 9, 14, 16, 17, 18, 20):
            for offset, gain in [(0, .13), (1.5, .077), (3, .088)]:
                play('short', root + 12, t + offset, .49, level * gain, .029, .34)

    for instrument, start, level, notes in SOLOS[stage]:
        for i, (key, length) in enumerate(notes):
            last = i == len(notes) - 1
            strength = .85 if last else .92 if length <= 1 else 1
            attack = .31 if i == 0 else min(.16, .25 * length * beat)
            play(instrument, key, start - .08, length - .06, level * strength,
                 attack, .64 if last else .22, .09 if instrument == 'cello' else None)
            start += length

    # Isolated rolled harp chords, with a longer echo in the chapel.
    plucks = [
        (0, 3, 6, 8, 11, 12, 15, 17, 20, 22),
        (0, 1, 3, 4, 6, 8, 9, 11, 12, 14, 15, 16, 18, 20, 21, 23),
        (4, 7, 11, 13, 18, 22),
    ]
    for bar in plucks[stage]:
        root, inner, top = bars[bar]
        keys = (root + 12, inner + 12, top + 12, root + 24)
        rhythm = ((0, .72, 1, 2.5), (.5, 1.5, 2.22, 2.5), (0, .21, .49, 2))[bar % 3]
        for i, offset in enumerate(rhythm):
            volume = (.148, .21, .085)[stage] * (1, .64, .73, .49)[i]
            play('harp', keys[i], bar * 4 + offset, 2.58, volume, .009, .8)
        if stage == 1 and bar % 3 == 0:
            play('harp', keys[2], bar * 4 + 3.36, 2.6, .036, .03, .83, -.62)

    accents = [
        (0, 15.5, 16, 32, 47, 56, 64, 67, 76, 80),
        (0, 24, 32, 55.5, 56, 64, 76),
        (0, 3, 8, 11.5, 16, 22, 24, 27, 31.5, 32, 38, 40, 48, 51, 56,
         62.5, 63.5, 64, 67, 68, 72, 75, 79.5, 80, 88),
    ]
    for t in accents[stage]:
        bar = int(t // 4)
        volume = DYNAMICS[stage][bar] * (.3, .16, .36)[stage] * (1 if t % 4 == 0 else .47)
        play('skin', -2, t, 2.25, volume, .014, .57)
        if t % 8 == 0:
            # The timpani sample rings at 121.5 Hz. Tune it to the bass.
            play('timp', bars[bar][0] - 46.72, t, 2.66, volume * .58, .023, .65)
    for t in (0, 32, 64):
        play('gong', -5, t, 4, (.046, .033, .07)[stage], .29, 1.22)

    # Feed the previous cycle to the room so reverb and filter history
    # at the first sample match what is sounding at the end of the loop.
    length = (3.45, 4.6, 3.1)[stage]
    pre = round((length + .5) * S)
    dry = eq(np.concatenate((mix[-pre:], mix)), 37, 7600)
    hall = space(dry, length, (.56, .64, .51)[stage], rng)[pre:]
    return .93 * np.tanh(hall / (9.15 * np.std(hall)))


def preview():
    # Use the actual masters at equal gain. Only fade the excerpt boundaries.
    excerpts = []
    for name, start in zip(TRACKS, (0, 41, 46)):
        clip, rate = sf.read(out / (name + '.mp3'), start=start * S, frames=10 * S, dtype='float32')
        assert rate == S
        ramp = np.sin(np.linspace(0, np.pi / 2, S // 2))[:, None] ** 2
        clip[:len(ramp)] *= ramp
        clip[-len(ramp):] *= ramp[::-1]
        excerpts.append(clip)
    save('music-preview', np.concatenate(excerpts), '160k')


if __name__ == '__main__':
    for stage, name in enumerate(TRACKS):
        save(name, score(stage), '160k')
    preview()

