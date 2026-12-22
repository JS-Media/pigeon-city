export interface Vec3 { x: number; y: number; z: number }

export interface Pigeon { pos: Vec3; yaw: number; speed: number }

export interface Controls {
  turn: -1 | 0 | 1; // 1 = gauche
  throttle: -1 | 0 | 1;
  climb: -1 | 0 | 1;
  drop: boolean;
}
