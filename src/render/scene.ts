import * as THREE from 'three';
import { predictImpact } from '../sim/ballistics';
import type { GameState } from '../sim/game';
import { FLIGHT } from '../sim/flight';
import type { Hit } from '../sim/ballistics';
import { groundHeight } from '../sim/world';
import { CAMERA, cameraPitch, fovFor } from './camera';
import { GROUND_HALF } from './ground';
import { createBuilding, createCrumbs, createFountain, createPigeon, createTarget, mesh } from './models';

export function createScene(canvas: HTMLCanvasElement, state: GameState) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const phone = window.matchMedia('(pointer: coarse)').matches;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd8ff);
  scene.fog = new THREE.Fog(0x9fd8ff, 120, 320);
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 600);

  scene.add(new THREE.HemisphereLight(0xdff3ff, 0x6b705c, 1.6));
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
    scene.add(m);
  };
  flat(GROUND_HALF * 2, GROUND_HALF * 2, 0xcbc0b0, 0, -0.08, 0);
  flat(72, 72, 0x95d5b2, 0, -0.05, 0);
  for (const v of [-40, 0, 40]) {
    flat(8, size, 0x495057, v, -0.02, 0);
    flat(size, 8, 0x495057, 0, -0.01, v);
  }

  state.world.buildings.forEach((b, i) => scene.add(createBuilding(b, i)));
  state.world.targets.forEach((t) => scene.add(createTarget(t)));
  for (const f of state.world.fountains) {
    const g = createFountain();
    g.position.set(f.x, f.y, f.z);
    scene.add(g);
  }
  const crumbs = state.world.crumbs.map((c) => {
    const g = createCrumbs();
    g.position.set(c.x, c.y, c.z);
    scene.add(g);
    return g;
  });

  const pigeon = createPigeon();
  scene.add(pigeon.group);

  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.9, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xff006e, depthTest: false, transparent: true }),
  );
  reticle.renderOrder = 1;
  scene.add(reticle);

  const dropGeometry = new THREE.IcosahedronGeometry(0.18, 0);
  const splatGeometry = new THREE.IcosahedronGeometry(0.55, 0);
  const drops: THREE.Mesh[] = [];
  const splats = new Map<Hit, THREE.Mesh>();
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

  function render(s: GameState, dt: number) {
    time += dt;
    const p = s.pigeon;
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

    const aim = predictImpact(p, s.wind, s.world);
    const wanted = cameraPitch(camera.position, p.pos, aim);
    pitch = placed ? pitch + (wanted - pitch) * (1 - Math.exp(-8 * dt)) : wanted;
    placed = true;
    camera.rotation.set(-pitch, p.yaw, 0, 'YXZ');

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
        scene.remove(m);
        splats.delete(hit);
      }
    }
    for (const hit of s.splats) {
      if (splats.has(hit)) continue;
      const m = mesh(splatGeometry, 0xf8f9fa, hit.point.x, hit.point.y + 0.04, hit.point.z);
      m.scale.set(1, 0.2, 1);
      splats.set(hit, m);
      scene.add(m);
    }

    crumbs.forEach((g, i) => (g.visible = s.crumbTimers[i] === 0));
    renderer.render(scene, camera);
  }

  resize();
  return { render, resize };
}
