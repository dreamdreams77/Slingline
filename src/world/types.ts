import type { Vector3 } from 'three';

/** Something the tether can bite. `line` anchors accept any point between a and b. */
export interface Anchor { id: string; kind: 'point' | 'line'; a: Vector3; b?: Vector3 }

/** A cylinder the tether winds around. Solved analytically, so wraps stay smooth. */
export interface Post { id: string; base: Vector3; height: number; radius: number }

export interface Gate { pos: Vector3; dir: Vector3; radius: number }
export interface Wind { a: Vector3; b: Vector3; radius: number; speed: number; accel: number }

export interface Checkpoint {
  name: string;
  /** Trigger plane; crossing within `radius` counts. */
  pos: Vector3; dir: Vector3; radius: number;
  spawn: Vector3; yaw: number;
  /** Falling below this height while this checkpoint is current triggers a recovery. */
  killY: number;
}

/** A tutorial prompt that shows inside a zone until the player does the thing. */
export interface Lesson { pos: Vector3; radius: number; keys: string; touch: string }

export interface ColliderMesh { vertices: Float32Array; indices: Uint32Array; post: boolean }

export interface LevelSim {
  id: string; name: string;
  colliders: ColliderMesh[];
  anchors: Anchor[]; posts: Post[]; gates: Gate[]; winds: Wind[];
  /** First entry is the start; the last one, when `finish` is set, ends the run. */
  checkpoints: Checkpoint[];
  finish: boolean;
  /** Gates re-arm after a while (practice). */
  loop?: boolean;
  lessons: Lesson[];
  medals?: { gold: number; silver: number; bronze: number };
}
