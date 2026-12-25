import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { predictImpact } from '../sim/ballistics';
import type { GameState, Splat } from '../sim/game';
import { nearby } from '../sim/near';
import { liveWorld, moverPose, type Mover } from '../sim/traffic';
import { FLIGHT } from '../sim/flight';
import { amount, RIVER, weatherAt } from '../sim/weather';
import { groundHeight } from '../sim/world';
import { CAMERA, cameraPitch, fovFor } from './camera';
import { GROUND_HALF } from './ground';
import { createSky } from './sky';
import type { Effect } from '../effects';
import { createBlobShadow, createClouds, createFx, createSplat } from './fx';
import { hull, INK, toon } from './toon';
import { createLabel } from './label';
import { bake, createFoliage, createRoofSnow, createBuilding, createCrumbs, createFountain, createPigeon, createTarget, mesh } from './models';

const WHITE = new THREE.Color(0xf8f9fa);
const WATER = 0x1eb6ff;
const VIEW = 280; // au-delà, le brouillard cache tout
const SECTOR = 160;
const MOVER_VIEW = 140; // plus loin, un passant ne fait que quelques pixels
const SHADOW_VIEW = 45;
const AIM_REACH = 130; // le tir le plus long porte à environ 90 m

export function createScene(canvas: HTMLCanvasElement, state: GameState) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const phone = window.matchMedia('(pointer: coarse)').matches;
  // Sur téléphone, des ombres rondes remplacent les vraies : bien plus fluide.
  renderer.shadowMap.enabled = !phone;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd8ff);
  scene.fog = new THREE.Fog(0x9fd8ff, 100, VIEW - 20);
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.5, VIEW);

  const ambient = new THREE.HemisphereLight(0xffffff, 0x9a8fc0, 1.6);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  const area = sun.shadow.camera;
  area.left = area.bottom = -70;
  area.right = area.top = 70;
  area.far = 300;
  scene.add(sun, sun.target);

  // Sol, pelouses et rues. Un matériau par couleur : la pluie et la neige en changent la teinte.
  const size = FLIGHT.halfSize * 2;
  const grounds = new Map<number, { material: THREE.MeshToonMaterial; dry: THREE.Color; snow: number }>();
  const groundMaterial = (color: number) => {
    let g = grounds.get(color);
    if (!g) {
      const own = toon({ color });
      grounds.set(color, (g = { material: own, dry: own.color.clone(), snow: color === WATER ? 0.2 : 0.75 }));
    }
    return g.material;
  };
  const ground = (geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geometry, groundMaterial(color));
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
  };
  const flat = (w: number, d: number, color: number, x: number, y: number, z: number) =>
    ground(new THREE.BoxGeometry(w, 0.1, d), color, x, y, z);
  flat(GROUND_HALF * 2, GROUND_HALF * 2, 0xffdc9a, 0, -0.08, 0);
  flat(72, 72, 0x74dd55, 0, -0.05, 0);
  flat(GROUND_HALF * 2, RIVER.half * 2, WATER, 0, -0.06, RIVER.z); // sous les rues, qui font ponts
  const edge = Math.floor((FLIGHT.halfSize - 1) / 40) * 40;
  for (let v = -edge; v <= edge; v += 40) {
    flat(8, size, 0x4b4a6b, v, -0.02, 0);
    // Pas de rue le long de la berge.
    if (Math.abs(v - RIVER.z) > RIVER.half + 4) flat(size, 8, 0x4b4a6b, 0, -0.01, v);
  }

  // Le décor immobile est découpé en secteurs : seuls ceux qu'on voit sont dessinés.
  const sector = (p: { x: number; z: number }) => `${Math.floor(p.x / SECTOR)},${Math.floor(p.z / SECTOR)}`;
  const bySector = <T,>(items: T[], where: (item: T) => { x: number; z: number }) => {
    const out = new Map<string, T[]>();
    for (const item of items) {
      const key = sector(where(item));
      if (!out.has(key)) out.set(key, []);
      out.get(key)!.push(item);
    }
    return [...out.values()];
  };
  const bakeInto = (target: THREE.Object3D, parts: THREE.Object3D[]) => {
    const g = new THREE.Group();
    g.add(...parts);
    target.add(bake(g));
  };

  const lawns = state.world.lawns ?? [];
  for (const group of bySector(lawns, (l) => l)) {
    const parts = group.map((l) => new THREE.BoxGeometry(32, 0.1, 32).translate(l.x, -0.05, l.z));
    ground(mergeGeometries(parts), 0x74dd55, 0, 0, 0);
    parts.forEach((p) => p.dispose());
  }

  const statics = [
    ...state.world.buildings.map((b, i) => ({ at: b, make: () => createBuilding(b, i) })),
    ...state.world.targets.map((t) => ({ at: t.pos, make: () => createTarget(t) })),
    ...state.world.fountains.map((f) => ({
      at: f,
      make: () => {
        const g = createFountain();
        g.position.set(f.x, f.y, f.z);
        return g;
      },
    })),
  ];
  for (const group of bySector(statics, (i) => i.at)) bakeInto(scene, group.map((i) => i.make()));

  const trees = state.world.targets.filter((t) => t.kind === 'arbre');
  const foliage = (['ete', 'automne', 'hiver'] as const).map((season) => {
    const g = new THREE.Group();
    for (const group of bySector(trees, (t) => t.pos)) bakeInto(g, group.map((t) => createFoliage(t, season)));
    scene.add(g);
    return g;
  });
  const roofSnow = new THREE.Group();
  for (const group of bySector(state.world.buildings, (b) => b)) roofSnow.add(bake(createRoofSnow(group)));
  scene.add(roofSnow);
  scene.add(createClouds(FLIGHT.halfSize));
  const fx = createFx(scene);
  const sky = createSky(scene, sun, ambient, phone ? 350 : 700);

  // Les mobiles ne sont créés qu'à l'approche, et partagent leur forme entre semblables.
  const templates = new Map<string, THREE.Mesh>();
  const models = new Map<number, THREE.Mesh>();
  const movers = new Map((state.world.movers ?? []).map((m) => [m.id, m]));
  function modelOf(m: Mover) {
    let model = models.get(m.id);
    if (!model) {
      const key = `${m.kind}:${m.id % 60}`; // 60 : multiple du nombre de couleurs de chaque sorte
      let template = templates.get(key);
      if (!template) {
        template = bake(createTarget({ id: m.id, kind: m.kind, pos: { x: 0, y: 0, z: 0 }, radius: 0, height: 0 }), 0.05);
        if (phone) {
          const shade = createBlobShadow();
          shade.scale.setScalar(m.kind === 'voiture' ? 2 : 0.6);
          shade.position.y = 0.07; // au-dessus des rues
          template.add(shade);
        }
        templates.set(key, template);
      }
      models.set(m.id, (model = template.clone()));
      scene.add(model);
    }
    return model;
  }
  const crumbTemplate = bake(createCrumbs(), 0.04);
  const crumbs = state.world.crumbs.map((c) => {
    const g = crumbTemplate.clone();
    g.position.set(c.x, c.y, c.z);
    scene.add(g);
    return g;
  });

  const pigeon = createPigeon();
  scene.add(pigeon.group);
  const shadow = createBlobShadow();
  shadow.visible = phone;
  scene.add(shadow);

  // Les autres pigeons du salon, avec leur pseudo.
  const rivals = new Map<number, { group: THREE.Group; wings: THREE.Group[]; name: string }>();
  function syncRivals(s: GameState, names: Map<number, string>, dt: number) {
    const present = new Set((s.others ?? []).map((o) => o.id));
    for (const [id, r] of rivals) {
      if (present.has(id) && r.name === (names.get(id) ?? '')) continue;
      scene.remove(r.group);
      r.group.traverse((o) => {
        if (o instanceof THREE.Sprite) {
          o.material.map?.dispose();
          o.material.dispose();
        } else if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      rivals.delete(id);
    }
    for (const o of s.others ?? []) {
      let r = rivals.get(o.id);
      if (!r) {
        const name = names.get(o.id) ?? '';
        const { group, wings } = createPigeon();
        if (name) group.add(createLabel(name));
        group.position.set(o.pos.x, o.pos.y, o.pos.z);
        scene.add(group);
        rivals.set(o.id, (r = { group, wings, name }));
      }
      // Les positions arrivent 20 fois par seconde : on glisse de l'une à l'autre.
      const k = 1 - Math.exp(-15 * dt);
      r.group.position.lerp(target.set(o.pos.x, o.pos.y, o.pos.z), k);
      // Par le plus court chemin : le cap reçu reste dans un seul tour.
      const turn = o.yaw - r.group.rotation.y;
      r.group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      const flap = Math.sin(time * 12 + o.id) * 0.7;
      r.wings[0].rotation.z = -flap;
      r.wings[1].rotation.z = flap;
    }
  }
  const target = new THREE.Vector3();

  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.9, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xff006e, depthTest: false, transparent: true }),
  );
  reticle.renderOrder = 1;
  scene.add(reticle);

  const dropGeometry = new THREE.IcosahedronGeometry(0.22, 0);
  const dropEdge = hull(dropGeometry, 0.06);
  const newSplat = createSplat();
  const drops: THREE.Mesh[] = [];
  const splats = new Map<Splat, THREE.Mesh>();
  let time = 0;
  let placed = false;
  let pitch = 0;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, phone ? 1.5 : 2));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = fovFor(camera.aspect);
    camera.updateProjectionMatrix();
  }

  function render(s: GameState, dt: number, names: Map<number, string> = new Map()) {
    time += dt;
    syncRivals(s, names, dt);
    const p = s.pigeon;
    for (const mover of movers.values()) {
      const { pos, yaw, stunned } = moverPose(mover, s.reactions[mover.id], s.time);
      const away = Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z);
      if (away > MOVER_VIEW) {
        const hidden = models.get(mover.id);
        if (hidden) hidden.visible = false;
        continue;
      }
      const model = modelOf(mover);
      // Touché : il sursaute. En marche : les piétons et les chiens sautillent.
      const hop = stunned ? Math.abs(Math.sin(time * 12)) * 0.7
        : mover.kind === 'voiture' ? 0 : Math.abs(Math.sin(time * 7 + mover.id)) * 0.08;
      model.visible = true;
      model.castShadow = away < SHADOW_VIEW;
      model.position.set(pos.x, hop, pos.z);
      // En marchant, on se dandine.
      const waddle = mover.kind === 'voiture' ? 0 : Math.sin(time * 7 + mover.id) * 0.1;
      model.rotation.set(0, yaw, stunned ? Math.sin(time * 30) * 0.2 : waddle);
    }
    pigeon.group.position.set(p.pos.x, p.pos.y, p.pos.z);
    pigeon.group.rotation.y = p.yaw;
    shadow.position.set(p.pos.x, groundHeight(s.world, p.pos.x, p.pos.z) + 0.07, p.pos.z);
    fx.update(dt);
    const flap = Math.sin(time * (6 + p.speed * 0.6)) * 0.7;
    pigeon.wings[0].rotation.z = -flap;
    pigeon.wings[1].rotation.z = flap;

    // Caméra derrière le pigeon, rapprochée si un immeuble la gêne.
    let back: number = CAMERA.back;
    const behind = () => ({ x: p.pos.x + Math.sin(p.yaw) * back, z: p.pos.z + Math.cos(p.yaw) * back });
    const height = p.pos.y + CAMERA.up;
    while (back > 1 && groundHeight(s.world, behind().x, behind().z) > height - 0.5) back -= 0.5;
    const goal = new THREE.Vector3(behind().x, height, behind().z);
    if (!placed || back < CAMERA.back) camera.position.copy(goal);
    else camera.position.lerp(goal, 1 - Math.exp(-8 * dt));

    const around = nearby(s.world, p.pos.x, p.pos.z, AIM_REACH);
    const aim = predictImpact(p, (t) => weatherAt(s.time + s.skip + t).wind, around, (t) => liveWorld(around, s.reactions, s.time + t));
    const wanted = cameraPitch(camera.position, p.pos, aim);
    pitch = placed ? pitch + (wanted - pitch) * (1 - Math.exp(-8 * dt)) : wanted;
    placed = true;
    camera.rotation.set(-pitch, p.yaw, 0, 'YXZ');

    const weather = weatherAt(s.time + s.skip);
    const snow = amount(weather, 'neige'), rain = amount(weather, 'pluie'), autumn = amount(weather, 'feuilles');
    for (const { material, dry, snow: whitening } of grounds.values()) {
      material.color.copy(dry).lerp(WHITE, snow * whitening).multiplyScalar(1 - rain * 0.4);
    }
    const season = snow > 0.5 ? 2 : autumn > 0.5 ? 1 : 0;
    foliage.forEach((f, i) => (f.visible = i === season));
    roofSnow.visible = snow > 0.3;
    sky.update(weather, camera.position, dt);

    sun.position.set(p.pos.x + 60, 120, p.pos.z + 40);
    sun.target.position.set(p.pos.x, 0, p.pos.z);

    reticle.position.set(aim.x, aim.y + 0.1, aim.z);

    while (drops.length < s.drops.length) {
      const m = mesh(dropGeometry, 0xffffff);
      m.add(new THREE.Mesh(dropEdge, INK));
      drops.push(m);
      scene.add(m);
    }
    drops.forEach((m, i) => {
      const d = s.drops[i];
      m.visible = !!d;
      if (d) m.position.set(d.pos.x, d.pos.y, d.pos.z);
    });

    const alive = new Set(s.splats);
    for (const [hit, m] of splats) {
      if (!alive.has(hit)) {
        m.removeFromParent();
        splats.delete(hit);
      }
    }
    for (const hit of s.splats) {
      if (splats.has(hit)) continue;
      const mover = hit.local && hit.targetId !== null ? movers.get(hit.targetId) : undefined;
      const carrier = mover && modelOf(mover);
      const at = carrier ? hit.local! : hit.point;
      const m = newSplat();
      m.position.set(at.x, at.y + 0.08, at.z);
      m.rotation.y = hit.point.x * 7;
      m.scale.set(carrier ? 0.7 : 1.15, 0.22, carrier ? 0.7 : 1.15);
      splats.set(hit, m);
      (carrier ?? scene).add(m);
    }

    crumbs.forEach((g, i) => (g.visible = s.crumbTimers[i] === 0));
    renderer.render(scene, camera);
  }

  resize();
  const effect = (e: Effect, at: { x: number; z: number }) => fx.spawn(e, at);
  return { render, resize, effect };
}
