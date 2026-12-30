import type * as THREE from 'three';

export type PlaceKey = 'helmy' | 'career' | 'work';

export interface CameraPose {
	pos: THREE.Vector3;
	target: THREE.Vector3;
	fov: number;
}

export interface PlaceSet {
	scene: THREE.Scene;
	camera: THREE.PerspectiveCamera;
	/** Local +X = DOM right, +Y = DOM up, +Z = face normal. The DOM rect maps onto this plane. */
	planeGroup: THREE.Group;
	/** Fixed world width of the DOM plane. */
	planeWidth: number;
	/** Current world width / height of the DOM plane (height follows the DOM aspect). */
	W: number;
	H: number;
	bloom: { strength: number; radius: number; threshold: number };
	/** Exposure stops fed to the shared film grade (defaults to 0). */
	exposure?: number;
	/** Warmth multiplier for highlight tone and lamp halation (defaults to 1). */
	warmth?: number;
	pose(aspect: number): CameraPose;
	/** Called whenever the DOM box size changes so WebGL backing/frame can follow. */
	layout(domW: number, domH: number): void;
	/** Advance ambient animation. */
	update(time: number): void;
	/** Optional render-target resize (reflection buffers follow viewport size). */
	resize?(w: number, h: number): void;
}
