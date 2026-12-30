import * as THREE from 'three';
import type { SceneryId } from '@/data/sceneries';

export interface CabinPropsContext {
	box: (
		w: number,
		h: number,
		d: number,
		mat: number,
		rgb: number[],
		x: number,
		y: number,
		z: number,
		ao?: number,
		rx?: number,
		ry?: number,
		rz?: number
	) => void;
	log: (
		r: number,
		len: number,
		rgb: number[],
		x: number,
		y: number,
		z: number,
		axis: 'x' | 'y' | 'z',
		ao?: number
	) => void;
	glowAt: (g: THREE.BufferGeometry, x: number, y: number, z: number, ry?: number) => void;
	BASE: number;
	front: number;
	deck: number;
	wood: number[];
	darkWood: number[];
}

/**
 * Adds interactive diegetic props directly into the cabin's merged geometry
 * buffers (zero extra draw calls) and returns their local-space anchor points.
 */
export const buildSceneryProps = (ctx: CabinPropsContext): Record<SceneryId, THREE.Vector3> => {
	const { box, log, glowAt, BASE, front, deck, wood, darkWood } = ctx;

	// 1. Front-porch newspaper inbox / mailbox stand (Career)
	const inboxX = 0.036;
	const inboxZ = front + 0.030;
	const inboxY = BASE + 0.013;

	// Grounded timber post extending into the shoreline stones
	log(0.0014, 0.026, darkWood, inboxX, BASE - 0.002, inboxZ, 'y', 0.72);
	// Angled wooden mailbox housing with lip
	box(0.0085, 0.0068, 0.0125, 1, darkWood, inboxX, inboxY, inboxZ, 0.9, -0.05, -0.22);
	box(0.0094, 0.0016, 0.0136, 1, wood, inboxX, inboxY + 0.0038, inboxZ, 0.95, -0.05, -0.22);
	// Rolled off-white newsprint sticking out of the front opening
	box(0.0058, 0.0024, 0.0072, 1, [0.56, 0.50, 0.41], inboxX - 0.001, inboxY - 0.0005, inboxZ + 0.0046, 1.0, 0.08, -0.22);
	// Tiny brass catch-light so the stand reads softly under the porch lantern
	glowAt(new THREE.SphereGeometry(0.001, 10, 8), inboxX + 0.001, inboxY + 0.005, inboxZ + 0.0042);

	// 2. Weathered wooden corkboard on the jetty beside the walkway (Work)
	const boardX = -0.041; // behind the walkway as seen from the lake
	const boardZ = 0.105; // shoreward of the boat
	const boardRy = 0.28;
	const boardCenterY = deck + 0.017;

	const cosR = Math.cos(boardRy);
	const sinR = Math.sin(boardRy);
	const boardLocal = (lx: number, ly: number, lz: number): [number, number, number] => [
		boardX + cosR * lx + sinR * lz,
		boardCenterY + ly,
		boardZ - sinR * lx + cosR * lz
	];

	// Twin support posts standing in the water beside the jetty
	for (const sx of [-0.0085, 0.0085]) {
		const [px, , pz] = boardLocal(sx, 0, 0);
		log(0.0012, 0.04, darkWood, px, deck + 0.004, pz, 'y', 0.78);
	}
	// Outer timber frame + warm cork backing inset
	box(0.022, 0.016, 0.0022, 1, darkWood, boardX, boardCenterY, boardZ, 0.9, 0, boardRy);
	const [cx, cy, cz] = boardLocal(0, 0, 0.0009);
	box(0.0185, 0.0128, 0.001, 1, [0.13, 0.08, 0.044], cx, cy, cz, 0.95, 0, boardRy);

	// Mini pitched rain-hood over the corkboard
	const [hx, hy, hz] = boardLocal(0, 0.0092, 0.0022);
	box(0.025, 0.0016, 0.0085, 2, wood, hx, hy, hz, 0.95, 0.24, boardRy);

	// 4 tiny pinned warm-paper architectural sheets
	const pinOffsets: [number, number, number][] = [
		[-0.0046, 0.0028, -0.06],
		[0.0045, 0.0026, 0.07],
		[-0.0043, -0.0029, 0.05],
		[0.0047, -0.0028, -0.05]
	];
	for (const [lx, ly, tilt] of pinOffsets) {
		const [sx, sy, sz] = boardLocal(lx, ly, 0.0016);
		box(0.0066, 0.0044, 0.0005, 1, [0.64, 0.59, 0.49], sx, sy, sz, 1.0, 0, boardRy, tilt);
	}

	// Subtle warm hood-lamp strip illuminating the pinned sheets
	const [gx, gy, gz] = boardLocal(0, 0.0076, 0.0036);
	glowAt(new THREE.BoxGeometry(0.011, 0.0009, 0.0012), gx, gy, gz, boardRy);

	return {
		// Left glowing cabin front window (Helmy)
		helmy: new THREE.Vector3(-0.025, BASE + 0.022, front + 0.002),
		// Front-porch newspaper inbox stand (Career)
		career: new THREE.Vector3(inboxX, inboxY + 0.002, inboxZ + 0.002),
		// Jetty corkboard beside the walkway (Work)
		work: new THREE.Vector3(boardX, boardCenterY, boardZ)
	};
};
