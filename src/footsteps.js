// The layout matches audio/movement.py. Keep the arena independent of the
// music transport so muting the soundtrack never changes the ground material.
const slots = 24;
const duration = .6;
const limit = (n) => Math.min(1, Math.max(0,n));

export class Footsteps {
  constructor(random = Math.random) {
    this.random = random;
    this.reset(0);
  }
  reset(stage) {
    this.stage = stage;
    this.bags = new Map();
    this.contact = this.mob = this.scuff = -Infinity;
  }
  // Shuffle each foot separately, with no repeat across bag boundaries.
  take(key, count) {
    let bag = this.bags.get(key);
    if (!bag) {
      bag = { pool: [], last: -1 };
      this.bags.set(key, bag);
    }
    if (!bag.pool.length) {
      for(let i=0; i<count; i++) bag.pool.push(i);
      if (bag.last>=0) [bag.pool[0],bag.pool[bag.last]]=[bag.last,0];
    }
    const first = bag.pool.length===count && bag.last>=0 ? 1:0;
    const pick=first + Math.floor(this.random()*(bag.pool.length-first));
    const [choice]=bag.pool.splice(pick,1);
    bag.last=choice;
    return choice;
  }
  cue(type,p,now) {
    const stage=p.stage??this.stage;
    let slot, volume, rate=1, pan=0, sweep=0, cutoff=15000;
    if(type==='foot'){
      const hero=p.kind==='hero',boss=p.kind==='boss';
      if(hero && now-this.contact<.104) return;
      if(!hero && !boss) {
        // Limit the crowd, without consuming the player's next footfall.
        if(now-this.mob<.146 || now-this.contact<.049) return;
        this.mob=now;
      }
      if(hero)this.contact=now;
      const speed=p.speed??5.35;
      const speedMix=limit((speed-1.4)/7);
      const running=speed>6.18 || p.kind==='rogue';
      const side=p.side>0?1:0;
      slot=(running?6:0)+side+2*this.take(p.kind+':'+running+':'+side,3);
      const size=Math.sqrt(p.scale??1);
      rate=(.953+.074*speedMix+(side?.009:-.009))/size;
      pan=(side?1:-1)*(hero?.062:.024);
      volume=hero?.168+.114*speedMix:boss?.213:.092;
      cutoff=hero?6930+6050*speedMix:boss?8200:5400;
      if(hero && now-this.scuff<.062)volume*=.68;
    } else if (type==='push' || type==='skid') {
      if(now-this.scuff<.147 || now-this.contact<.062) return;
      this.scuff=now;
      const stop=type==='skid';
      slot=(stop?18:22)+this.take(type,2);
      volume=(stop?.148:.086)*(.62+.38*limit(p.speed/8));
      sweep=p.face*(stop?.19:.11);
      cutoff=stop?8100:5800;
    } else if(type==='jump'){
      slot=12+this.take(type,3);
      volume=now-this.contact<.072?.198:.257;
      sweep=.32* Math.min(1,Math.max(-1,p.travelX/8.4));
      this.contact=now;
    } else if(type==='land'){
      slot=15+this.take(type,3);
      const weight=limit(p.impact??.7);
      volume=.174+.252*weight;
      rate=1.09-.178*weight;
      this.contact=now;
    } else if(type==='dash'){
      slot=20+this.take(type,2);
      volume=.392;
      sweep=(p.act?.dx??p.face)*1.22;
      this.contact=now;
    } else return;
    return {offset:(stage*slots+slot)*duration, duration:duration-.005,
      volume:volume*(.962+this.random()*.076),rate:rate*(.977+this.random()*.046),
      pan,sweep,cutoff};
  }
}
