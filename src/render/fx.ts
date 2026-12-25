import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Effect } from '../effects';
import type { Scored } from '../sim/score';
import { hull, INK, toon } from './toon';

const WORDS: Record<Scored | 'sol', [string, string]> = {
  personne: ['HÉ !', '#ff5d8f'], voiture: ['TUUUT !', '#ffd60a'], chien: ['WOUF !', '#ff9f1c'],
  arbre: ['PLOC !', '#80ed99'], immeuble: ['SPLOTCH !', '#ffffff'], monument: ['OH NON !', '#c77dff'],
  sol: ['PLAF', '#ffffff'],
};
const LIFE = 0.9;

function word(text: string, color: string): THREE.SpriteMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const c = canvas.getContext('2d')!;
  c.font = '900 96px "Trebuchet MS", system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = 22;
  c.strokeStyle = '#14121f';
  c.strokeText(text, 256, 80, 480);
  c.fillStyle = color;
  c.fillText(text, 256, 80, 480);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map, depthTest: false, fog: false });
}

/** Grosse tache étoilée : un centre et des gouttes tout autour. */
export function createSplat(): () => THREE.Mesh {
  const parts = [new THREE.IcosahedronGeometry(0.55, 0)];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05, r = 0.62 + (i % 3) * 0.14;
    parts.push(new THREE.IcosahedronGeometry(0.16 + (i % 2) * 0.08, 0).translate(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  // Une seule forme : des centaines de taches restent légères à dessiner.
  const shape = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  const white = toon({ color: 0xfffbe6 });
  return () => new THREE.Mesh(shape, white);
}

/** Onomatopées et éclaboussures au point d'impact. */
export function createFx(scene: THREE.Scene) {
  const materials = new Map<string, THREE.SpriteMaterial>();
  const blob = new THREE.IcosahedronGeometry(0.16, 0);
  const edge = hull(blob, 0.05);
  const cream = toon({ color: 0xfffbe6 });
  const live: { object: THREE.Object3D; age: number; velocity?: THREE.Vector3 }[] = [];

  return {
    spawn(e: Effect, listener: { x: number; z: number }) {
      if (e.t !== 'splat' || Math.hypot(e.pos.x - listener.x, e.pos.z - listener.z) > 90) return;
      const key = e.kind ?? 'sol';
      let material = materials.get(key);
      if (!material) materials.set(key, (material = word(...WORDS[key])));
      const sprite = new THREE.Sprite(material);
      sprite.position.set(e.pos.x, e.pos.y + 2.2, e.pos.z);
      sprite.renderOrder = 2;
      scene.add(sprite);
      live.push({ object: sprite, age: 0 });
      for (let i = 0; i < 9; i++) {
        const drop = new THREE.Mesh(blob, cream);
        drop.add(new THREE.Mesh(edge, INK));
        drop.position.set(e.pos.x, e.pos.y + 0.2, e.pos.z);
        scene.add(drop);
        const a = i * 0.7;
        live.push({ object: drop, age: 0, velocity: new THREE.Vector3(Math.cos(a) * 4, 3 + (i % 3) * 1.5, Math.sin(a) * 4) });
      }
    },
    update(dt: number) {
      for (let i = live.length - 1; i >= 0; i--) {
        const f = live[i];
        f.age += dt;
        if (f.age > LIFE) {
          scene.remove(f.object);
          live.splice(i, 1);
        } else if (f.velocity) {
          f.velocity.y -= 14 * dt;
          f.object.position.addScaledVector(f.velocity, dt);
        } else {
          // Le mot jaillit, dépasse sa taille puis monte.
          const k = Math.min(1, f.age / 0.18);
          const size = 4.6 * (k + Math.sin(k * Math.PI) * 0.35);
          f.object.scale.set(size, size * 0.3125, 1);
          f.object.position.y += dt * 1.4;
        }
      }
    },
  };
}

/** Nuages joufflus au-dessus de la ville. */
export function createClouds(half: number): THREE.Group {
  const clouds = new THREE.Group();
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const puff = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 40; i++) {
    const cloud = new THREE.Group();
    for (const [x, y, r] of [[0, 0, 7], [7, -1, 5], [-7, -1.5, 4.5], [2, 3, 4.5]]) {
      const m = new THREE.Mesh(puff, white);
      m.position.set(x, y, 0);
      m.scale.set(r, r * 0.7, r * 0.8);
      cloud.add(m);
    }
    // Répartition régulière mais décalée, la même à chaque partie.
    cloud.position.set(((i * 397) % (half * 2)) - half, 105 + (i % 4) * 9, ((i * 683 + 111) % (half * 2)) - half);
    clouds.add(cloud);
  }
  return clouds;
}

/** Ombre ronde, quand le téléphone ne calcule pas les vraies. */
export function createBlobShadow(): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.CircleGeometry(0.8, 14).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x14121f, transparent: true, opacity: 0.35, depthWrite: false }),
  );
}
