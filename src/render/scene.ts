import * as THREE from 'three';
import { predictImpact } from '../sim/ballistics';
import type { GameState, Splat } from '../sim/game';
import { liveWorld, moverPose } from '../sim/traffic';
import { FLIGHT } from '../sim/flight';
import { amount, RIVER, weatherAt } from '../sim/weather';
import { groundHeight } from '../sim/world';
import { CAMERA, cameraPitch, fovFor } from './camera';
import { GROUND_HALF } from './ground';
import { createSky } from './sky';
import { createLabel } from './label';
import { bake, createFoliage, createRoofSnow, createBuilding, createCrumbs, createFountain, createPigeon, createTarget, mesh } from './models';

const WHITE = new THREE.Color(0xf8f9fa);
const WATER = 0x48a9d6;

export function createScene(canvas: HTMLCanvasElement, state: GameState) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const phone = window.matchMedia('(pointer: coarse)').matches;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd8ff);
  scene.fog = new THREE.Fog(0x9fd8ff, 120, 320);
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 600);

  const ambient = new THREE.HemisphereLight(0xdff3ff, 0x6b705c, 1.6);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  const area = sun.shadow.camera;
  area.left = area.bottom = -70;
  area.right = area.top = 70;
  area.far = 300;
  scene.add(sun, sun.target);

  // Sol, parc et rues.
  const size = FLIGHT.halfSize * 2;
  const flat = (w: number, d: number, color: number, x: number, y: number, z: number) => {
    const m = mesh(new THREE.BoxGeometry(w, 0.1, d), color, x, y, z);
    m.castShadow = false;
    // Matériau propre au sol : la pluie et la neige en changent la couleur.
    const own = (m.material as THREE.MeshLambertMaterial).clone();
    m.material = own;
    scene.add(m);
    grounds.push({ material: own, dry: own.color.clone(), snow: color === WATER ? 0.2 : 0.75 });
  };
  const grounds: { material: THREE.MeshLambertMaterial; dry: THREE.Color; snow: number }[] = [];
  flat(GROUND_HALF * 2, GROUND_HALF * 2, 0xcbc0b0, 0, -0.08, 0);
  flat(72, 72, 0x95d5b2, 0, -0.05, 0);
  flat(GROUND_HALF * 2, RIVER.half * 2, WATER, 0, -0.06, RIVER.z); // sous les avenues
  for (const v of [-40, 0, 40]) {
    flat(8, size, 0x495057, v, -0.02, 0);
    flat(size, 8, 0x495057, 0, -0.01, v);
  }

  // Tout le décor immobile en un seul maillage.
  const city = new THREE.Group();
  state.world.buildings.forEach((b, i) => city.add(createBuilding(b, i)));
  state.world.targets.forEach((t) => city.add(createTarget(t)));
  for (const f of state.world.fountains) {
    const g = createFountain();
    g.position.set(f.x, f.y, f.z);
    city.add(g);
  }
  scene.add(bake(city));

  const trees = state.world.targets.filter((t) => t.kind === 'arbre');
  const foliage = (['ete', 'automne', 'hiver'] as const).map((season) => {
    const g = new THREE.Group();
    trees.forEach((t) => g.add(createFoliage(t, season)));
    const baked = bake(g);
    scene.add(baked);
    return baked;
  });
  const roofSnow = bake(createRoofSnow(state.world.buildings));
  scene.add(roofSnow);
  const sky = createSky(scene, sun, ambient, phone ? 350 : 700);

  const movers = (state.world.movers ?? []).map((m) => {
    const model = bake(createTarget({ id: m.id, kind: m.kind, pos: { x: 0, y: 0, z: 0 }, radius: 0, height: 0 }));
    scene.add(model);
    return { mover: m, model };
  });
  const byId = new Map(movers.map((m) => [m.mover.id, m.model]));
  const crumbs = state.world.crumbs.map((c) => {
    const g = createCrumbs();
    g.position.set(c.x, c.y, c.z);
    scene.add(g);
    return g;
  });

  const pigeon = createPigeon();
  scene.add(pigeon.group);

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
        }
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

  const dropGeometry = new THREE.IcosahedronGeometry(0.18, 0);
  const splatGeometry = new THREE.IcosahedronGeometry(0.55, 0);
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
    for (const { mover, model } of movers) {
      const { pos, yaw, stunned } = moverPose(mover, s.reactions[mover.id], s.time);
      // Touché : il sursaute. En marche : les piétons et les chiens sautillent.
      const hop = stunned ? Math.abs(Math.sin(time * 12)) * 0.35
        : mover.kind === 'voiture' ? 0 : Math.abs(Math.sin(time * 7 + mover.id)) * 0.08;
      model.position.set(pos.x, hop, pos.z);
      model.rotation.set(0, yaw, stunned ? Math.sin(time * 30) * 0.12 : 0);
    }
    pigeon.group.position.set(p.pos.x, p.pos.y, p.pos.z);
    pigeon.group.rotation.y = p.yaw;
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

    const aim = predictImpact(p, (t) => weatherAt(s.time + s.skip + t).wind, s.world, (t) => liveWorld(s.world, s.reactions, s.time + t));
    const wanted = cameraPitch(camera.position, p.pos, aim);
    pitch = placed ? pitch + (wanted - pitch) * (1 - Math.exp(-8 * dt)) : wanted;
    placed = true;
    camera.rotation.set(-pitch, p.yaw, 0, 'YXZ');

    const weather = weatherAt(s.time + s.skip);
    const snow = amount(weather, 'neige'), rain = amount(weather, 'pluie'), autumn = amount(weather, 'feuilles');
    for (const { material, dry, snow: whitening } of grounds) {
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
      const carrier = hit.local && hit.targetId !== null ? byId.get(hit.targetId) : undefined;
      const at = carrier ? hit.local! : hit.point;
      const m = mesh(splatGeometry, 0xf3eac2, at.x, at.y + 0.04, at.z);
      m.scale.set(carrier ? 0.6 : 1, 0.2, carrier ? 0.6 : 1);
      m.castShadow = false;
      splats.set(hit, m);
      (carrier ?? scene).add(m);
    }

    crumbs.forEach((g, i) => (g.visible = s.crumbTimers[i] === 0));
    renderer.render(scene, camera);
  }

  resize();
  return { render, resize };
}
