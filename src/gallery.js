import * as T from 'three/webgpu';
import { createActor, animate } from './actors.js';
import { Battle, strideLength, updateGait } from './combat.js';

const cast = [
  ['hero', '凛 · 逐日剑士', 2.23, 1.83, 5.35],
  ['guard', '烬卫', 2.29, 1.81, 2.1],
  ['rogue', '夜魇獒', 1.75, 1.01, 3.85],
  ['mage', '星轨祭司', 3.06, 2.15, 1.66],
  ['knight', '日轮统领', 2.49, 1.81, 1.56],
  ['boss', '蚀日王', 2.58, 1.71, 1.47],
];
export class Gallery {
  constructor(world, menu, local, exit) {
    this.world = world;
    this.menu = menu;
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(21, 1, 0.05, 55);
    this.scene.background = new T.Color(0x0c1427);
    const rim = world.back.clone(),
      key = world.light.clone();
    rim.castShadow = false;
    rim.color.set(0x77bcff);
    key.color.set(0xffe3cb);
    this.scene.add(world.haze.clone(), rim, key);
    const halo = new T.Mesh(
      new T.PlaneGeometry(13, 10),
      new T.MeshBasicMaterial({
        map: world.soft,
        transparent: true,
        color: 0x214878,
        depthWrite: false,
      }),
    );
    halo.position.set(0, 1.4, -4);
    this.scene.add(halo);
    const shadow = new T.Mesh(
      new T.PlaneGeometry(2, 1.15),
      new T.MeshBasicMaterial({
        map: world.soft,
        transparent: true,
        color: 0x01020a,
        depthWrite: false,
      }),
    );
    this.shadow = shadow;
    shadow.rotation.x = -Math.PI / 2;
    this.scene.add(shadow);
    this.art = new T.Group();
    this.scene.add(this.art);
    for (const [r, width] of [
      [1.75, 0.006],
      [1.69, 0.002],
      [1.64, 0.004],
      [1.31, 0.002],
    ]) {
      const ring = new T.Mesh(
        new T.RingGeometry(r - width, r, 152),
        new T.MeshBasicMaterial({ color: 0xbea172, transparent: true, opacity: 0.47 }),
      );
      this.art.add(ring);
    }
    this.art.position.set(0, 1.22, -1.38);
    for (let j = 0; j < 16; j++) {
      const a = (j * Math.PI) / 8;
      const tick = new T.Mesh(new T.OctahedronGeometry(), new T.MeshBasicMaterial({ color: 0xffdb98 }));
      tick.position.set(-1.69 * Math.sin(a), 1.69 * Math.cos(a), 0.01);
      tick.rotation.z = a;
      tick.scale.set(0.014, j % 4 ? 0.046 : 0.122, 0.014);
      this.art.add(tick);
    }
    const nav = menu.querySelector('nav');
    for (const [i, entry] of cast.entries()) {
      const btn = document.createElement('button');
      btn.textContent = entry[1];
      btn.onclick = () => this.select(i);
      nav.append(btn);
    }
    this.buttons = [...nav.children];
    this.tabs = [...menu.querySelectorAll('footer button')];
    this.tabs.forEach((tab, index) => (tab.onclick = () => this.change(index)));
    menu.querySelector('#leave').onclick = exit;
    menu.onpointerdown = (e) => {
      if (e.target.closest('button')) return;
      menu.setPointerCapture(e.pointerId);
      this.drag = local(e)[0];
    };
    menu.onpointermove = (e) => {
      if (!menu.hasPointerCapture(e.pointerId)) return;
      const x = local(e)[0];
      this.turn += ((x - this.drag) * 5) / world.w;
      this.drag = x;
    };
  }
  open() {
    this.menu.hidden = false;
    this.select(0);
    this.change(0);
  }
  close() {
    this.menu.hidden = true;
    this.model?.dispose();
    this.model = null;
    this.preview = null;
  }
  select(i) {
    this.model?.dispose();
    this.index = i;
    const [kind] = cast[i];
    this.model = createActor(kind);
    this.scene.add(this.model.root);
    this.a = {
      kind,
      x: 0,
      z: 0,
      y: 0,
      vy: 0,
      scale: 1,
      face: 1,
      flash: 0,
      recoil: 0,
      knock: 0,
      dead: 0,
      id: 1,
      step: 0,
      gait: 0,
      heading: 0,
      elite: kind === 'boss' || kind === 'knight',
      boss: kind === 'boss',
      reverse: 1,
      run: 0,
      gaitSpeed: 0,
      phase: 1,
    };
    this.buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    this.tabs[4].hidden = i !== 0;
    this.change(this.mode === 4 && i !== 0 ? 2 : (this.mode ?? 0));
  }
  change(mode) {
    this.mode = mode;
    this.t = 0.37;
    this.model.lastT = this.model.blend = this.model.grip = null;
    this.preview = null;
    if (this.index === 0 && mode >= 2) {
      // Replay the same fixed-step controls and attack timelines as combat.
      this.preview = new Battle({ training: true, rng: () => 0.5 });
      this.preview.foes = [];
      this.frame = 0;
      this.remainder = 0;
    }
    this.turn = mode === 0 ? (this.index === 0 ? -0.61 : -0.96) : -0.28;
    this.tabs.forEach((b, j) => b.setAttribute('aria-pressed', String(mode === j)));
  }
  draw(dt) {
    const [kind, , height, eyes, speed] = cast[this.index];
    const a = this.a,
      model = this.model,
      t = (this.t += dt),
      mode = this.mode;
    const head = mode === 0;
    a.run = a.gait = mode === 2 ? 1 : 0;
    a.gaitSpeed = mode === 2 ? speed : 0;
    a.step += (dt * a.gaitSpeed * Math.PI) / strideLength(a);
    a.phase = mode === 3 && a.boss ? 2 : 1;
    a.act = null;
    a.arc = 0;
    if (mode === 3 && !this.preview) {
      const wind = a.boss ? 1.13 : 0.69;
      const clock = t % (wind + 1.03);
      if (clock < wind + 0.54) {
        a.act = {
          name: kind === 'rogue' ? 'pounce' : a.boss ? 'crash' : kind === 'mage' ? 'meteor' : 'cleave',
          wind,
          dur: wind + 0.54,
          t: clock,
        };
        const start = a.boss ? 0.25 : 0.4;
        const u = Math.min(1, Math.max(0, (clock / wind - start) / (1 - start)));
        if (a.boss || kind === 'rogue') a.arc = 0.61 * 4 * u * (1 - u);
      }
    }
    if (this.preview) {
      const battle = this.preview;
      this.remainder += dt * (mode === 3 ? 0.67 : mode === 4 ? 0.64 : 0.9);
      const tick = 1 / 120;
      while (this.remainder >= tick) {
        const cycle = this.frame % 204;
        if (mode === 4 && cycle === 49) battle.press('jump');
        const moving = mode === 2 || (mode === 4 && cycle < 107);
        battle.hero.x = 0;
        battle.updateHero(tick, {
          x: moving ? 1 : 0,
          run: mode === 4 || this.frame % 480 > 240,
          attack: mode === 3 && this.frame % 294 < 157,
        });
        updateGait(battle.hero, tick, battle.emit, battle.stage);
        this.frame++;
        this.remainder -= tick;
      }
      animate(model, { ...battle.hero, x: 0 }, this.frame * tick);
      this.shadow.material.opacity = 0.84 / (1 + battle.hero.y);
    } else {
      this.shadow.material.opacity = 0.84;
      animate(model, a, t);
    }
    model.root.rotation.y += this.turn;
    const cam = this.cam;
    cam.aspect = this.world.w / this.world.h;
    const span = head ? (kind === 'hero' ? 1.04 : 1.61) : height * (mode === 4 ? 2.32 : mode === 3 ? 1.86 : 1.44);
    const center = head ? eyes - 0.069 : mode === 4 ? 1.91 : height * 0.451;
    const x = -0.075 * cam.aspect * span;
    cam.position.set(x, center + (head ? 0.21 : 1.33), span * 2.698);
    cam.lookAt(x, center, 0);
    cam.updateProjectionMatrix();
    this.art.rotation.z += dt * 0.051;
    this.world.gpu.render(this.scene, cam);
  }
}
