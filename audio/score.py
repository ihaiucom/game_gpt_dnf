"""Render three original seamless stereo movements and a percussion/foley reel.
Run from the project root after audio/samples.py. No audio network requests at runtime.
"""
import pathlib, sys, random, subprocess, math, functools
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
def read(name):
    x,s=sf.read(cache/(name+'.wav'),frames=5*S,always_2d=True,dtype='float32')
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
    src=read(bank[root] if bank else instrument)
    ratio=2**((key-root+detune)/12)
    n=min(round(secs*S),int((len(src)-2)/ratio))
    u=np.arange(n,dtype='f')*ratio
    i=u.astype('i')
    return src[i]+(src[i+1]-src[i])*(u-i)[:,None]

def pan(x,p):
    c=x.mean(axis=1,keepdims=True)
    return (c+.81*(x-c))*np.sqrt([1-p,1+p])

# D minor, B flat, F, C, G minor, A dominant, E half-diminished, A minor, E flat.
chords=[(38,53,57,62),(34,53,58,62),(41,53,57,60),(36,52,55,60),(31,50,55,58),
        (33,52,57,61),(40,50,55,58),(33,52,57,60),(39,51,55,58)]
changes=[
 [0,1,2,3,4,0,1,5,0,1,2,3,4,1,5,5,1,3,0,7,4,1,6,5,0,1,2,3,4,1,5,5],
 [4,0,8,1,3,4,0,5,4,1,8,3,4,0,1,5,8,1,0,4,3,1,0,5,4,0,8,1,3,4,5,5],
 [0,0,8,5,0,1,4,5,0,8,1,5,4,0,8,5,1,3,0,0,4,1,8,5,0,8,0,1,4,8,5,5]
]
# Phrases are written in concert pitch, lengths in quarter notes.
phrases=[
 [[(62,1.5),(65,.5),(69,1),(67,1)],[(65,2),(62,1),(58,1)],[(60,1),(65,1),(69,1.5),(72,.5)],[(67,3),(64,1)],
 [(67,1.5),(69,.5),(70,1),(67,1)],[(69,2.5),(65,.5),(62,1)],[(65,1),(62,1),(58,1),(62,1)],[(61,3),(57,1)]],
 [[(67,1),(70,.5),(74,1.5),(72,.5),(70,.5)],[(69,2),(65,1),(62,1)],[(63,1.5),(67,.5),(70,1),(75,1)],[(74,2),(70,1),(65,1)],
 [(67,.5),(69,.5),(72,2),(76,1)],[(74,1.5),(70,.5),(67,2)],[(69,1),(65,.5),(64,.5),(62,2)],[(64,1.5),(61,.5),(57,2)]],
 [[(62,.75),(62,.25),(69,1),(65,1),(62,1)],[(69,2),(74,2)],[(75,1.5),(74,.5),(70,1),(67,1)],[(64,1),(61,2),(57,1)],
 [(62,1),(65,.5),(69,.5),(74,2)],[(70,1.5),(69,.5),(65,1),(62,1)],[(67,2),(70,1),(74,1)],[(73,2.5),(69,.5),(64,1)]]
]
def score(stage):
    R=random.Random(710+stage)
    rng=np.random.default_rng(901+stage)
    beat=60/[119,104,144][stage]
    total=round(128*beat*S)
    y=np.zeros((total+6*S,2),dtype='f')
    def play(inst,n,t,d,vol,p,release=.19,detune=0):
        start=round((1+t*beat+R.uniform(-.012,.012))*S)
        src=sample(inst,n,d*beat+release,detune+R.uniform(-.046,.046))
        a=np.arange(len(src))/S
        env=np.clip(a/.006,0,1)*np.clip((len(src)/S-a)/release,0,1)**1.52
        if inst in ('vln','cello','flute','horn','bone','bass','trumpet'):
            env*=.88+.16*np.sin(3.14*a/(beat*d))+.03*np.sin(a*15)
        y[start:start+len(src)]+=pan(src,p)*(vol*R.uniform(.91,1.06)*env[:,None])
    def drum(name,beat_pos,gain,p=.0,n=0,d=2):
        play(name,n,beat_pos,d,gain,p,.42)
    for bar,c in enumerate(changes[stage]):
        time=bar*4
        root,a,b,crown=chords[c]
        part=bar//8
        power=[.77,.92,.69,1][part]
        if stage==2:power+=.16
        boss=stage==2
        quiet=stage==1
        # Strings alternate sustained divisi and a syncopated bowed ostinato.
        play('bass',root,time,3.74,.29*power,.17,.32)
        play('cello',a-12,time,3.62,.19*power,.36,.45)
        for j,key in enumerate((a,b,crown)):
            play('vln',key+(12 if j<2 else 0),time,.01+3.72,.096*power,[-.49,-.19,.22][j],.48)
        for j in range(8):
            accent=[1,.48,.72,.91,.54,.69,1,.48][j]
            when=time+j*.5
            if not quiet or part%2:
                v=[root,root+12,a,root,b,a,root+12,a][j]
                play('short',v if v>=36 else v+12,when,.55,.28*accent*power,.26,.105)
                if j in (0,3,6) or boss:
                    play('vshort',[b,crown,a+12,crown][j%4],when,.45,.155*accent*power,-.48,.16)
            if quiet or part==2 or j in (0,3,6):
                harp=[a-12,b,crown,a+12,b+12,crown,a+12,b][j]
                play('harp',harp,when,2.06,.227*accent if quiet else .094*accent,.46,.3)
        if j==7 and (boss or part==3):
            for off in [1.75,3.75]:
                play('short',b-12,time+off,.33,.152,.32,.1)
        # Low brass punctuates the cadence and the third movement.
        if boss or part==3 or bar%8 in (0,4,7):
            for k in ([0,1.5,3] if boss else [0]):
                play('bone',root+12,time+k,.74 if boss else 2.66,.195*power,.32,.32)
                play('horn',a,time+k,.82 if boss else 2.8,.141*power,-.3,.26)
        clock=time
        melody=phrases[stage][bar%8]
        if part==2 or changes[stage][bar]!=changes[stage][bar%8]:
            melody=[(crown+7 if c in (0,4) else b+12,1.5),(a+12,.5),(crown,2)]
        for note,duration in melody:
            if quiet and part!=3:
                play('flute',note+(12 if note<67 else 0),clock,duration-.045,.294,-.14,.17)
                play('vln',note,clock,duration,.127,-.61,.22)
                if clock==time:play('bell',note+12,clock,2.7,.071,.64,.4)
            elif part==2:
                play('cello',note-12,clock,duration,.327,.17,.19)
                play('flute',note+12,clock,duration,.113,-.27,.21)
            else:
                play('horn',note,clock,duration-.04,.308,-.21,.198)
                play('vln',note+(12 if part%2 or boss else 0),clock,duration,.213,-.52,.212)
                if boss or part==3:play('trumpet',note,clock,duration-.035,.131,.235,.213)
            clock+=duration
        if bar%8==0:
            drum('crash',time,.14 if quiet else .29,.47,d=5)
            drum('gong',time,.114,-.14,-3,5)
        if bar%8==7:
            drum('swell',time+1,.178,-.44,d=4)
            drum('rattle',time+2,.153,.27,d=1.88)
        for k in ([0,1.5,2,3.5] if boss else [0,2.5] if not quiet or part%2 else [0]):
            drum('bassdrum',time+k,.57*power*(1 if k==0 else .65),-.06,-1.7)
            drum('timp',time+k,.35*power,.18,root-44)
        for k in [1,3]:
            if not quiet or part%2:drum('snare',time+k,.246*power,.24,-3.8,.83)
            drum('tom',time+k+.5,.19*power,-.31,-3,.9)
        if bar%4==3:
            for i in range(4):drum('high',time+3+i*.25,.12+.052*i,-.19,-4+i,.68)
        if part!=2:
            for i in range(4):drum('shimmer',time+i+.5,.061,.49,1,.45)
    wet=space(eq(y),2.7 if stage==1 else 2.05,.53 if stage==1 else .414,rng)
    # Fold release tails across the loop point before mastering.
    result=wet[S:S+total].copy()
    result[-S:]+=wet[:S]
    result[:len(wet)-S-total]+=wet[S+total:]
    result=.91*np.tanh(result/(np.std(result)*5.06))
    save(['wind','tides','umbra'][stage],result,'176k')

if __name__=='__main__':
    for stage in range(3):score(stage)

