import * as THREE from 'three';

/**
 * Procedural, tileable PBR-ish texture sets for the place scenes: value-noise fbm
 * drives albedo variation, height→normal, roughness and ambient occlusion maps.
 * Albedo maps are authored as near-white neutral detail so per-part vertex colors
 * and material tints still drive the palette the way the lake scene does.
 */

export type SurfaceKind = 'wood' | 'bark' | 'stone' | 'ground' | 'roof' | 'paper' | 'cork';

interface SurfaceSet {
	map: THREE.DataTexture;
	normalMap: THREE.DataTexture;
	roughnessMap: THREE.DataTexture;
	aoMap: THREE.DataTexture;
}

const SIZE = 256;
const sets = new Map<SurfaceKind, SurfaceSet>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();

const hash2 = (ix: number, iy: number, seed: number) => {
	let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h ^= h >>> 16;
	return (h >>> 0) / 4294967295;
};

/** Periodic value noise so every map tiles seamlessly. x,y ∈ [0,1), period = lattice cells across the tile. */
const vnoise = (x: number, y: number, period: number, seed: number) => {
	const fx = x * period;
	const fy = y * period;
	const ix = Math.floor(fx);
	const iy = Math.floor(fy);
	const tx = fx - ix;
	const ty = fy - iy;
	const sx = tx * tx * (3 - 2 * tx);
	const sy = ty * ty * (3 - 2 * ty);
	const x0 = ((ix % period) + period) % period;
	const y0 = ((iy % period) + period) % period;
	const x1 = (x0 + 1) % period;
	const y1 = (y0 + 1) % period;
	const a = hash2(x0, y0, seed);
	const b = hash2(x1, y0, seed);
	const c = hash2(x0, y1, seed);
	const d = hash2(x1, y1, seed);
	const top = a + (b - a) * sx;
	const bot = c + (d - c) * sx;
	return top + (bot - top) * sy;
};

const fbm = (x: number, y: number, period: number, octaves: number, seed: number) => {
	let v = 0;
	let amp = 0.5;
	let freq = period;
	let norm = 0;
	for (let o = 0; o < octaves; o++) {
		v += vnoise(x, y, freq, seed + o * 17) * amp;
		norm += amp;
		amp *= 0.5;
		freq *= 2;
	}
	return v / norm;
};

