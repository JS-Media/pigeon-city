import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Box, Target } from '../sim/types';

const cache = new Map<number, THREE.MeshLambertMaterial>();
export function material(color: number): THREE.MeshLambertMaterial {
  let m = cache.get(color);
  if (!m) cache.set(color, (m = new THREE.MeshLambertMaterial({ color, flatShading: true })));
  return m;
}

export function mesh(geometry: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const painted = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

/** Fusionne un groupe en un seul maillage coloré : un seul appel de dessin. */
export function bake(group: THREE.Object3D): THREE.Mesh {
  group.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g: THREE.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(o.matrixWorld);
    const { r, g: green, b } = (o.material as THREE.MeshLambertMaterial).color;
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, green, b], i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
    o.geometry.dispose();
  });
  const merged = new THREE.Mesh(mergeGeometries(parts), painted);
  parts.forEach((p) => p.dispose());
  merged.castShadow = true;
  merged.receiveShadow = true;
  return merged;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cylinder = (r: number, h: number, seg = 6) => new THREE.CylinderGeometry(r, r, h, seg);
const blob = (r: number) => new THREE.IcosahedronGeometry(r, 0);
const pick = <T>(list: T[], i: number) => list[i % list.length];

/** Pigeon tourné vers -z ; les ailes sont rendues à part pour les animer. */
export function createPigeon(): { group: THREE.Group; wings: THREE.Group[] } {
  const group = new THREE.Group();
  const body = mesh(blob(0.45), 0x8d99ae);
  body.scale.set(0.85, 0.8, 1.4);
  const neck = mesh(blob(0.22), 0x4c9a8a, 0, 0.25, -0.45);
  const head = mesh(blob(0.22), 0x6c757d, 0, 0.45, -0.6);
  const beak = mesh(new THREE.ConeGeometry(0.07, 0.22, 4), 0xf4a261, 0, 0.42, -0.86);
  beak.rotation.x = -Math.PI / 2;
  const tail = mesh(box(0.4, 0.08, 0.5), 0x495057, 0, 0.05, 0.75);
  group.add(body, neck, head, beak, tail);
  for (const x of [-0.12, 0.12]) group.add(mesh(blob(0.05), 0xe63946, x * 1.4, 0.5, -0.73));

  const wings = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.3, 0.1, 0);
    pivot.add(mesh(box(0.95, 0.07, 0.55), 0x7b879c, side * 0.47, 0, 0));
    pivot.add(mesh(box(0.35, 0.075, 0.4), 0x343a40, side * 1.0, 0, 0.08));
    group.add(pivot);
    return pivot;
  });
  return { group, wings };
}

export function createBuilding(b: Box, i: number): THREE.Group {
  const g = new THREE.Group();
  const wall = pick([0xe9c46a, 0xf4a261, 0xe76f51, 0xa8dadc, 0xbdb2ff, 0xf1faee], i);
  g.add(mesh(box(b.w, b.h, b.d), wall, b.x, b.h / 2, b.z));
  // Corniche et fenêtres, dans les limites de l'emprise pour rester fidèle aux collisions.
  g.add(mesh(box(b.w, 0.3, b.d), 0x6d6875, b.x, b.h - 0.14, b.z));
  for (let y = 2.5; y < b.h - 1.5; y += 3) {
    g.add(mesh(box(b.w + 0.1, 1.3, b.d - 3), 0x457b9d, b.x, y, b.z));
    g.add(mesh(box(b.w - 3, 1.3, b.d + 0.1), 0x457b9d, b.x, y, b.z));
  }
  return g;
}

