import * as THREE from 'three';

/** Trois aplats de lumière au lieu d'un dégradé : l'ombrage d'un dessin animé. */
const steps = new THREE.DataTexture(new Uint8Array([130, 200, 255]), 3, 1, THREE.RedFormat);
steps.needsUpdate = true;

export const toon = (params: THREE.MeshToonMaterialParameters) =>
  new THREE.MeshToonMaterial({ gradientMap: steps, ...params });

export const INK = new THREE.MeshBasicMaterial({ color: 0x14121f });

/**
 * Coque noire un peu plus grande que la forme, faces retournées : seul son bord dépasse.
 * `matrix` place la coque ; `t` est l'épaisseur du trait.
 */
export function hull(geometry: THREE.BufferGeometry, t: number, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g.computeBoundingBox();
  const box = g.boundingBox!;
  const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const scale = new THREE.Vector3(1, 1, 1);
  if (matrix) scale.setFromMatrixScale(matrix);
  const grow = (s: number, k: number) => (s > 0 ? 1 + (2 * t) / (s * k) : 1);
  g.translate(-center.x, -center.y, -center.z);
  g.scale(grow(size.x, scale.x), grow(size.y, scale.y), grow(size.z, scale.z));
  g.translate(center.x, center.y, center.z);
  if (matrix) g.applyMatrix4(matrix);
  const p = g.attributes.position.array as Float32Array;
  for (let i = 0; i < p.length; i += 9) {
    const b = p.slice(i + 3, i + 6);
    p.copyWithin(i + 3, i + 6, i + 9);
    p.set(b, i + 6);
  }
  return g;
}

/** Ajoute un contour à chaque forme d'un objet qui reste en plusieurs morceaux (le pigeon). */
export function outline(object: THREE.Object3D, t: number) {
  const parts: THREE.Mesh[] = [];
  object.traverse((o) => o instanceof THREE.Mesh && parts.push(o));
  for (const m of parts) {
    const s = m.scale;
    m.add(new THREE.Mesh(hull(m.geometry, t / ((s.x + s.y + s.z) / 3)), INK));
  }
}
