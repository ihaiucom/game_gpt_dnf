import * as T from 'three/webgpu';
import { createActor, animate } from './actors.js';
import { clamp } from './combat.js';
import { Kinetics } from './kinetics.js';
import { silhouette } from './regalia.js';

const disk = new T.CircleGeometry(1, 80),
  quad = new T.PlaneGeometry(2, 2),
  rim = new T.RingGeometry(0.967, 1, 80);
const ink = new T.Color();
function softMap() {
  const can = document.createElement('canvas');
  can.width = can.height = 128;
  const ctx = can.getContext('2d'),
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [u, a] of [
    [0, 1],
    [0.36, 0.7],
    [0.69, 0.2],
    [1, 0],
  ])
    grad.addColorStop(u, 'rgba(255,255,255,' + a + ')');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(can);
}
function flat(parent, geometry, color, opacity, y, map = null, add = false) {
  const mat = new T.MeshBasicMaterial({
    color,
    map,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: add ? T.AdditiveBlending : T.NormalBlending,
    side: T.DoubleSide,
  });
  const obj = new T.Mesh(geometry, mat);
  obj.position.y = y;
  obj.rotation.x = -Math.PI / 2;
  obj.renderOrder = 1 + Math.round(y * 1000);
  parent.add(obj);
  return obj;
}
const scale = (obj, x, z = x) => obj.scale.set(x, z, 1);
export class World {
  constructor(canvas) {
    this.scene = new T.Scene();
    this.kinetics = new Kinetics(this.scene);
    this.canvas = canvas;
    this.models = new Map();
    this.areas = new Map();
    this.cam = new T.PerspectiveCamera(19.8, 16 / 9, 0.1, 100);
    this.tmp = new T.Vector3();
    this.soft = softMap();
    this.haze = new T.HemisphereLight(0xfff8ee, 0x7983b9, 1.76);
    this.light = new T.DirectionalLight(0xffe3b4, 2.22);
    this.light.position.set(4, 6, 5);
    this.back = new T.DirectionalLight(0xc7eaff, 3.2);
    this.back.position.set(-9, 14, -8);
    // A transparent receiver lets articulated shadows follow the painting's floor.
    const floor = new T.Mesh(
      new T.PlaneGeometry(30, 19),
      new T.ShadowMaterial({ color: 0x170f28, opacity: 0.42, depthWrite: false }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.006;
    floor.receiveShadow = true;
    this.back.castShadow = true;
    const shadow = this.back.shadow;
    Object.assign(shadow.camera, { left: -11, right: 11, bottom: -10, top: 10, near: 0.1, far: 39 });
    shadow.camera.updateProjectionMatrix();
    shadow.mapSize.set(1536, 1536);
    shadow.bias = -0.00031;
    shadow.normalBias = 0.018;
    shadow.radius = 2.6;
    this.scene.add(floor);
    this.flare = new T.PointLight(0x57caff, 0, 6);
    this.scene.add(this.haze, this.light, this.back, this.flare);
    this.scene.background = new T.Color(0x14151a);
    this.surfaces = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ side: T.DoubleSide }));
    this.scene.add(this.surfaces);
    this.jolt = 0;
    this.zoom = 0;
    this.focus = 0;
    this.shake = 1;
    this.time = 0;
    this.echoes = [];
    this.echoIndex = 0;
    this.nextEcho = 0;
  }
  async init(backgrounds) {
    this.gpu = new T.WebGPURenderer({
      canvas: this.canvas,
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      outputBufferType: T.UnsignedByteType,
    });
    this.gpu.shadowMap.enabled = true;
    this.gpu.shadowMap.type = T.PCFShadowMap;
    const loader = new T.TextureLoader();
    const [maps] = await Promise.all([
      Promise.all(backgrounds.map((url) => loader.loadAsync(url))),
      this.gpu.init(),
    ]);
    for (const m of maps) {
      m.colorSpace = T.SRGBColorSpace;
      m.anisotropy = 4;
    }
    this.maps = maps;
    this.stage(0);
    this.backend = this.gpu.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  }
  stage(n) {
    this.n = n;
    this.surfaces.material.map = this.maps[n];
    this.surfaces.material.needsUpdate = true;
    this.light.color.set([0xffe6cc, 0xd4edff, 0xffdfd6][n]);
    this.back.color.set([0xffe9ae, 0x70f7ff, 0xff8955][n]);
    this.clear();
    this.focus = this.jolt = this.zoom = this.flare.intensity = 0;
    this.framing = 1.087;
    this.beatAge = 10;
    this.kick = 0;
    this.axis = 1;
    this.pitch = 0;
    this.surfaces.material.color.setScalar([0.81, 0.83, 0.79][n]);
  }
  clear() {
    this.kinetics.clear();
    for (const m of this.models.values()) m.dispose();
    for (const g of this.areas.values()) this.removeGround(g);
    for (const echo of this.echoes) echo.root.visible = false;
    this.nextEcho = 0;
    this.models.clear();
    this.areas.clear();
  }
  removeGround(g) {
    g.traverse((o) => o.material?.dispose());
    g.removeFromParent();
  }
  afterimages(h, model, t) {
    const n = h.act?.name;
    if ((n === 'dash' || n === 'pierce') && t >= this.nextEcho) {
      const id = this.echoIndex++ % 4;
      let echo = this.echoes[id];
      if (!echo) {
        echo = this.echoes[id] = createActor('hero', true);
        this.scene.add(echo.root);
      }
      echo.mat.color.set(n === 'dash' ? 0x25bcff : 0xffa528);
      echo.root.visible = true;
      echo.born = t;
      this.nextEcho = t + 0.044;
      echo.root.position.copy(model.root.position);
      echo.root.scale.copy(model.root.scale);
      echo.root.quaternion.copy(model.root.quaternion);
      for (const key in echo.b) {
        echo.b[key].position.copy(model.b[key].position);
        echo.b[key].quaternion.copy(model.b[key].quaternion);
      }
    }
    for (const echo of this.echoes) {
      if (!echo.root.visible) continue;
      const life = 1 - (t - echo.born) / 0.19;
      echo.root.visible = life > 0;
      echo.mat.opacity = 0.19 * clamp(life) ** 1.5;
    }
  }
  camera(cx = 0, raise = 0, zoom = 1) {
    const d = this.dist,
      angle = 0.459;
    const c = this.cam,
      cy = 1.025 + raise;
    c.position.set(cx, cy + d * Math.sin(angle), d * Math.cos(angle));
    c.lookAt(cx, cy, 0);
    c.zoom = zoom;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }
  resize(w, h, quality = 1) {
    this.w = w;
    this.h = h;
    this.gpu.setSize(Math.round(w * quality), Math.round(h * quality), false);
    this.cam.aspect = w / h;
    this.dist = 29.7 * Math.max(1, 1.77 / this.cam.aspect);
    this.camera(0, 0, 1 / 1.09);
    // Reproject the painting through a reference camera onto a floor grid and rear wall.
    // The joint between the two planes stays behind the furthest playable position.
    const pos = [],
      uv = [],
      idx = [],
      cam = this.cam,
      origin = cam.position;
    const ray = (u, v) => new T.Vector3(u * 2 - 1, 1 - v * 2, 0.5).unproject(cam).sub(origin).normalize();
    const edge = ray(0.5, 0.37),
      wall = origin.z - (origin.y * edge.z) / edge.y;
    const rows = [0, 0.37, ...Array.from({ length: 36 }, (_, i) => 0.37 + (0.63 * (i + 1)) / 36)];
    rows.forEach((v, j) => {
      for (const u of [0, 1]) {
        const r = ray(u, v);
        const p = r.multiplyScalar(j === 0 ? (wall - origin.z) / r.z : -origin.y / r.y).add(origin);
        pos.push(p.x, p.y - 0.018, p.z);
        uv.push(u, 1 - v);
      }
      const k = j * 2;
      if (j) idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.surfaces.geometry.dispose();
    this.surfaces.geometry = geo;
    this.camera();
  }
  screen(x, y, z) {
    const v = this.tmp.set(x, y, z).project(this.cam);
    return [(v.x * 0.5 + 0.5) * this.w, (0.5 - v.y * 0.5) * this.h];
  }
  actor(a) {
    const m = createActor(a.kind),
      g = new T.Group();
    const shadow = flat(g, quad, 0x090312, 0.94, 0.004, this.soft);
    scale(shadow, 0.91, 0.56);
    m.mesh.castShadow = true;
    if (a.kind === 'hero' || a.elite) {
      const col = a.elite ? 0xff622f : 0x46dfff;
      scale(flat(g, rim, 0x041329, 0.77, 0.013), 0.82);
      scale(flat(g, rim, col, 1, 0.014), 0.792);
      scale(flat(g, rim, col, 0.48, 0.015, null, true), 0.704);
      scale(flat(g, quad, col, 0.43, 0.016, this.soft, true), 1.12);
    }
    this.scene.add(g, m.root);
    if (a.kind === 'hero') m.outline = silhouette(m.mesh);
    const dispose = m.dispose.bind(m);
    m.dispose = () => {
      m.outline?.dispose();
      dispose();
      this.removeGround(g);
    };
    Object.assign(m, { g, shadow });
    this.models.set(a, m);
    return m;
  }
  telegraph(b) {
    const g = new T.Group();
    g.position.set(b.x, 0, b.z);
    g.scale.set(b.rx, 1, b.rz);
    flat(g, disk, 0xa00010, 0.32, 0.018);
    flat(g, rim, 0x560012, 0.94, 0.02);
    scale(flat(g, rim, 0xffb378, 0.97, 0.022), 0.978);
    g.progress = flat(g, disk, 0xff2630, 0.34, 0.024);
    g.ring = flat(g, rim, 0xff6922, 1, 0.026, null, true);
    this.areas.set(b, g);
    this.scene.add(g);
    return g;
  }
  event(type, p) {
    this.kinetics.event(type, p);
    if (type === 'stage') this.stage(p.n);
    if (type === 'ultimate') this.zoom = 0.117;
    if (type === 'hurt') this.jolt = 0.122;
    if (type === 'beat') {
      this.beatAge = 0;
      this.axis = p.face;
      this.pitch = p.name === 'rise' || p.name === 'cut2' ? -0.93 : p.name === 'quake' ? 1 : 0.25;
      this.kick = Math.min(0.29, 0.04 + p.weight * 0.173);
      this.jolt = Math.max(this.jolt, this.kick * 0.82);
      this.zoom = Math.max(this.zoom, p.weight * 0.051);
      this.flare.position.set(p.x, p.y + 0.5, p.z + 1);
      this.flare.color.copy(ink.set(p.crit ? 0xffb446 : 0x50dfff));
      this.flare.intensity = 11 + p.weight * 11;
    }
    if (type === 'impact' && p.owner.elite) this.jolt = Math.max(this.jolt, 0.09);
  }
  draw(game, dt) {
    this.time += dt;
    const t = this.time,
      h = game.hero;
    this.jolt *= Math.exp(-dt * 16);
    this.zoom *= Math.exp(-dt * 4.5);
    this.flare.intensity *= Math.exp(-dt * 19);
    this.focus += (h.x * 0.151 - this.focus) * (1 - Math.exp(-dt * 6));
    const shake = this.shake * this.jolt;
    const kick = this.shake * this.kick * Math.exp(-this.beatAge * 14) * Math.cos(this.beatAge * 44);
    this.beatAge += dt;
    // Pull back near edges, leaving room for off-axis enemies during the punch-in.
    let framing = 1.122;
    for (const a of [h, ...game.foes]) {
      const edge = Math.abs(a.x - this.focus) + a.scale * 0.59;
      framing = Math.min(framing, (9.14 - a.z * 0.267) / edge);
    }
    this.framing += (clamp(framing, 1.035, 1.122) - this.framing) * (1 - Math.exp(-dt * 5.4));
    this.camera(
      this.focus + sinWave(t * 171) * shake + kick * this.axis * 0.77,
      sinWave(t * 211 + 1) * shake * 0.58 - kick * this.pitch,
      this.framing + this.zoom * this.shake,
    );
    // Project chest and head extents. An oversized shoulder can cover the player
    // even if the enemy's feet are slightly farther from the camera.
    const [hx, hy] = this.screen(h.x, h.y + 1.1, h.z);
    const perMeter = Math.min(this.h / 9.5, this.w / 16.75);
    this.overlap = game.foes.some((e) => {
      if (e.dead || e.z < h.z - 0.69 * e.scale) return false;
      const [x, y] = this.screen(e.x, e.y + e.scale * 1.18, e.z);
      return (
        Math.abs(x - hx) < perMeter * (0.41 + e.scale * 0.66) &&
        Math.abs(y - hy) < perMeter * (0.76 + e.scale * 0.8)
      );
    });
    for (const [a, m] of this.models)
      if (a !== h && !game.foes.includes(a)) {
        m.dispose();
        this.models.delete(a);
      }
    for (const a of [h, ...game.foes]) {
      const m = this.models.get(a) || this.actor(a);
      animate(m, a, game.motionTime);
      if (a === h) {
        this.afterimages(h, m, t);
        m.outline.show(this.overlap);
      }
      m.g.position.set(a.x, 0, a.z);
      m.g.scale.setScalar(a.scale);
      m.shadow.material.opacity = 0.92 / (1 + a.y * 0.65);
      m.g.visible = a.dead < 0.31;
    }
    for (const [b, g] of this.areas)
      if (!game.areas.includes(b)) {
        this.removeGround(g);
        this.areas.delete(b);
      }
    for (const b of game.areas) {
      const g = this.areas.get(b) || this.telegraph(b),
        q = clamp(1 - b.left / b.total);
      scale(g.progress, q);
      scale(g.ring, q);
      g.progress.material.opacity = 0.25 + 0.19 * q + 0.08 * Math.sin(t * 28);
    }
    this.kinetics.draw(dt);
    this.gpu.render(this.scene, this.cam);
  }
}
function sinWave(t) {
  return 0.7 * Math.sin(t) + 0.3 * Math.sin(t * 2.35);
}