const smoothstep = (a: number, b: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const makeDataTexture = (data: Uint8Array, srgb = false) => {
	const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
	tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
	tex.magFilter = THREE.LinearFilter;
	tex.minFilter = THREE.LinearMipmapLinearFilter;
	tex.generateMipmaps = true;
	tex.anisotropy = 4;
	if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
	tex.needsUpdate = true;
	return tex;
};

interface Sample {
	/** albedo multiplier (sRGB space, centred near 0.86) */
	r: number;
	g: number;
	b: number;
	/** height for normal derivation, 0..1 */
	h: number;
	/** roughness 0..1 */
	rough: number;
	/** ambient occlusion 0..1 */
	ao: number;
}

function buildSurface(kind: SurfaceKind, sample: (u: number, v: number) => Sample): SurfaceSet {
	const n = SIZE * SIZE;
	const albedo = new Uint8Array(n * 4);
	const rough = new Uint8Array(n * 4);
	const ao = new Uint8Array(n * 4);
	const normal = new Uint8Array(n * 4);
	const heights = new Float32Array(n);

	for (let y = 0; y < SIZE; y++) {
		const v = (y + 0.5) / SIZE;
		for (let x = 0; x < SIZE; x++) {
			const u = (x + 0.5) / SIZE;
			const s = sample(u, v);
			const i = y * SIZE + x;
			heights[i] = s.h;
			albedo[i * 4] = clamp01(s.r) * 255;
			albedo[i * 4 + 1] = clamp01(s.g) * 255;
			albedo[i * 4 + 2] = clamp01(s.b) * 255;
			albedo[i * 4 + 3] = 255;
			const rv = clamp01(s.rough) * 255;
			rough[i * 4] = rv;
			rough[i * 4 + 1] = rv;
			rough[i * 4 + 2] = rv;
			rough[i * 4 + 3] = 255;
			const av = clamp01(s.ao) * 255;
			ao[i * 4] = av;
			ao[i * 4 + 1] = av;
			ao[i * 4 + 2] = av;
			ao[i * 4 + 3] = 255;
		}
	}

	// Height → tangent-space normal map (wraps for tiling).
	const strength = kind === 'stone' ? 7 : kind === 'bark' ? 6 : kind === 'ground' ? 5 : 4.2;
	for (let y = 0; y < SIZE; y++) {
		const ym = ((y - 1 + SIZE) % SIZE) * SIZE;
		const yp = ((y + 1) % SIZE) * SIZE;
		for (let x = 0; x < SIZE; x++) {
			const xm = (x - 1 + SIZE) % SIZE;
			const xp = (x + 1) % SIZE;
			const hL = heights[y * SIZE + xm];
			const hR = heights[y * SIZE + xp];
			const hD = heights[ym + x];
			const hU = heights[yp + x];
			let nx = -(hR - hL) * strength;
			let ny = -(hU - hD) * strength;
			let nz = 1;
			const inv = 1 / Math.hypot(nx, ny, nz);
			nx *= inv;
			ny *= inv;
			nz *= inv;
			const i = (y * SIZE + x) * 4;
			normal[i] = (nx * 0.5 + 0.5) * 255;
			normal[i + 1] = (ny * 0.5 + 0.5) * 255;
			normal[i + 2] = (nz * 0.5 + 0.5) * 255;
			normal[i + 3] = 255;
		}
	}

	return {
		map: makeDataTexture(albedo, true),
		normalMap: makeDataTexture(normal),
		roughnessMap: makeDataTexture(rough),
		aoMap: makeDataTexture(ao)
	};
}

const builders: Record<SurfaceKind, () => SurfaceSet> = {
	// Wood: grain streaks run along V (the long axis on logs, posts, planks).
	wood: () =>
		buildSurface('wood', (u, v) => {
			const warp = fbm(u, v * 0.6, 4, 3, 11);
			const grain = 0.5 + 0.5 * Math.sin((u * 5 + warp * 2.1 + Math.sin(v * 3.2 + warp * 2.4) * 0.22) * Math.PI * 2);
			const fiber = fbm(u, v * 0.16, 32, 3, 23);
			const blotch = fbm(u, v, 5, 3, 31);
			const tone = 0.84 + 0.1 * (grain - 0.5) + 0.12 * (fiber - 0.5) + 0.08 * (blotch - 0.5);
			const edge =
				smoothstep(0, 0.07, u) *
				smoothstep(0, 0.07, 1 - u) *
				smoothstep(0, 0.05, v) *
				smoothstep(0, 0.05, 1 - v);
			return {
				r: tone * 1.03,
				g: tone * 0.99,
				b: tone * 0.92,
				h: 0.5 + 0.35 * (fiber - 0.5) + 0.24 * (grain - 0.5),
				rough: 0.74 + 0.18 * (fiber - 0.5) + 0.08 * (1 - grain),
				ao: (0.6 + 0.4 * edge) * (0.84 + 0.16 * grain)
			};
		}),

	// Log wall: deep cracks and peeling plates along the log axis (V); no U-edge darkening (wraps).
	// High frequency around U (circumference) and low along V stretches the grain down the log.
	bark: () =>
		buildSurface('bark', (u, v) => {
			const plates = fbm(u, v * 0.18, 7, 4, 41);
			const ridgeRaw = 1 - Math.abs(fbm(u, v * 0.1, 11, 4, 43) * 2 - 1);
			const crack = Math.pow(ridgeRaw, 3);
			const fine = fbm(u, v * 0.05, 36, 2, 47);
			const tone = 0.76 + 0.16 * (plates - 0.5) + 0.14 * (crack - 0.5) + 0.08 * (fine - 0.5);
			return {
				r: tone * 1.04,
				g: tone * 0.97,
				b: tone * 0.88,
				h: 0.42 * plates + 0.4 * crack + 0.18 * fine,
				rough: 0.84 + 0.12 * (plates - 0.5) + 0.06 * (1 - crack),
				ao: 0.58 + 0.42 * smoothstep(0.05, 0.7, crack) * (0.8 + 0.2 * plates)
			};
		}),

	// Stone / boulders: mottled mineral patches with cracks.
	stone: () =>
		buildSurface('stone', (u, v) => {
			const n1 = fbm(u, v, 5, 4, 61);
			const n2 = fbm(u, v, 14, 4, 63);
			const n3 = fbm(u, v, 42, 2, 67);
			const crackRaw = 1 - Math.abs(fbm(u, v, 8, 3, 69) * 2 - 1);
			const crack = Math.pow(crackRaw, 6);
			const tone = 0.8 + 0.16 * (n1 - 0.5) + 0.12 * (n2 - 0.5) + 0.06 * (n3 - 0.5);
			return {
				r: tone * (0.99 + 0.03 * n3),
				g: tone,
				b: tone * 1.05,
				h: 0.4 * n1 + 0.4 * n2 + 0.2 * n3 - crack * 0.35,
				rough: 0.76 + 0.18 * (n3 - 0.5) + 0.06 * crack,
				ao: (0.66 + 0.34 * smoothstep(0.2, 0.8, n1)) * (1 - 0.45 * crack)
			};
		}),

	// Damp forest ground: soil, moss and needles.
	ground: () =>
		buildSurface('ground', (u, v) => {
			const n1 = fbm(u, v, 6, 4, 71);
			const n2 = fbm(u, v, 22, 3, 73);
			const n3 = fbm(u, v, 60, 2, 79);
			const moss = smoothstep(0.42, 0.68, n1);
			const tone = 0.74 + 0.22 * (n2 - 0.5) + 0.12 * (n3 - 0.5);
			return {
				r: tone * (1.04 - moss * 0.14),
				g: tone * (0.98 + moss * 0.08),
				b: tone * (0.84 - moss * 0.08),
				h: 0.45 * n1 + 0.35 * n2 + 0.2 * n3,
				rough: 0.88 + 0.1 * (n2 - 0.5),
				ao: 0.62 + 0.38 * smoothstep(0.15, 0.8, n1) * (0.8 + 0.2 * n3)
			};
		}),

	// Roof / shingle wood: rows across V with weather streaks.
	roof: () =>
		buildSurface('roof', (u, v) => {
			const rows = 8;
			const row = v * rows;
			const rowF = row - Math.floor(row);
			const seam = smoothstep(0.0, 0.12, rowF) * smoothstep(0.0, 0.12, 1 - rowF);
			const streak = fbm(u, v * 0.3, 26, 3, 83);
			const blotch = fbm(u, v, 6, 3, 87);
			const tone = 0.78 + 0.12 * (blotch - 0.5) + 0.12 * (streak - 0.5);
			return {
				r: tone * 1.02,
				g: tone * 0.98,
				b: tone * 0.94,
				h: 0.45 * blotch + 0.35 * streak + 0.2 * seam,
				rough: 0.82 + 0.12 * (streak - 0.5),
				ao: 0.6 + 0.4 * seam
			};
		}),

	// Paper / cardstock backing.
	paper: () =>
		buildSurface('paper', (u, v) => {
			const fiber = fbm(u, v, 48, 2, 91);
			const tone = 0.93 + 0.045 * (fiber - 0.5);
			return {
				r: tone * 1.01,
				g: tone,
				b: tone * 0.97,
				h: 0.5 + 0.35 * (fiber - 0.5),
				rough: 0.88 + 0.08 * (fiber - 0.5),
				ao: 0.94 + 0.06 * fiber
			};
		}),

	// Cork panel: granular speckle.
	cork: () =>
		buildSurface('cork', (u, v) => {
			const n1 = fbm(u, v, 26, 4, 95);
			const n2 = fbm(u, v, 64, 2, 97);
			const speck = n2 < 0.34 ? 0.55 + n2 : 1;
			const tone = (0.72 + 0.32 * n1 + 0.14 * (n2 - 0.5)) * speck;
			return {
				r: tone * 1.04,
				g: tone * 0.98,
				b: tone * 0.88,
				h: n1 * 0.6 + n2 * 0.4,
				rough: 0.92 + 0.06 * (n2 - 0.5),
				ao: 0.68 + 0.32 * smoothstep(0.15, 0.8, n1)
			};
		})
};

const surface = (kind: SurfaceKind) => {
	let s = sets.get(kind);
	if (!s) {
		s = builders[kind]();
		sets.set(kind, s);
	}
	return s;
};

export interface SurfaceMatOpts {
	color?: THREE.ColorRepresentation;
	roughness?: number;
	metalness?: number;
	normalScale?: number;
	aoIntensity?: number;
	vertexColors?: boolean;
	side?: THREE.Side;
	emissive?: THREE.ColorRepresentation;
	emissiveIntensity?: number;
}

export function surfaceMaterial(kind: SurfaceKind, opts: SurfaceMatOpts = {}): THREE.MeshStandardMaterial {
	const key = `${kind}|${opts.color ?? 'white'}|${opts.roughness ?? 1}|${opts.metalness ?? 0.02}|${opts.normalScale ?? 1}|${
		opts.aoIntensity ?? 1
	}|${opts.vertexColors ? 1 : 0}|${opts.side ?? THREE.FrontSide}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? 0}`;
	const hit = matCache.get(key);
	if (hit) return hit;
	const s = surface(kind);
	const mat = new THREE.MeshStandardMaterial({
		map: s.map,
		normalMap: s.normalMap,
		roughnessMap: s.roughnessMap,
		aoMap: s.aoMap,
		normalScale: new THREE.Vector2(opts.normalScale ?? 1, opts.normalScale ?? 1),
		aoMapIntensity: opts.aoIntensity ?? 1,
		color: opts.color ?? 0xffffff,
		roughness: opts.roughness ?? 1,
		metalness: opts.metalness ?? 0.02,
		vertexColors: opts.vertexColors ?? false,
		side: opts.side ?? THREE.FrontSide,
		emissive: opts.emissive ?? 0x000000,
		emissiveIntensity: opts.emissiveIntensity ?? 0
	});
	matCache.set(key, mat);
	return mat;
}

/* ── Water detail texture ────────────────────────────────────────── */

let waterTex: THREE.DataTexture | null = null;

/**
 * Tileable water detail: R/G = ripple normal x/z, B = height, A = calm/roughness mask.
 * Sampled at multiple scroll speeds in the reflective water shader.
 */
export function waterDetailTexture(): THREE.DataTexture {
	if (waterTex) return waterTex;
	const n = SIZE * SIZE;
	const data = new Uint8Array(n * 4);
	const heights = new Float32Array(n);
	for (let y = 0; y < SIZE; y++) {
		const v = (y + 0.5) / SIZE;
		for (let x = 0; x < SIZE; x++) {
			const u = (x + 0.5) / SIZE;
			const nx = fbm(u, v, 6, 4, 111);
			const ny = fbm(u, v, 9, 4, 113);
			const crestRaw = 1 - Math.abs(fbm(u, v, 8, 3, 115) * 2 - 1);
			const crest = Math.pow(crestRaw, 2.4);
			const h = 0.62 * nx + 0.38 * ny - 0.3 * crest;
			const calm = fbm(u, v, 4, 3, 117);
			heights[y * SIZE + x] = h;
			data[(y * SIZE + x) * 4 + 3] = clamp01(0.3 + 0.7 * (1 - calm)) * 255;
		}
	}
	const strength = 6.5;
	for (let y = 0; y < SIZE; y++) {
		const ym = ((y - 1 + SIZE) % SIZE) * SIZE;
		const yp = ((y + 1) % SIZE) * SIZE;
		for (let x = 0; x < SIZE; x++) {
			const xm = (x - 1 + SIZE) % SIZE;
			const xp = (x + 1) % SIZE;
			const hL = heights[y * SIZE + xm];
			const hR = heights[y * SIZE + xp];
			const hD = heights[ym + x];
			const hU = heights[yp + x];
			let dx = -(hR - hL) * strength;
			let dy = -(hU - hD) * strength;
			const inv = 1 / Math.hypot(dx, dy, 1);
			dx *= inv;
			dy *= inv;
			const i = (y * SIZE + x) * 4;
			data[i] = (dx * 0.5 + 0.5) * 255;
			data[i + 1] = (dy * 0.5 + 0.5) * 255;
			data[i + 2] = clamp01(heights[y * SIZE + x]) * 255;
		}
	}
	waterTex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
	waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
	waterTex.magFilter = THREE.LinearFilter;
	waterTex.minFilter = THREE.LinearMipmapLinearFilter;
	waterTex.generateMipmaps = true;
	waterTex.anisotropy = 4;
	waterTex.needsUpdate = true;
	return waterTex;
}
