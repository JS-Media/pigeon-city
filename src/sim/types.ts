export interface Vec3 { x: number; y: number; z: number }

export interface Pigeon { pos: Vec3; yaw: number; speed: number }

export interface Controls {
  turn: -1 | 0 | 1; // 1 = gauche
  throttle: -1 | 0 | 1;
  climb: -1 | 0 | 1;
  drop: boolean;
}

/** Immeuble : centre au sol, largeur (x), profondeur (z), hauteur. */
export interface Box { x: number; z: number; w: number; d: number; h: number }

export type TargetKind = 'personne' | 'voiture' | 'arbre' | 'monument';

/** Tranche cylindrique d'une cible, entre deux hauteurs au-dessus de son pied. */
export interface Part { radius: number; from: number; to: number }

export interface Target {
  id: number; kind: TargetKind; pos: Vec3; radius: number; height: number;
  parts?: Part[]; // forme précise ; sinon un seul cylindre radius × height
}

export interface World { buildings: Box[]; targets: Target[]; fountains: Vec3[]; crumbs: Vec3[] }
