import * as T from 'three/webgpu';
import { createActor, animate } from './actors.js';
import { clamp } from './combat.js';
import { Kinetics } from './kinetics.js';
import { Spellcraft } from './spells.js';
import { Arena } from './arena.js';
import { shadowFloor } from './shadows.js';
import { silhouette } from './regalia.js';
import { groundMaps, locator, warning } from './ground.js';
import { scenery, projectStage, valley } from './depth.js';

const quad = new T.PlaneGeometry(2, 2);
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
    side: T.FrontSide,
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
    // Both the shadow and main passes use the same transforms for this frame.
    this.scene.matrixWorldAutoUpdate = false;
    this.kinetics = new Kinetics(this.scene);
    this.spells = new Spellcraft(this.scene);
    this.canvas = canvas;
    this.models = new Map();
    this.areas = new Map();
    this.arenas = [];
    this.spareModels = new Map();
    this.spareAreas = [];
    this.cam = new T.PerspectiveCamera(19.8, 16 / 9, 0.1, 160);
    this.tmp = new T.Vector3();
    this.soft = softMap();
    this.haze = new T.HemisphereLight(0xfff8ee, 0x7983b9, 1.76);
    this.light = new T.DirectionalLight(0xffe3b4, 2.22);
    this.light.position.set(4, 6, 5);
    this.back = new T.DirectionalLight(0xc7eaff, 3.2);
    this.back.position.set(-9, 14, -8);
    this.back.castShadow = true;
    const shadow = this.back.shadow;
    shadow.autoUpdate = false;
    Object.assign(shadow.camera, { left: -11, right: 11, bottom: -10, top: 10, near: 0.1, far: 39 });
    shadow.camera.updateProjectionMatrix();
    shadow.mapSize.set(1536, 1536);
    shadow.bias = -0.00031;
    shadow.normalBias = 0.018;
    shadow.radius = 2.6;
    this.receiver = shadowFloor(this.models, this.back);
    this.scene.add(this.receiver);
    this.flare = new T.PointLight(0x57caff, 0, 6);
    this.scene.add(this.haze, this.light, this.back, this.flare);
    this.scene.background = new T.Color(0x14151a);
    const layers = scenery(this.scene);
    this.surfaces = layers.floor;
    this.horizon = layers.horizon;
    this.flock = valley(this.scene);
    this.mapsFX = groundMaps();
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
      Promise.all(
        backgrounds.map((source) => {
          if (typeof source === 'string') return loader.loadAsync(source);
          // The hosted loader already downloaded and decoded this image.
          const texture = new T.Texture(source);
          texture.needsUpdate = true;
          return texture;
        }),
      ),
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
    this.arena?.root.removeFromParent();
    let arena = this.arenas[n];
    if (arena) {
      arena.reset();
      this.scene.add(arena.root);
    } else this.arenas[n] = arena = new Arena(this.scene, n, this.soft);
    this.arena = arena;
    this.depthFocus = 0;
    // All three maps have identical shader layouts, only the bound texture changes.
    this.horizon.material.map = this.surfaces.material.map = this.maps[n];
    this.light.color.set([0xffe6cc, 0xd4edff, 0xffdfd6][n]);
    this.back.color.set([0xffe9ae, 0x70f7ff, 0xff8955][n]);
    this.clear();
    this.focus = this.jolt = this.zoom = this.flare.intensity = 0;
    this.framing = 1.087;
    this.beatAge = 10;
    this.landing = 0;
    this.kick = 0;
    this.axis = 1;
    this.pitch = 0;
    this.surfaces.material.color.setScalar([0.81, 0.83, 0.79][n]);
    this.horizon.material.color.copy(this.surfaces.material.color).multiplyScalar(0.92);
  }
  clear() {
    this.lastPose = -1;
    this.kinetics.clear();
    this.spells.clear();
    for (const m of this.models.values()) this.releaseActor(m);
    for (const g of this.areas.values()) this.releaseArea(g);
    for (const echo of this.echoes) echo.root.visible = false;
    this.nextEcho = 0;
    this.echoIndex = 0;
    this.models.clear();
    this.areas.clear();
  }
  removeGround(g) {
    g.traverse((o) => o.material?.dispose());
    g.removeFromParent();
  }
  // Detach unused rigs completely so scene traversal and shadow passes skip them.
  // Each wave has at most two of any enemy kind and only one protagonist or boss.
  releaseActor(m) {
    let pool = this.spareModels.get(m.kind);
    if (!pool) this.spareModels.set(m.kind, (pool = []));
    const limit = m.kind === 'hero' || m.kind === 'boss' ? 1 : 2;
    if (pool.length >= limit) return m.dispose();
    m.root.removeFromParent();
    m.g.removeFromParent();
    m.resetPose();
    pool.push(m);
  }
  releaseArea(g) {
    if (this.spareAreas.length >= 8) return this.removeGround(g);
    g.removeFromParent();
    this.spareAreas.push(g);
  }
  afterimages(h, model, t) {
    const n = h.act?.name;
    const sprint = !n && (h.burst > 0.04 || (h.leap && h.vy > 6)) && Math.hypot(h.travelX, h.travelZ) > 6;
    if ((sprint || n === 'dash' || n === 'return' || n === 'pierce') && t >= this.nextEcho) {
      const id = this.echoIndex++ % 4;
      let echo = this.echoes[id];
      if (!echo) {
        echo = this.echoes[id] = createActor('hero', true);
        this.scene.add(echo.root);
      }
      echo.mat.color.set(n !== 'pierce' ? 0x25bcff : 0xffa528);
      echo.root.visible = true;
      echo.born = t;
      echo.alpha = sprint ? 0.086 : 0.19;
      this.nextEcho = t + (sprint ? 0.071 : 0.044);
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
      echo.mat.opacity = echo.alpha * clamp(life) ** 1.5;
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
    projectStage(this.cam, this.dist, this.surfaces, this.horizon);
    this.camera();
  }
  screen(x, y, z) {
    const v = this.tmp.set(x, y, z).project(this.cam);
    return [(v.x * 0.5 + 0.5) * this.w, (0.5 - v.y * 0.5) * this.h];
  }
  actor(a) {
    const cached = this.spareModels.get(a.kind)?.pop();
    if (cached) {
      this.scene.add(cached.g, cached.root);
      this.models.set(a, cached);
      return cached;
    }
    const m = createActor(a.kind),
      g = new T.Group();
    const shadow = flat(g, quad, 0x090312, 0.94, 0.004, this.soft);
    scale(shadow, 0.91, 0.56);
    m.mesh.castShadow = true;
    if (a.kind === 'hero' || a.elite) m.locate = locator(g, this.mapsFX, a.elite);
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
    const g = this.spareAreas.pop()?.place(b) ?? warning(this.mapsFX, b);
    this.areas.set(b, g);
    this.scene.add(g);
    return g;
  }
  event(type, p) {
    this.kinetics.event(type, p);
    this.arena?.event(type, p);
    this.spells?.event(type, p);
    if (type === 'rage') {
      this.jolt = 0.166;
      this.zoom = 0.12;
    }
    if (type === 'impact' && p.pattern === 'crash') {
      this.jolt = 0.163;
      this.pitch = 0.95;
      this.kick = 0.23;
      this.beatAge = 0;
    }
    if (type === 'land' && p.impact > 0.67) {
      this.jolt = Math.max(this.jolt, 0.034 * p.impact);
      this.landing = p.impact;
    }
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
    this.landing *= Math.exp(-dt * 22);
    this.zoom *= Math.exp(-dt * 4.5);
    this.flare.intensity *= Math.exp(-dt * 19);
    const targetX = clamp(h.x * 0.285 + h.face * 0.18 + h.travelX * 0.041, -1.55, 1.55);
    this.depthFocus += (-h.z * 0.092 + h.y * 0.203 - this.depthFocus) * (1 - Math.exp(-dt * 4.2));
    this.focus += (targetX - this.focus) * (1 - Math.exp(-dt * 6));
    const shake = this.shake * this.jolt;
    const kick = this.shake * this.kick * Math.exp(-this.beatAge * 14) * Math.cos(this.beatAge * 44);
    this.beatAge += dt;
    // Pull back near edges, leaving room for off-axis enemies during the punch-in.
    let framing = 1.152 - 0.034 * clamp((Math.hypot(h.travelX, h.travelZ) - 5) / 4);
    const fighters = [h, ...game.foes];
    for (const a of fighters) {
      const edge = Math.abs(a.x - this.focus) + a.scale * 0.59;
      framing = Math.min(framing, (9.14 - a.z * 0.267) / edge);
    }
    this.framing += (clamp(framing, 1.042, 1.152) - this.framing) * (1 - Math.exp(-dt * 5.4));
    this.camera(
      this.focus + sinWave(t * 171) * shake + kick * this.axis * 0.77,
      this.depthFocus +
        sinWave(t * 211 + 1) * shake * 0.58 -
        kick * this.pitch -
        this.shake * 0.093 * this.landing,
      this.framing + this.zoom * this.shake,
    );
    // Project chest and head extents. An oversized shoulder can cover the player
    // even if the enemy's feet are slightly farther from the camera.
    const [hx, hy] = this.screen(h.x, h.y + 1.1, h.z);
    const perMeter = Math.min(this.h / 9.5, this.w / 16.75);
    this.overlap = game.foes.some((e) => {
      if (e.dead || e.z < h.z - 0.69 * e.scale) return false;
      const [x, y] = this.screen(e.x, e.y + e.arc + e.scale * (e.kind === 'rogue' ? 0.81 : 1.18), e.z);
      return (
        Math.abs(x - hx) < perMeter * (0.41 + e.scale * 0.66) &&
        Math.abs(y - hy) < perMeter * (0.76 + e.scale * 0.8)
      );
    });
    for (const [a, m] of this.models)
      if (a !== h && !game.foes.includes(a)) {
        this.releaseActor(m);
        this.models.delete(a);
      }
    const poseChanged = this.lastPose !== game.motionTime;
    for (const a of fighters) {
      const m = this.models.get(a) || this.actor(a);
      const front = a === h && this.overlap;
      if (poseChanged || m.front !== front || m.lastT == null) {
        m.front = front;
        animate(m, a, game.motionTime);
        m.locate?.(a, game.motionTime);
      }
      if (a === h) {
        this.afterimages(h, m, game.motionTime);
        m.outline.show(this.overlap);
      }
      m.g.position.set(a.x, 0, a.z);
      m.g.scale.setScalar(a.scale);
      m.shadow.material.opacity = 0.92 / (1 + (a.y + a.arc + (a.kind === 'mage' ? 0.28 : 0)) * 0.65);
      m.g.visible = a.dead < 0.31;
    }
    for (const [b, g] of this.areas)
      if (!game.areas.includes(b)) {
        this.releaseArea(g);
        this.areas.delete(b);
      }
    for (const b of game.areas) {
      const g = this.areas.get(b) || this.telegraph(b),
        q = clamp(1 - b.left / b.total);
      g.update(q);
    }
    this.arena.draw(game, dt);
    if (this.n === 2) {
      this.surfaces.material.color.setRGB(
        0.79 + 0.17 * this.arena.rage,
        0.79 - 0.41 * this.arena.rage,
        0.79 - 0.28 * this.arena.rage,
      );
      this.horizon.material.color.copy(this.surfaces.material.color).multiplyScalar(0.92);
      this.back.intensity = 3.2 + this.arena.rage * 2.17 + 0.35 * Math.sin(t * 8);
    } else this.back.intensity = 3.2;
    this.spells.draw(game, dt);
    this.kinetics.draw(dt);
    this.flock(this.n, t, this.dist);
    for (const object of this.scene.children) {
      if (object.visible) object.updateMatrixWorld();
    }
    // During hit stop only the camera, lighting and VFX advance. Keep the
    // last cast shadow, but keep projecting it through the moving camera.
    if (poseChanged) {
      this.receiver.updateFootprint();
      this.back.shadow.needsUpdate = true;
      this.lastPose = game.motionTime;
    }
    this.gpu.render(this.scene, this.cam);
  }
}
function sinWave(t) {
  return 0.7 * Math.sin(t) + 0.3 * Math.sin(t * 2.35);
}
