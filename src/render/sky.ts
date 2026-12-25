import * as THREE from 'three';
import { amount, type Weather, type WeatherKind } from '../sim/weather';

const SKY: Record<WeatherKind, number> = {
  soleil: 0x9fd8ff, vent: 0xb8d4e8, pluie: 0x6c7a89, feuilles: 0xf2c9a0, neige: 0xc9d3dd,
};
const LIGHT: Record<WeatherKind, number> = { soleil: 1, vent: 0.9, pluie: 0.55, feuilles: 0.85, neige: 0.8 };

const BOX = 50; // côté du volume de particules autour de la caméra
const wrap = (v: number) => ((((v + BOX / 2) % BOX) + BOX) % BOX) - BOX / 2;

interface Falling { kind: WeatherKind; fall: number; drift: number; streak: number; object: THREE.Object3D; offsets: Float32Array; positions: Float32Array }

/** Ciel, lumière, et ce qui tombe : pluie, flocons, feuilles. */
export function createSky(scene: THREE.Scene, sun: THREE.DirectionalLight, ambient: THREE.HemisphereLight, count: number) {
  const make = (kind: WeatherKind, color: number, size: number, fall: number, drift: number, streak: number): Falling => {
    const offsets = new Float32Array(count * 3).map(() => (Math.random() - 0.5) * BOX);
    const positions = new Float32Array(count * (streak ? 6 : 3));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const object = streak
      ? new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, transparent: true }))
      : new THREE.Points(geometry, new THREE.PointsMaterial({ color, size, transparent: true }));
    object.frustumCulled = false;
    scene.add(object);
    return { kind, fall, drift, streak, object, offsets, positions };
  };
  const falling = [
    make('pluie', 0xcfe8ff, 0, 28, 1.5, 0.9),
    make('neige', 0xffffff, 0.22, 3, 2, 0),
    make('feuilles', 0xe85d04, 0.45, 2.2, 3, 0),
  ];
  const background = new THREE.Color();
  let time = 0;
  const next = new THREE.Color();
  const last = new THREE.Vector3();

  return {
    update(w: Weather, camera: THREE.Vector3, dt: number) {
      time += dt;
      background.set(SKY[w.previous]).lerp(next.set(SKY[w.kind]), w.blend);
      (scene.background as THREE.Color).copy(background);
      scene.fog!.color.copy(background);
      const light = LIGHT[w.previous] + (LIGHT[w.kind] - LIGHT[w.previous]) * w.blend;
      sun.intensity = 2 * light;
      ambient.intensity = 1.6 * (0.4 + 0.6 * light);

      // Ce qui tombe reste dans le monde : on retire le déplacement de la caméra.
      const mx = camera.x - last.x, my = camera.y - last.y, mz = camera.z - last.z;
      last.copy(camera);

      for (const f of falling) {
        const level = amount(w, f.kind);
        f.object.visible = level > 0.01;
        if (!f.object.visible) continue;
        ((f.object as THREE.Points).material as THREE.Material).opacity = level;
        for (let i = 0; i < count; i++) {
          const o = i * 3;
          f.offsets[o] = wrap(f.offsets[o] + w.wind.x * f.drift * dt - mx);
          f.offsets[o + 1] = wrap(f.offsets[o + 1] - f.fall * dt - my);
          f.offsets[o + 2] = wrap(f.offsets[o + 2] + w.wind.z * f.drift * dt - mz);
          // Flocons et feuilles tournoient.
          const sway = f.streak ? 0 : Math.sin(time * 2 + i) * 0.5;
          const x = camera.x + f.offsets[o] + sway, y = camera.y + f.offsets[o + 1], z = camera.z + f.offsets[o + 2];
          if (f.streak) f.positions.set([x, y, z, x, y + f.streak, z], i * 6);
          else f.positions.set([x, y, z], o);
        }
        (f.object as THREE.Points).geometry.attributes.position.needsUpdate = true;
      }
    },
  };
}