/** Modèles contenus dans le cylindre de collision de la cible. */
export function createTarget(t: Target): THREE.Group {
  const g = new THREE.Group();
  g.position.set(t.pos.x, t.pos.y, t.pos.z);
  if (t.kind === 'personne') {
    const coat = pick([0xd62828, 0x003049, 0x2a9d8f, 0x8338ec, 0xfb8500], t.id);
    g.add(mesh(box(0.2, 0.7, 0.25), 0x343a40, -0.15, 0.35, 0));
    g.add(mesh(box(0.2, 0.7, 0.25), 0x343a40, 0.15, 0.35, 0));
    g.add(mesh(box(0.65, 0.7, 0.4), coat, 0, 1.05, 0));
    g.add(mesh(blob(0.28), 0xf2cc8f, 0, 1.6, 0));
  } else if (t.kind === 'voiture') {
    const paint = pick([0xe63946, 0x1d3557, 0xffb703, 0x06d6a0], t.id);
    g.add(mesh(box(1.6, 0.6, 2.9), paint, 0, 0.65, 0));
    g.add(mesh(box(1.4, 0.6, 1.5), 0xcaf0f8, 0, 1.2, 0.2));
    for (const x of [-0.75, 0.75]) {
      for (const z of [-0.95, 0.95]) {
        const wheel = mesh(cylinder(0.38, 0.25, 8), 0x212529, x, 0.38, z);
        wheel.rotation.z = Math.PI / 2;
        g.add(wheel);
      }
    }
  } else if (t.kind === 'chien') {
    const fur = pick([0xbc6c25, 0x6f4e37, 0xfefae0], t.id);
    g.add(mesh(box(0.35, 0.3, 0.7), fur, 0, 0.4, 0));
    g.add(mesh(box(0.3, 0.3, 0.3), fur, 0, 0.6, -0.42));
    g.add(mesh(box(0.08, 0.3, 0.08), fur, 0, 0.6, 0.38));
    for (const x of [-0.12, 0.12]) {
      for (const z of [-0.25, 0.25]) g.add(mesh(box(0.09, 0.3, 0.09), 0x343a40, x, 0.15, z));
    }
  } else if (t.kind === 'arbre') {
    g.add(mesh(cylinder(0.3, 2.6), 0x7f5539, 0, 1.3, 0)); // le feuillage change avec la saison
  } else {
    // La Grande Baguette.
    g.add(mesh(box(4.4, 2, 4.4), 0xadb5bd, 0, 1, 0));
    g.add(mesh(box(3, 1, 3), 0xced4da, 0, 2.5, 0));
    g.add(mesh(new THREE.CapsuleGeometry(1.1, 8.8, 2, 8), 0xdda15e, 0, 8.5, 0));
    for (let y = 5; y <= 12; y += 1.75) {
      const cut = mesh(box(1.5, 0.3, 0.4), 0xfefae0, 0, y, 1);
      cut.rotation.z = 0.5;
      g.add(cut);
    }
  }
  return g;
}

export function createFountain(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(cylinder(1.6, 0.5, 10), 0xadb5bd, 0, 0.25, 0));
  g.add(mesh(cylinder(1.35, 0.1, 10), 0x48cae4, 0, 0.52, 0));
  g.add(mesh(cylinder(0.2, 1.4), 0xced4da, 0, 0.9, 0));
  g.add(mesh(blob(0.35), 0x90e0ef, 0, 1.75, 0));
  return g;
}

export function createCrumbs(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    g.add(mesh(blob(0.18), 0xf6bd60, Math.cos(i * 2.4) * i * 0.1, 0.15, Math.sin(i * 2.4) * i * 0.1));
  }
  return g;
}

export type Season = 'ete' | 'automne' | 'hiver';

const FOLIAGE: Record<Season, number[]> = {
  ete: [0x2d6a4f, 0x40916c, 0x52b788],
  automne: [0xbc3908, 0xe85d04, 0xfaa307],
  hiver: [0xdee2e6, 0xf1f3f5, 0xcfd8dc],
};

export function createFoliage(t: Target, season: Season): THREE.Group {
  const g = new THREE.Group();
  g.position.set(t.pos.x, t.pos.y, t.pos.z);
  g.add(mesh(blob(2), pick(FOLIAGE[season], t.id), 0, 4, 0));
  g.add(mesh(blob(1.1), pick(FOLIAGE[season], t.id + 1), 0, 5, 0));
  return g;
}

/** Couche de neige posée sur les toits. */
export function createRoofSnow(buildings: Box[]): THREE.Group {
  const g = new THREE.Group();
  for (const b of buildings) g.add(mesh(box(b.w - 0.4, 0.06, b.d - 0.4), 0xf8f9fa, b.x, b.h + 0.02, b.z));
  return g;
}
