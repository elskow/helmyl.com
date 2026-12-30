// The conifers of the whole valley. The lake view and the close-up scenes both build their
// trees here, so a change to a silhouette shows up everywhere at once.
import * as THREE from 'three';

export const toGeo = (pos: number[], nor: number[], col: number[], occ?: number[]) => {
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
	g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
	g.setAttribute(
		'aOccSss',
		new THREE.Float32BufferAttribute(occ ?? Array.from({ length: pos.length / 3 }, () => [1, 0]).flat(), 2)
	);
	return g;
};

export const coniferBuilders = (rand: () => number) => {
	// Conifer of stacked jagged boughs, height 1. AO is baked darker low and near the trunk.
	const buildConifer = (tiers: number, points: number, spread: number, crownBase: number, droop: number) => {
		const pos: number[] = [];
		const nor: number[] = [];
		const col: number[] = [];
		const occ: number[] = [];
		const push = (p: number[], n: number[], c: number[], ao: number, sss: number) => {
			const l = Math.hypot(n[0], n[1], n[2]);
			pos.push(...p);
			nor.push(n[0] / l, n[1] / l, n[2] / l);
			col.push(...c);
			occ.push(ao, sss);
		};
		const span = 0.9 - crownBase;
		for (let k = 0; k < tiers; k++) {
			const t = k / tiers;
			const y = crownBase + t * span + (rand() - 0.5) * 0.03;
			const radius = spread * (1 - t * 0.82) * (0.85 + rand() * 0.3);
			const apexY = k === tiers - 1 ? 1.0 : y + (span / tiers) * 2.4;
			const height = 0.35 + 0.65 * t;
			const rim: { p: number[]; tip: boolean }[] = [];
			for (let i = 0; i < points * 2; i++) {
				const a = (i / (points * 2)) * Math.PI * 2 + k * 2.4;
				const tip = i % 2 === 0;
				const r = radius * (tip ? 0.8 + rand() * 0.4 : 0.42 + rand() * 0.15);
				rim.push({ p: [Math.cos(a) * r, y + (tip ? -droop : droop * 0.5), Math.sin(a) * r], tip });
			}
			for (let i = 0; i < rim.length; i++) {
				const a = rim[i];
				const b = rim[(i + 1) % rim.length];
				const n = [(a.p[0] + b.p[0]) * 2, radius, (a.p[2] + b.p[2]) * 2];
				push([0, apexY, 0], n, [0.008, 0.017, 0.014], 0.3 + 0.45 * t, 0.1);
				for (const v of [a, b])
					push(
						v.p,
						[v.p[0], radius * 0.45, v.p[2]],
						v.tip ? [0.021, 0.046, 0.033] : [0.010, 0.022, 0.018],
						height * (v.tip ? 1.0 : 0.45),
						v.tip ? 1.0 : 0.25
					);
			}
		}
		for (let i = 0; i < 5; i++) {
			const a = (i / 5) * Math.PI * 2;
			const b = ((i + 1) / 5) * Math.PI * 2;
			for (const [g, y] of [[a, -0.08], [b, -0.08], [(a + b) / 2, crownBase + 0.4]]) {
				const r = y < 0 ? 0.035 : 0.004;
				push([Math.cos(g) * r, y, Math.sin(g) * r], [Math.cos(g), 0.1, Math.sin(g)], [0.016, 0.010, 0.008], y < 0 ? 0.35 : 0.7, 0);
			}
		}
		return toGeo(pos, nor, col, occ);
	};

	const buildHeroConifer = (whorls: number, spread: number, crownBase: number, limbs = 8, density = 1) => {
		const pos: number[] = [];
		const nor: number[] = [];
		const col: number[] = [];
		const occ: number[] = [];
		const mat: number[] = [];
		const tri = (p: THREE.Vector3[], n: THREE.Vector3[], c: number[], o: [number, number][], m: number) => {
			for (let i = 0; i < 3; i++) {
				pos.push(p[i].x, p[i].y, p[i].z);
				nor.push(n[i].x, n[i].y, n[i].z);
				col.push(...c);
				occ.push(...o[i]);
				mat.push(m);
			}
		};
		const tube = (pts: THREE.Vector3[], radii: number[], sides: number, ao: number) => {
			const rings = pts.map((c, k) => {
				const dir = (pts[k + 1] ?? c).clone().sub(pts[k - 1] ?? c).normalize();
				const a = new THREE.Vector3(0, 0, 1).cross(dir);
				if (a.lengthSq() < 0.01) a.set(1, 0, 0);
				a.normalize();
				const b = dir.clone().cross(a);
				return Array.from({ length: sides }, (_, i) => {
					const t = (i / sides) * Math.PI * 2;
					const n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t));
					const r = radii[k] * (1 + 0.16 * Math.sin(t * 7 + k * 1.3) * Math.sin(t * 3 - k));
					return { p: c.clone().addScaledVector(n, r), n };
				});
			});
			const o: [number, number][] = [[ao, 0], [ao, 0], [ao, 0]];
			for (let k = 0; k < rings.length - 1; k++)
				for (let i = 0; i < sides; i++) {
					const a = rings[k][i];
					const b = rings[k][(i + 1) % sides];
					const c = rings[k + 1][i];
					const d = rings[k + 1][(i + 1) % sides];
					tri([a.p, b.p, d.p], [a.n, b.n, d.n], [0.045, 0.028, 0.019], o, 4);
					tri([a.p, d.p, c.p], [a.n, d.n, c.n], [0.045, 0.028, 0.019], o, 4);
				}
		};
		const trunk = Array.from({ length: 17 }, (_, i) => new THREE.Vector3(Math.sin(i * 0.7) * 0.004, -0.08 + (i / 16) * 1.04, Math.cos(i * 0.9) * 0.004));
		tube(trunk, trunk.map((_, i) => 0.036 * (1 - i / 17) + (i < 2 ? 0.014 : 0)), 18, 0.7);

		const up = new THREE.Vector3(0, 1, 0);
		for (let w = 0; w < whorls; w++) {
			const t = w / whorls;
			const y = crownBase + t * (0.97 - crownBase);
			const count = limbs;
			for (let j = 0; j < count; j++) {
				const az = (j / count) * Math.PI * 2 + w * 2.39 + (rand() - 0.5) * 0.5;
				const len = spread * (1 - t * 0.86) * (0.75 + rand() * 0.45);
				const out = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
				const side = new THREE.Vector3(-out.z, 0, out.x);
				const at = (k: number) => out.clone().multiplyScalar(len * k).setY(y + (rand() - 0.5) * 0.008 - len * (0.55 * k - 0.38 * k * k));
				const spine = [0, 0.33, 0.66, 1].map(at);
				tube(spine, [0.007 * (1 - t * 0.6), 0.005 * (1 - t * 0.6), 0.003, 0.001], density < 1 ? 3 : 6, 0.45);
				const sprays = Math.round((16 + len * 110) * density);
				for (let q = 0; q < sprays; q++) {
					const k = 0.12 + (q / sprays) * 0.92;
					const seg = Math.min(2, Math.floor(k * 3));
					const root = spine[seg].clone().lerp(spine[seg + 1], Math.min(1, k * 3 - seg));
					const sign = q % 2 ? 1 : -1;
					const reach = len * 0.34 * (1 - k * 0.55) * (0.7 + rand() * 0.6) + 0.012;
					const tip = root.clone()
						.addScaledVector(side, sign * reach * 0.8)
						.addScaledVector(out, reach * 0.65)
						.addScaledVector(up, -reach * (0.15 + rand() * 0.45));
					const wide = out.clone().multiplyScalar((0.011 + rand() * 0.007) / Math.sqrt(density)).addScaledVector(up, (rand() - 0.5) * 0.012);
					const n = out.clone().multiplyScalar(0.6).addScaledVector(up, 0.8).addScaledVector(side, sign * 0.3).normalize();
					const ao = 0.3 + 0.7 * k * (0.55 + 0.45 * t);
					const shade = 0.7 + rand() * 0.7;
					const c = [0.017 * shade, 0.042 * shade, 0.028 * shade];
					const a = root.clone().add(wide);
					const b = root.clone().sub(wide);
					const mid = root.clone().lerp(tip, 0.5);
					tri([a, mid.clone().addScaledVector(wide, 0.9), tip], [n, n, n], c, [[ao * 0.6, 0.3], [ao, 0.8], [ao, 1]], 5);
					tri([b, tip, mid.clone().addScaledVector(wide, -0.9)], [n, n, n], c, [[ao * 0.6, 0.3], [ao, 1], [ao, 0.8]], 5);
					tri([a, tip, b], [n, n, n], c.map((x) => x * 0.7), [[ao * 0.5, 0.2], [ao, 0.8], [ao * 0.5, 0.2]], 5);
				}
			}
		}
		const g = toGeo(pos, nor, col, occ);
		g.setAttribute('aTex', new THREE.Float32BufferAttribute(pos, 3));
		g.setAttribute('aMat', new THREE.Float32BufferAttribute(mat, 1));
		return g;
	};

	return { buildConifer, buildHeroConifer };
};
