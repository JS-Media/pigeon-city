import * as THREE from 'three';

/** Pseudo qui flotte au-dessus d'un pigeon. */
export function createLabel(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const c = canvas.getContext('2d')!;
  c.font = 'bold 34px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 7;
  c.strokeStyle = '#1d3557';
  c.strokeText(text, 128, 32, 250);
  c.fillStyle = '#fff';
  c.fillText(text, 128, 32, 250);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false }));
  sprite.scale.set(3.2, 0.8, 1);
  sprite.position.y = 1.4;
  return sprite;
}
