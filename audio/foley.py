"""Build a single gapless reel of game sounds from CC0 percussion and original DSP."""
from score import *
from scipy.signal import chirp

rng=np.random.default_rng(934)
reel=[]
def effect(name,events,noise=(),tone=()):
    y=np.zeros((S*2,2),dtype='f')
    def layer(x,delay,vol,position,att=.002,tail=.082):
        s=int(delay*S)
        x=x[:len(y)-s]
        t=np.arange(len(x)) / S
        env=vol*np.minimum(1,t/att)*np.minimum(1,(len(x)/S-t)/tail)**1.66
        y[s:s+len(x)]+=pan(x,position)*env[:,None]
    for inst,key,duration,delay,vol,pos in events:
        layer(sample(inst,key,duration,0),delay,vol,pos,.001,min(.32,duration*.34))
    for lo,hi,delay,duration,attack,vol,pos in noise:
        x=eq(rng.normal(size=(round(S*duration),2)),lo,hi)
        x/=x.std()
        layer(x,delay,vol,pos,attack,duration-attack)
    for f,to,delay,duration,level in tone:
        x=chirp(np.arange(round(S*duration))/S,f,duration,to,method='logarithmic')
        layer(np.column_stack([x,x]),delay,level,0,.009,duration-.009)
    y=space(y,1.23,.182,rng)
    y[-4410:]*=np.linspace(1,0,4410)[:,None]
    y=.88*np.tanh(y/(np.percentile(abs(y[:14000]),99.7)*.85+.02))
    print(len(reel),name,flush=True)
    reel.append(y)
for j in range(3):
    effect('edge'+str(j),[
        ('anvil',2-3*j,.26+j*.061,.005,.37,.06),('iron',-4-j*3,.16,.011,.66,-.13),
        ('skin',3-j*3,.39,.007,.71,.01),('wood',-5-j,.116,.0,.47,.07),
        ('shimmer',-5,.26,.045,.105,-.39)],
        [(450,4200,0,.11,.002,.62,-.05),(2000,12400,.013,.062,.004,.36,.07)],
        [(229,49,0,.17,1.36)])
effect('heavy',[('gong',5,1.38,.026,.166,.19),('bassdrum',-2,1.02,.029,1,.0),
    ('anvil',-7,.49,0,.56,-.31),('iron',2,.28,.037,.41,.21),('snare',-8,.28,.023,.57,.14),
    ('crash',-5,.68,.019,.125,-.39),('click',-8,.24,.092,.21,.44)],
    [(89,1410,.008,.44,.044,.67,.05),(2000,9340,0,.09,.005,.46,.0)],[(146,33,.011,.44,1.34)])
effect('glass',[('spark',-1,1.17,.009,.33,.13),('anvil',4,.66,.01,.39,-.06),
    ('iron',-8,.33,.03,.65,-.05),('gong',-1,1.65,.043,.21,.06),('crash',5,.89,.016,.36,-.12)],
    [(1200,9900,.009,.29,.014,.41,.18)])
effect('wind',[('shimmer',-11,.31,0,.16,-.13)],[(320,1260,0,.31,.107,.8,-.26),(1570,8400,.042,.27,.09,.48,.31),(126,631,.053,.25,.083,1,.04)],[(188,503,.019,.11,.3),(436,96,.11,.17,.51)])
effect('fire',[('bassdrum',-6,1.37,.002,.941,.01),('gong',-5,1.93,0,.29,-.31),('wood',-9,.37,.08,.19,.34)],
    [(50,640,.013,1.12,.066,.81,.19),(560,2840,0,.53,.143,.38,-.31),(1000,5500,.042,.633,.175,.23,.34)],
    [(99,24,0,.71,1)])
for variant in range(3):
    effect('step'+str(variant),[('skin',6,.146,0,.62,0),('tom',-8,.094,.01,.19,.1),
        ('click',-11,.07,.009,.19,-.1),('shimmer',-9,.157,.034,.063,.16)],
        [(120,880,.006,.102,.009,.26,.11),(720,4650,.021,.164,.016,.121,.03)]+
        ([(1100,7600,.023,.248,.054,.341,-.29)] if variant==1 else
         [(4000,11700,.043,.161,.033,.116,.13)] if variant==0 else [(130,1180,.033,.22,.018,.32,-.2)]))
effect('omen',[('gong',-3,1.77,.021,.44,.1),('scrape',-6,.85,0,.201,-.27),('timp',-8,.59,.02,.82,.19)],
       [(133,595,.001,.64,.22,.386,0)],[(134,48,.01,.46,.73)])
effect('chime',[('bell',79,1.2,0,.54,-.18),('bell',86,1.4,.082,.41,.35),('harp',62,1.4,.017,.63,-.41)])
effect('lift',[('scrape',3,.346,0,.13,.03),('spark',4,.606,.129,.22,.22)],
       [(630,3210,.007,.34,.119,.92,-.17),(320,714,.021,.37,.08,.49,.14)])
save('foley',np.concatenate(reel),'176k')
