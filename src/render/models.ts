import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Box, Target } from '../sim/types';
import { hull, INK, outline, toon } from './toon';

const cache = new Map<number, THREE.MeshToonMaterial>();
export function material(color: number): THREE.MeshToonMaterial {
  let m = cache.get(color);
  if (!m) cache.set(color, (m = toon({ color })));
  return m;
}

export function mesh(geometry: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const painted = toon({ vertexColors: true });

/** Fusionne un groupe en un seul maillage coloré, avec ses contours d'épaisseur `ink` (0 : aucun). */
export function bake(group: THREE.Object3D, ink = 0.07): THREE.Mesh {
  group.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  const edges: THREE.BufferGeometry[] = [];
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g: THREE.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(o.matrixWorld);
    const { r, g: green, b } = (o.material as THREE.MeshToonMaterial).color;
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, green, b], i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
    if (ink && !o.userData.plain) edges.push(hull(o.geometry, ink, o.matrixWorld));
    o.geometry.dispose();
  });
  const merged = new THREE.Mesh(mergeGeometries(parts), painted);
  parts.forEach((p) => p.dispose());
  merged.castShadow = true;
  merged.receiveShadow = true;
  if (edges.length) {
    // À part : le contour ne doit ni faire ni recevoir d'ombre.
    merged.add(new THREE.Mesh(mergeGeometries(edges), INK));
    edges.forEach((e) => e.dispose());
  }
  return merged;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cylinder = (r: number, h: number, seg = 6) => new THREE.CylinderGeometry(r, r, h, seg);
const blob = (r: number) => new THREE.IcosahedronGeometry(r, 0);
const pick = <T>(list: T[], i: number) => list[i % list.length];

/** Deux grands yeux tournés vers -z. */
function eyes(g: THREE.Group, x: number, y: number, z: number, r: number) {
  for (const side of [-1, 1]) {
    const white = mesh(blob(r), 0xffffff, side * x, y, z);
    const pupil = mesh(blob(r * 0.48), 0x14121f, side * x, y, z - r * 0.82);
    white.userData.plain = pupil.userData.plain = false;
    pupil.userData.plain = true;
    g.add(white, pupil);
  }
}

/** Pigeon tourné vers -z ; les ailes sont rendues à part pour les animer. */
export function createPigeon(): { group: THREE.Group; wings: THREE.Group[] } {
  const group = new THREE.Group();
  const body = mesh(blob(0.45), 0x7b8cde);
  body.scale.set(0.85, 0.8, 1.4);
  const neck = mesh(blob(0.22), 0x2ec4b6, 0, 0.25, -0.45);
  const head = mesh(blob(0.34), 0x8ea2ff, 0, 0.55, -0.6);
  const beak = mesh(new THREE.ConeGeometry(0.13, 0.34, 6), 0xffa200, 0, 0.45, -1.0);
  beak.rotation.x = -Math.PI / 2;
  const tail = mesh(box(0.45, 0.1, 0.55), 0x4a4e8c, 0, 0.05, 0.75);
  group.add(body, neck, head, beak, tail);
  eyes(group, 0.17, 0.66, -0.84, 0.14);
  for (const x of [-0.18, 0.18]) group.add(mesh(box(0.12, 0.08, 0.28), 0xff7b00, x, -0.38, 0.05));

  const wings = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.3, 0.1, 0);
    pivot.add(mesh(box(0.95, 0.07, 0.55), 0x6a7bd1, side * 0.47, 0, 0));
    pivot.add(mesh(box(0.35, 0.075, 0.4), 0x2b2d63, side * 1.0, 0, 0.08));
    group.add(pivot);
    return pivot;
  });
  outline(group, 0.04);
  return { group, wings };
}

export function createBuilding(b: Box, i: number): THREE.Group {
  const g = new THREE.Group();
  const wall = pick([0xffd60a, 0xff8c42, 0xff5d73, 0x4cc9f0, 0xb388ff, 0x80ed99], i);
  g.add(mesh(box(b.w, b.h, b.d), wall, b.x, b.h / 2, b.z));
  // Corniche et fenêtres, dans les limites de l'emprise pour rester fidèle aux collisions.
  g.add(mesh(box(b.w, 0.3, b.d), 0x5a3f78, b.x, b.h - 0.14, b.z));
  for (let y = 2.5; y < b.h - 1.5; y += 3) {
    g.add(mesh(box(b.w + 0.1, 1.3, b.d - 3), 0xbde7ff, b.x, y, b.z));
    g.add(mesh(box(b.w - 3, 1.3, b.d + 0.1), 0xbde7ff, b.x, y, b.z));
  }
  return g;
}

/** Modèles contenus dans le cylindre de collision de la cible. */
export function createTarget(t: Target): THREE.Group {
  const g = new THREE.Group();
  g.position.set(t.pos.x, t.pos.y, t.pos.z);
  if (t.kind === 'personne') {
    const coat = pick([0xef233c, 0x3a86ff, 0x06d6a0, 0x8338ec, 0xfb8500], t.id);
    g.add(mesh(box(0.2, 0.5, 0.25), 0x2b2d42, -0.15, 0.25, 0));
    g.add(mesh(box(0.2, 0.5, 0.25), 0x2b2d42, 0.15, 0.25, 0));
    g.add(mesh(box(0.65, 0.62, 0.4), coat, 0, 0.82, 0));
    g.add(mesh(blob(0.4), 0xffd29d, 0, 1.4, 0));
    eyes(g, 0.15, 1.46, -0.33, 0.12);
  } else if (t.kind === 'voiture') {
    const paint = pick([0xff1f3d, 0x3d5aff, 0xffbe0b, 0x00d68f], t.id);
    g.add(mesh(box(1.6, 0.6, 2.9), paint, 0, 0.65, 0));
    g.add(mesh(box(1.4, 0.6, 1.5), 0xcaf0f8, 0, 1.2, 0.2));
    eyes(g, 0.34, 1.22, -0.55, 0.22);
    for (const x of [-0.75, 0.75]) {
      for (const z of [-0.95, 0.95]) {
        const wheel = mesh(cylinder(0.38, 0.25, 8), 0x212529, x, 0.38, z);
        wheel.rotation.z = Math.PI / 2;
        g.add(wheel);
      }
    }
  } else if (t.kind === 'chien') {
    const fur = pick([0xe58a2e, 0x8d5a3b, 0xfff3c4], t.id);
    g.add(mesh(box(0.35, 0.3, 0.7), fur, 0, 0.4, 0));
    g.add(mesh(box(0.38, 0.34, 0.32), fur, 0, 0.56, -0.42));
    eyes(g, 0.09, 0.62, -0.57, 0.08);
    g.add(mesh(box(0.1, 0.04, 0.16), 0xff5d8f, 0, 0.42, -0.6));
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
  ete: [0x1fbf4e, 0x35d461, 0x6ee75a],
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
