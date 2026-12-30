import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coniferBuilders } from '../conifer';
import { surfaceMaterial, waterDetailTexture, type SurfaceKind } from './procedural';

/** Deterministic PRNG so each set composes the same way on every load. */
export const prng = (seed: number) => {
	let s = seed >>> 0 || 1;
	return () => {
		s = (s * 1664525 + 1013904223) >>> 0;
		return s / 4294967296;
	};
};

export const hdr = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b);

/* ── Canvas textures ─────────────────────────────────────────────── */

let softDotTex: THREE.Texture | null = null;
export const softDot = () => {
	if (softDotTex) return softDotTex;
	const c = document.createElement('canvas');
	c.width = c.height = 128;
	const g = c.getContext('2d')!;
	const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
	grad.addColorStop(0, 'rgba(255,255,255,1)');
	grad.addColorStop(0.22, 'rgba(255,255,255,0.66)');
	grad.addColorStop(0.52, 'rgba(255,255,255,0.2)');
	grad.addColorStop(1, 'rgba(255,255,255,0)');
	g.fillStyle = grad;
	g.fillRect(0, 0, 128, 128);
	softDotTex = new THREE.CanvasTexture(c);
	return softDotTex;
};

let shadowTex: THREE.Texture | null = null;
const softShadow = () => {
	if (shadowTex) return shadowTex;
	const c = document.createElement('canvas');
	c.width = c.height = 128;
	const g = c.getContext('2d')!;
	const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
	grad.addColorStop(0, 'rgba(0,0,0,0.85)');
	grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
	grad.addColorStop(1, 'rgba(0,0,0,0)');
	g.fillStyle = grad;
	g.fillRect(0, 0, 128, 128);
	shadowTex = new THREE.CanvasTexture(c);
	return shadowTex;
};

export const paneTexture = (seed = 1) => {
	const c = document.createElement('canvas');
	c.width = 512;
	c.height = 512;
	const g = c.getContext('2d')!;
	const rand = prng(seed);

	// Warm room light: amber edges, golden heart around the pendant lamp.
	const grad = g.createLinearGradient(0, 0, 0, 512);
	grad.addColorStop(0, '#f7d79a');
	grad.addColorStop(0.42, '#ffcf82');
	grad.addColorStop(0.78, '#eb9c48');
	grad.addColorStop(1, '#c97a32');
	g.fillStyle = grad;
	g.fillRect(0, 0, 512, 512);

	// Faint back-wall panelling so the glow has architecture behind it.
	g.save();
	g.globalAlpha = 0.12;
	g.strokeStyle = '#6b3715';
	g.lineWidth = 2;
	for (let x = 36; x < 512; x += 46) {
		g.beginPath();
		g.moveTo(x, 0);
		g.lineTo(x, 512);
		g.stroke();
	}
	g.restore();

	// Warm lamp bloom inside the room.
	const bloom = g.createRadialGradient(326, 150, 8, 326, 150, 260);
	bloom.addColorStop(0, 'rgba(255,247,220,0.95)');
	bloom.addColorStop(0.36, 'rgba(255,224,160,0.45)');
	bloom.addColorStop(1, 'rgba(255,210,140,0)');
	g.fillStyle = bloom;
	g.fillRect(0, 0, 512, 512);

	g.filter = 'blur(5px)';
	// Joists under the ceiling.
	g.fillStyle = 'rgba(84,40,16,0.34)';
	g.fillRect(0, 26, 512, 14);
	g.fillRect(0, 86, 512, 8);
	// Pendant lamp: cord, shade, hot bulb.
	g.fillStyle = 'rgba(58,28,12,0.72)';
	g.fillRect(323, 0, 6, 112);
	g.beginPath();
	g.moveTo(292, 150);
	g.lineTo(360, 150);
	g.lineTo(340, 104);
	g.lineTo(312, 104);
	g.closePath();
	g.fill();
	g.fillStyle = 'rgba(255,248,224,0.95)';
	g.beginPath();
	g.ellipse(326, 156, 22, 13, 0, 0, Math.PI * 2);
	g.fill();

	// Left wall: shelf with books, jars and a trailing plant.
	g.fillStyle = 'rgba(78,36,14,0.66)';
	g.fillRect(48, 264, 172, 12);
	for (let i = 0; i < 8; i++) {
		const bh = 30 + rand() * 34;
		g.fillStyle = `rgba(${58 + rand() * 28},${30 + rand() * 16},14,0.62)`;
		g.fillRect(58 + i * 19, 264 - bh, 13 + rand() * 4, bh);
	}
	g.fillStyle = 'rgba(64,34,14,0.55)';
	g.beginPath();
	g.ellipse(104, 330, 26, 22, 0, 0, Math.PI * 2);
	g.fill();
	g.beginPath();
	g.ellipse(160, 338, 20, 18, 0, 0, Math.PI * 2);
	g.fill();

	// Right wall: framed picture and a leafy houseplant.
	g.strokeStyle = 'rgba(82,38,14,0.62)';
	g.lineWidth = 9;
	g.strokeRect(398, 176, 72, 96);
	g.fillStyle = 'rgba(86,44,18,0.32)';
	g.fillRect(403, 181, 62, 86);
	for (let i = 0; i < 7; i++) {
		g.fillStyle = `rgba(46,44,16,${0.42 + rand() * 0.22})`;
		g.beginPath();
		g.ellipse(438 + (rand() - 0.5) * 58, 352 + (rand() - 0.5) * 64, 26, 11, rand() * 3, 0, Math.PI * 2);
		g.fill();
	}
	g.fillStyle = 'rgba(74,34,14,0.6)';
	g.fillRect(418, 400, 42, 44);

	// Low table / twin silhouettes at the back.
	g.fillStyle = 'rgba(72,34,13,0.66)';
	g.fillRect(36, 428, 446, 18);
	g.fillRect(48, 446, 14, 66);
	g.fillRect(452, 446, 14, 66);
	// Teapot & cup on the table.
	g.beginPath();
	g.ellipse(128, 404, 38, 28, 0, 0, Math.PI * 2);
	g.fill();
	g.beginPath();
	g.ellipse(190, 414, 15, 15, 0, 0, Math.PI * 2);
	g.fill();
	g.beginPath();
	g.moveTo(160, 392);
	g.quadraticCurveTo(174, 380, 170, 362);
	g.lineWidth = 7;
	g.strokeStyle = 'rgba(72,34,13,0.6)';
	g.stroke();

	// Curtain folds at both edges, slightly translucent against the lamp.
	for (const side of [0, 1]) {
		for (let i = 0; i < 4; i++) {
			const x = side ? 512 - 16 - i * 23 : 16 + i * 23;
			g.fillStyle = `rgba(128,58,22,${0.26 + rand() * 0.12})`;
			g.fillRect(x - 9, 0, 19, 512);
		}
	}
	// A chair back in the left foreground.
	g.fillStyle = 'rgba(62,28,11,0.72)';
	g.fillRect(250, 352, 14, 140);
	g.fillRect(296, 352, 14, 140);
	g.fillRect(250, 364, 60, 12);
	g.fillRect(250, 404, 60, 10);
	g.filter = 'none';

	// Soft inner-edge shading: glass/pane depth around the frame.
	const edge = g.createLinearGradient(0, 0, 0, 512);
	edge.addColorStop(0, 'rgba(42,20,8,0.34)');
	edge.addColorStop(0.12, 'rgba(42,20,8,0)');
	edge.addColorStop(0.86, 'rgba(42,20,8,0)');
	edge.addColorStop(1, 'rgba(42,20,8,0.42)');
	g.fillStyle = edge;
	g.fillRect(0, 0, 512, 512);
	const sideEdge = g.createLinearGradient(0, 0, 512, 0);
	sideEdge.addColorStop(0, 'rgba(42,20,8,0.38)');
	sideEdge.addColorStop(0.1, 'rgba(42,20,8,0)');
	sideEdge.addColorStop(0.9, 'rgba(42,20,8,0)');
	sideEdge.addColorStop(1, 'rgba(42,20,8,0.38)');
	g.fillStyle = sideEdge;
	g.fillRect(0, 0, 512, 512);

	const tex = new THREE.CanvasTexture(c);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
};

/* ── Primitive helpers ───────────────────────────────────────────── */

/** Tile or rotate UVs on a geometry so the procedural wood grain follows the part. */
export const mapUv = (
	geo: THREE.BufferGeometry,
	uv: [number, number] | 'swap',
	tile?: [number, number]
) => {
	const attr = geo.attributes.uv as THREE.BufferAttribute | undefined;
	if (!attr) return geo;
	for (let i = 0; i < attr.count; i++) {
		let u = attr.getX(i);
		let v = attr.getY(i);
		if (uv === 'swap') [u, v] = [v, u];
		else [u, v] = [u * uv[0], v * uv[1]];
		if (tile) [u, v] = [u * tile[0], v * tile[1]];
		attr.setXY(i, u, v);
	}
	attr.needsUpdate = true;
	return geo;
};

export interface BoxOpts {
	rotX?: number;
	rotY?: number;
	rotZ?: number;
	roughness?: number;
	metalness?: number;
	emissive?: number;
	surface?: SurfaceKind;
	uv?: [number, number] | 'swap';
	normalScale?: number;
	aoIntensity?: number;
}

const plainMatCache = new Map<string, THREE.MeshStandardMaterial>();
const plainMaterial = (key: string, build: () => THREE.MeshStandardMaterial) => {
	let mat = plainMatCache.get(key);
	if (!mat) {
		mat = build();
		plainMatCache.set(key, mat);
	}
	return mat;
};

const nonIndexed = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

export const addBox = (
	parent: THREE.Object3D,
	w: number,
	h: number,
	d: number,
	color: THREE.ColorRepresentation,
	x: number,
	y: number,
	z: number,
	opts: BoxOpts = {}
) => {
	let mat: THREE.MeshStandardMaterial;
	if (opts.surface) {
		mat = surfaceMaterial(opts.surface, {
			color,
			roughness: opts.roughness,
			metalness: opts.metalness,
			normalScale: opts.normalScale,
			aoIntensity: opts.aoIntensity,
			vertexColors: false
		});
	} else {
		const roughness = opts.roughness ?? 0.86;
		const metalness = opts.metalness ?? 0.02;
		mat = plainMaterial(`${color}|${roughness}|${metalness}|${opts.emissive ?? ''}`, () => {
			const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
			if (opts.emissive !== undefined) {
				m.emissive = new THREE.Color(opts.emissive);
				m.emissiveIntensity = 0.6;
			}
			return m;
		});
	}
	const geo = new THREE.BoxGeometry(w, h, d);
	if (opts.uv) mapUv(geo, opts.uv);
	const mesh = new THREE.Mesh(geo, mat);
	mesh.position.set(x, y, z);
	if (opts.rotX) mesh.rotation.x = opts.rotX;
	if (opts.rotY) mesh.rotation.y = opts.rotY;
	if (opts.rotZ) mesh.rotation.z = opts.rotZ;
	parent.add(mesh);
	return mesh;
};

export const addCyl = (
	parent: THREE.Object3D,
	rTop: number,
	rBottom: number,
	h: number,
	color: THREE.ColorRepresentation,
	x: number,
	y: number,
	z: number,
	segs = 12,
	surface?: SurfaceKind,
	uv?: [number, number] | 'swap'
) => {
	const geo = new THREE.CylinderGeometry(rTop, rBottom, h, segs);
	if (uv) mapUv(geo, uv);
	const mat = surface
		? surfaceMaterial(surface, { color })
		: plainMaterial(`${color}|cyl`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.84 }));
	const mesh = new THREE.Mesh(geo, mat);
	mesh.position.set(x, y, z);
	parent.add(mesh);
	return mesh;
};

/* ── Night sky, stars, moon ──────────────────────────────────────── */

export interface SkyHandles {
	stars: THREE.Points;
	starUniforms: { uTime: { value: number }; uDpr: { value: number } };
	skyUniforms: { uMoonDir: { value: THREE.Vector3 } };
}

export function addSky(
	scene: THREE.Scene,
	opts: {
		moonDir: THREE.Vector3;
		zenith?: THREE.Color;
		horizon?: THREE.Color;
		moonColor?: THREE.Color;
		starCount?: number;
		seed?: number;
		dpr?: number;
		starOpacity?: number;
	}
): SkyHandles {
	const moonDir = opts.moonDir.clone().normalize();
	const rand = prng(opts.seed ?? 7);
	const dpr = opts.dpr ?? 1;

	const skyUniforms = {
		uZenith: { value: opts.zenith ?? hdr(0.0007, 0.0013, 0.0036) },
		uHorizon: { value: opts.horizon ?? hdr(0.0065, 0.014, 0.03) },
		uMoonDir: { value: moonDir.clone() },
		uMoonGlow: { value: hdr(0.006, 0.012, 0.024) }
	};
	const sky = new THREE.Mesh(
		new THREE.SphereGeometry(180, 32, 20),
		new THREE.ShaderMaterial({
			side: THREE.BackSide,
			depthWrite: false,
			depthTest: false,
			uniforms: skyUniforms,
			vertexShader: /* glsl */ `
				varying vec3 vDir;
				void main() {
					vDir = position;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}
			`,
			fragmentShader: /* glsl */ `
				uniform vec3 uZenith;
				uniform vec3 uHorizon;
				uniform vec3 uMoonDir;
				uniform vec3 uMoonGlow;
				varying vec3 vDir;
				void main() {
					vec3 d = normalize(vDir);
					float h = clamp(d.y, 0.0, 1.0);
					vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));
					// Cool airglow hugging the treeline, like the lake's atmosphere.
					col += vec3(0.0022, 0.0078, 0.0115) * exp(-pow((h - 0.09) * 10.5, 2.0)) * 0.6;
					float halo = pow(max(dot(d, normalize(uMoonDir)), 0.0), 14.0);
					col += uMoonGlow * halo;
					// Very faint high haze band so the dome is not a flat gradient.
					float band = exp(-pow((d.y - 0.44 - 0.14 * sin(d.x * 2.7 + d.z * 1.6)) * 3.4, 2.0));
					float grain = 0.5 + 0.5 * sin(d.x * 31.0 + sin(d.z * 23.0) * 1.6) * sin(d.z * 19.0 + sin(d.x * 13.0) * 1.8);
					col += vec3(0.0022, 0.0034, 0.006) * band * grain * 0.5;
					gl_FragColor = vec4(col, 1.0);
				}
			`
		})
	);
	sky.renderOrder = -20;
	sky.frustumCulled = false;
	scene.add(sky);

	// Stars
	const count = opts.starCount ?? 820;
	const pos = new Float32Array(count * 3);
	const col = new Float32Array(count * 3);
	const size = new Float32Array(count);
	const phase = new Float32Array(count);
	for (let i = 0; i < count; i++) {
		const az = rand() * Math.PI * 2;
		const el = Math.asin(0.04 + rand() * 0.94);
		const r = 160;
		pos[i * 3] = Math.cos(el) * Math.sin(az) * r;
		pos[i * 3 + 1] = Math.sin(el) * r;
		pos[i * 3 + 2] = -Math.cos(el) * Math.cos(az) * r;
		const warm = rand();
		const bright = 0.34 + rand() * 0.72;
		col[i * 3] = (0.78 + warm * 0.2) * bright;
		col[i * 3 + 1] = (0.84 + warm * 0.1) * bright;
		col[i * 3 + 2] = (0.95 + (1 - warm) * 0.1) * bright;
		size[i] = 0.75 + Math.pow(rand(), 2.7) * 2.4;
		phase[i] = rand() * Math.PI * 2;
	}
	const starGeo = new THREE.BufferGeometry();
	starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	starGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
	starGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
	starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
	const starUniforms = { uTime: { value: 0 }, uDpr: { value: dpr }, uOpacity: { value: opts.starOpacity ?? 0.9 } };
	const stars = new THREE.Points(
		starGeo,
		new THREE.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			uniforms: starUniforms,
			vertexShader: /* glsl */ `
				uniform float uTime;
				uniform float uDpr;
				uniform float uOpacity;
				attribute vec3 aColor;
				attribute float aSize;
				attribute float aPhase;
				varying vec3 vColor;
				varying float vTw;
				void main() {
					vTw = 0.68 + 0.32 * sin(uTime * 1.25 + aPhase * 3.1);
					vColor = aColor;
					vec4 mv = modelViewMatrix * vec4(position, 1.0);
					gl_Position = projectionMatrix * mv;
					gl_PointSize = aSize * uDpr * uOpacity * (0.85 + 0.35 * vTw);
				}
			`,
			fragmentShader: /* glsl */ `
				varying vec3 vColor;
				varying float vTw;
				void main() {
					float d = length(gl_PointCoord - 0.5);
					float a = smoothstep(0.5, 0.06, d);
					gl_FragColor = vec4(vColor * (0.55 + 0.75 * vTw) * a, a);
				}
			`
		})
	);
	stars.frustumCulled = false;
	stars.renderOrder = -15;
	scene.add(stars);

	return { stars, starUniforms, skyUniforms };
}

/* ── Water ───────────────────────────────────────────────────────── */

export interface WaterHandles {
	mesh: THREE.Mesh;
	uniforms: {
		uTime: { value: number };
		uWave: { value: number };
		uReflect: { value: number };
	};
	setLamp: (index: number, x: number, y: number, z: number, color: THREE.Color, intensity: number) => void;
	resize: (w: number, h: number) => void;
}

/**
 * Planar-reflection water: a Reflector renders the scene mirrored across the water
 * plane every frame (real reflections of sky, moon, logs, lanterns), and this shader
 * layers procedural ripple normals, roughness-blurred reflection taps, Fresnel,
 * moon/lantern glitter and exponential fog on top.
 */
export function createWater(opts: {
	moonDir: THREE.Vector3;
	moonColor?: THREE.Color;
	fogColor: THREE.Color;
	fogDensity?: number;
	deep?: THREE.Color;
	horizon?: THREE.Color;
	zenith?: THREE.Color;
	y?: number;
	waveScale?: number;
	reflect?: number;
	textureWidth?: number;
	textureHeight?: number;
}): WaterHandles {
	const shader = {
		name: 'SceneryReflectiveWater',
		uniforms: {
			color: { value: null },
			tDiffuse: { value: null },
			textureMatrix: { value: null },
			uTime: { value: 0 },
			uWaterTex: { value: waterDetailTexture() },
			uMoonDir: { value: opts.moonDir.clone().normalize() },
			uMoonColor: { value: opts.moonColor ?? hdr(1.7, 1.95, 2.6) },
			uLamps: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
			uLampColors: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
			uFog: { value: opts.fogColor.clone() },
			uFogDensity: { value: opts.fogDensity ?? 0.018 },
			uDeep: { value: opts.deep ?? hdr(0.0016, 0.0032, 0.0062) },
			uHorizon: { value: opts.horizon ?? hdr(0.011, 0.022, 0.044) },
			uZenith: { value: opts.zenith ?? hdr(0.002, 0.004, 0.01) },
			uWave: { value: opts.waveScale ?? 1 },
			uReflect: { value: opts.reflect ?? 1 }
		},
		vertexShader: /* glsl */ `
			uniform mat4 textureMatrix;
			varying vec4 vUvProj;
			varying vec3 vWorld;
			void main() {
				vec4 wp = modelMatrix * vec4(position, 1.0);
				vWorld = wp.xyz;
				vUvProj = textureMatrix * vec4(position, 1.0);
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			precision highp float;
			uniform sampler2D tDiffuse;
			uniform sampler2D uWaterTex;
			uniform float uTime;
			uniform float uWave;
			uniform float uReflect;
			uniform vec3 uMoonDir;
			uniform vec3 uMoonColor;
			uniform vec4 uLamps[4];
			uniform vec3 uLampColors[4];
			uniform vec3 uFog;
			uniform float uFogDensity;
			uniform vec3 uDeep;
			uniform vec3 uHorizon;
			uniform vec3 uZenith;
			varying vec4 vUvProj;
			varying vec3 vWorld;

			void main() {
				vec2 p = vWorld.xz * uWave;
				float t = uTime;

				// Three scrolling samples of the tileable ripple normal texture.
				vec4 s1 = texture2D(uWaterTex, p * 0.19 + vec2(t * 0.016, t * 0.009));
				vec4 s2 = texture2D(uWaterTex, p * 0.43 + vec2(-t * 0.012, t * 0.014));
				vec4 s3 = texture2D(uWaterTex, p * 0.09 + vec2(t * 0.006, -t * 0.008));
				vec2 g1 = s1.rg * 2.0 - 1.0;
				vec2 g2 = s2.rg * 2.0 - 1.0;
				vec2 g3 = s3.rg * 2.0 - 1.0;
				float calm = clamp(s1.a * 0.55 + s3.a * 0.45, 0.0, 1.0);

				// Long slow swell under the fine detail.
				vec2 swell = vec2(
					sin(p.x * 0.33 + p.y * 0.12 + t * 0.28) + sin(p.x * 0.71 - p.y * 0.4 - t * 0.19) * 0.5,
					cos(p.y * 0.29 - p.x * 0.17 + t * 0.24) + cos(p.y * 0.63 + p.x * 0.31 - t * 0.16) * 0.5
				);
				float amp = mix(0.55, 1.15, calm);
				vec2 grad = (g1 * 0.6 + g2 * 0.48 + g3 * 0.5) * amp + swell * 0.03;
				vec3 N = normalize(vec3(-grad.x * 0.2, 1.0, -grad.y * 0.2));

				// Local roughness drives both distortion and the reflection blur taps.
				float rough = clamp(0.25 + 0.6 * s3.a + 0.2 * (s2.b - 0.5), 0.0, 1.0);

				vec2 uv = vUvProj.xy / max(vUvProj.w, 1e-4);
				vec2 ripple = N.xz;
				float distort = 0.03 + rough * 0.06;
				vec3 refl = vec3(0.0);
				refl += texture2D(tDiffuse, clamp(uv + ripple * distort, vec2(0.002), vec2(0.998))).rgb * 0.5;
				refl += texture2D(tDiffuse, clamp(uv + ripple * distort * 0.55 + vec2(0.004, 0.0) * (rough - 0.5), vec2(0.002), vec2(0.998))).rgb * 0.25;
				refl += texture2D(tDiffuse, clamp(uv - ripple * distort * 0.55 + vec2(0.0, 0.004) * (rough - 0.5), vec2(0.002), vec2(0.998))).rgb * 0.25;

				vec3 V = normalize(cameraPosition - vWorld);
				float ndv = clamp(dot(N, V), 0.0, 1.0);
									// Same recipe as the lake view, so the two read as one body of water.
					refl = refl / (1.0 + refl * 0.32);
					float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
					vec3 body = mix(vec3(0.005, 0.012, 0.020), vec3(0.0009, 0.0020, 0.0046), 0.65 + 0.35 * calm);
					vec3 col = mix(body, refl * 0.92, clamp((F * 0.92 + 0.06) * uReflect, 0.0, 0.95));
					float crest = smoothstep(0.12, 0.55, dot(g2, vec2(0.45, 0.9))) * rough;
					col += vec3(0.020, 0.034, 0.060) * crest * 0.6;

					vec3 R = reflect(-V, N);
					float md = max(dot(R, normalize(uMoonDir)), 0.0);
					col += min(uMoonColor * pow(md, 420.0) * 0.12, vec3(0.16, 0.19, 0.24)) * (0.35 + 0.65 * calm);

for (int i = 0; i < 4; i++) {
					vec4 L = uLamps[i];
					if (L.w > 0.0) {
						vec3 toL = L.xyz - vWorld;
						float dl = length(toL);
						vec3 dirL = toL / max(dl, 0.001);
						float ld = max(dot(R, dirL), 0.0);
						float streak = pow(ld, 130.0) * 0.65 + pow(ld, 13.0) * 0.012;
						col += uLampColors[i] * streak * 0.55 * L.w / (1.0 + dl * dl * 0.016) * (0.4 + 0.6 * calm);
					}
				}

				float dist = length(cameraPosition - vWorld);
				float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
				col = mix(col, uFog, fogF * 0.92);
				gl_FragColor = vec4(col, 1.0);
			}
		`
	};
	const reflector = new Reflector(new THREE.PlaneGeometry(700, 700), {
		shader,
		textureWidth: opts.textureWidth ?? 1024,
		textureHeight: opts.textureHeight ?? 512,
		clipBias: 0.003,
		multisample: 2
	});
	reflector.rotation.x = -Math.PI / 2;
	reflector.position.y = opts.y ?? 0;
	reflector.frustumCulled = false;
	const material = reflector.material;
	if (!(material instanceof THREE.ShaderMaterial)) throw new Error('Reflector did not create a ShaderMaterial');
	const u = material.uniforms;
	const rt = reflector.getRenderTarget();
	const lamps = u.uLamps.value as THREE.Vector4[];
	const lampColors = u.uLampColors.value as THREE.Color[];
	return {
		mesh: reflector,
		uniforms: {
			uTime: u.uTime,
			uWave: u.uWave,
			uReflect: u.uReflect
		},
		setLamp: (i, x, y, z, color, intensity) => {
			lamps[i].set(x, y, z, intensity);
			lampColors[i].copy(color);
		},
		resize: (w, h) => {
			rt.setSize(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)));
		}
	};
}

/* ── Conifers ────────────────────────────────────────────────────── */

type Triple = [number, number, number];
const mix3 = (a: Triple, b: Triple, t: number): Triple => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t
];
const scale3 = (a: Triple, k: number): Triple => [a[0] * k, a[1] * k, a[2] * k];

// The lake's tree lighting: cool moon key, light through the needles, a soft rim and frost.
let treeMat: THREE.ShaderMaterial | null = null;
const treeMaterial = () =>
	(treeMat ??= new THREE.ShaderMaterial({
		side: THREE.DoubleSide,
		fog: true,
		uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
		vertexShader: /* glsl */ `
			#include <fog_pars_vertex>
			attribute vec3 color;
			attribute vec2 aOccSss;
			varying vec3 vColor;
			varying vec2 vOccSss;
			varying vec3 vNormal;
			varying vec3 vWorld;
			varying vec3 vLocal;
			void main() {
				mat4 m = modelMatrix;
				vec3 tint = vec3(1.0);
				#ifdef USE_INSTANCING
					m = modelMatrix * instanceMatrix;
				#endif
				#ifdef USE_INSTANCING_COLOR
					tint = instanceColor;
				#endif
				vec4 world = m * vec4(position, 1.0);
				vWorld = world.xyz;
				vLocal = position;
				vNormal = normalize(mat3(m) * normal);
				vColor = color * tint;
				vOccSss = aOccSss;
				vec4 mvPosition = viewMatrix * world;
				gl_Position = projectionMatrix * mvPosition;
				#include <fog_vertex>
			}
		`,
		fragmentShader: /* glsl */ `
			#include <fog_pars_fragment>
			varying vec3 vColor;
			varying vec2 vOccSss;
			varying vec3 vNormal;
			varying vec3 vWorld;
			varying vec3 vLocal;
			void main() {
				vec3 N = normalize(vNormal);
				vec3 V = normalize(cameraPosition - vWorld);
				if (dot(N, V) < 0.0) N = -N;
				vec3 L = normalize(vec3(0.22, 0.36, -0.90));
				vec3 key = vec3(0.56, 0.55, 0.56);
				vec3 sky = vec3(0.0176, 0.0732, 0.2346);
				float ao = vOccSss.x;
				float grain = fract(sin(dot(floor(vLocal * 140.0), vec3(12.99, 78.23, 37.72))) * 43758.5453);
				float frost = smoothstep(0.55, 0.9, N.y * 0.55 + grain * 0.75 - 0.08) * 0.45;
				vec3 albedo = mix(vColor, vec3(0.20, 0.24, 0.33), frost);
				vec3 col = albedo * key * (max(dot(N, L), 0.0) * 0.6 + 0.22) * mix(0.45, 1.0, ao);
				col += albedo * sky * (0.5 + 0.5 * N.y) * ao * 1.6;
				float through = pow(clamp(dot(V, -normalize(L + N * 0.45)), 0.0, 1.0), 3.0);
				float wrap = clamp((dot(N, L) + 0.6) / 1.6, 0.0, 1.0);
				vec3 sss = mix(vec3(0.10, 0.30, 0.20), vec3(0.50, 0.17, 0.12), through);
				col += sss * vOccSss.y * ao * (through * 0.085 + wrap * 0.012);
				float rim = pow(1.0 - abs(dot(N, V)), 2.0) * ao;
				col += mix(sky, vec3(0.45, 0.16, 0.14), 0.45) * rim * 0.028;
				// Far trees sink into the same blue haze as the lake's ridges, not into black.
				col = col * 2.2 + vec3(0.0068, 0.0145, 0.031) * smoothstep(6.0, 40.0, length(cameraPosition - vWorld)) * 0.75;
				gl_FragColor = vec4(col, 1.0);
				#include <fog_fragment>
			}
		`
	}));

/**
 * A band of conifers, built from the same shapes as the lake view (fir, spruce and open pine)
 * and drawn as instances: three draw calls per band.
 */
export function addPineBand(
	parent: THREE.Object3D,
	opts: {
		x0: number;
		x1: number;
		z: number;
		count: number;
		minH: number;
		maxH: number;
		seed?: number;
		spread?: number;
		y?: number;
		detail?: 'near' | 'far';
		tint?: number;
		/** Optional rectangular clearing in x where trees stay low (moon window). */
		gap?: [number, number];
	}
) {
	const rand = prng(opts.seed ?? 3);
	const { buildConifer, buildHeroConifer } = coniferBuilders(rand);
	const shapes =
		opts.detail === 'near'
			? [buildHeroConifer(20, 0.3, 0.1, 6, 0.5), buildHeroConifer(22, 0.21, 0.06, 6, 0.5), buildHeroConifer(11, 0.27, 0.44, 6, 0.5)]
			: [buildConifer(9, 8, 0.3, 0.1, 0.04), buildConifer(11, 7, 0.2, 0.06, 0.05), buildConifer(5, 8, 0.28, 0.44, 0.02)];
	const lists: { m: THREE.Matrix4; c: THREE.Color }[][] = [[], [], []];
	const dummy = new THREE.Object3D();
	const tint = opts.tint ?? 1;
	for (let i = 0; i < opts.count; i++) {
		const u = (i + 0.15 + rand() * 0.7) / opts.count;
		const x = opts.x0 + (opts.x1 - opts.x0) * u;
		const z = opts.z - rand() * (opts.spread ?? 0);
		const style = rand();
		let h = opts.minH + (opts.maxH - opts.minH) * (0.34 + 0.66 * Math.pow(rand(), 0.62));
		if (rand() < 0.16) h *= 0.55;
		if (opts.gap && x > opts.gap[0] && x < opts.gap[1]) h = Math.min(h, opts.minH * 0.42 + rand() * 0.6);
		// A tree's base sits a little below the ground line, as on the lake.
		dummy.position.set(x, (opts.y ?? 0) + h * 0.02, z);
		dummy.rotation.set((rand() - 0.5) * 0.05, rand() * Math.PI * 2, (rand() - 0.5) * 0.05);
		dummy.scale.setScalar(h);
		dummy.updateMatrix();
		const shade = (0.75 + rand() * 0.5) * tint;
		lists[style < 0.5 ? 0 : style < 0.85 ? 1 : 2].push({ m: dummy.matrix.clone(), c: new THREE.Color(shade, shade, shade * 1.15) });
	}
	const band = new THREE.Group();
	lists.forEach((list, k) => {
		if (!list.length) return;
		const mesh = new THREE.InstancedMesh(shapes[k], treeMaterial(), list.length);
		list.forEach((t, i) => {
			mesh.setMatrixAt(i, t.m);
			mesh.setColorAt(i, t.c);
		});
		mesh.computeBoundingSphere();
		band.add(mesh);
	});
	parent.add(band);
	return band;
}

/** Low, irregular dark shoreline strip that gives distant tree bands a footing. */
export function addShoreline(
	parent: THREE.Object3D,
	opts: {
		x0: number;
		x1: number;
		z: number;
		ridge?: number;
		seed?: number;
		y?: number;
		/** Optional clearing in x where the ridge stays lower. */
		gap?: [number, number];
	}
) {
	const rand = prng(opts.seed ?? 11);
	const y0 = opts.y ?? 0;
	const n = Math.max(24, Math.round((opts.x1 - opts.x0) / 1.0));
	const ridge = opts.ridge ?? 1.6;
	const heights: number[] = [];
	let h = 0.55;
	for (let i = 0; i <= n; i++) {
		h += (rand() - 0.5) * 0.55;
		h = Math.max(0.3, Math.min(1.35, h));
		// Slow undulation so the treeline has hills and hollows.
		const swell = 0.72 + 0.28 * Math.sin(i * 0.16 + (opts.seed ?? 0) * 0.9) + 0.16 * Math.sin(i * 0.43);
		heights.push(h * swell);
	}
	const pos: number[] = [];
	const col: number[] = [];
	const bottomC: Triple = [0.0022, 0.004, 0.0065];
	const topC: Triple = [0.0052, 0.011, 0.013];
	const push = (x: number, y: number, z: number, c: Triple) => {
		pos.push(x, y, z);
		col.push(c[0], c[1], c[2]);
	};
	for (let i = 0; i < n; i++) {
		const xa = opts.x0 + ((opts.x1 - opts.x0) * i) / n;
		const xb = opts.x0 + ((opts.x1 - opts.x0) * (i + 1)) / n;
		const xm = (xa + xb) / 2;
		let ya = ridge * heights[i];
		let yb = ridge * heights[i + 1];
		if (opts.gap && xm > opts.gap[0] && xm < opts.gap[1]) {
			ya *= 0.35;
			yb *= 0.35;
		}
		const topA: Triple = mix3(topC, bottomC, rand() * 0.25);
		const topB: Triple = mix3(topC, bottomC, rand() * 0.25);
		// Two rows: foreground lip at z, back row slightly deeper for a soft ridge.
		push(xa, y0 - 0.35, opts.z, bottomC);
		push(xb, y0 - 0.35, opts.z, bottomC);
		push(xb, y0 + yb, opts.z, topB);
		push(xa, y0 - 0.35, opts.z, bottomC);
		push(xb, y0 + yb, opts.z, topB);
		push(xa, y0 + ya, opts.z, topA);
	}
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
	const mesh = new THREE.Mesh(
		geo,
		new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide })
	);
	parent.add(mesh);
	return mesh;
}

/* ── Log wall ────────────────────────────────────────────────────── */

export function addLogWall(
	parent: THREE.Object3D,
	opts: {
		x0: number;
		x1: number;
		rows: number;
		radius: number;
		spacing: number;
		yStart: number;
		z: number;
		palette: number[];
		seed?: number;
	}
) {
	const rand = prng(opts.seed ?? 5);
	const geos: THREE.BufferGeometry[] = [];
	const color = new THREE.Color();
	const len = opts.x1 - opts.x0;
	for (let i = 0; i < opts.rows; i++) {
		const r = opts.radius * (0.92 + rand() * 0.14);
		const g = new THREE.CylinderGeometry(r, r * (0.96 + rand() * 0.08), len, 12, 1);
		g.rotateZ(Math.PI / 2);
		g.translate((opts.x0 + opts.x1) / 2, opts.yStart + i * opts.spacing, opts.z + (rand() - 0.5) * 0.03);
		// V runs along the log axis, so tile the bark grain down its length.
		mapUv(g, [1, Math.max(1, len * 0.18)]);
		const base = opts.palette[Math.floor(rand() * opts.palette.length)];
		const rowAo = 0.7 + 0.3 * Math.sin(Math.PI * (0.08 + 0.84 * (i / Math.max(1, opts.rows - 1))));
		color.setHex(base).multiplyScalar((0.72 + rand() * 0.5) * rowAo);
		const centerY = opts.yStart + i * opts.spacing;
		const pos = g.attributes.position;
		const n = pos.count;
		const colors = new Float32Array(n * 3);
		for (let k = 0; k < n; k++) {
			// Bake underside occlusion into vertex color: lower half of each log sits in its own shadow.
			const rel = Math.min(1, Math.max(-1, (pos.getY(k) - centerY) / r));
			const occ = 0.82 + 0.18 * (rel * 0.5 + 0.5);
			colors[k * 3] = color.r * occ;
			colors[k * 3 + 1] = color.g * occ;
			colors[k * 3 + 2] = color.b * occ;
		}
		g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
		geos.push(nonIndexed(g));
	}
	const merged = mergeGeometries(geos);
	geos.forEach((g) => g.dispose());
	const mesh = new THREE.Mesh(merged, surfaceMaterial('bark', { vertexColors: true, normalScale: 1.15 }));
	parent.add(mesh);
	return mesh;
}

/* ── Cabin window ────────────────────────────────────────────────── */

export function makeWindow(opts: {
	w: number;
	h: number;
	frame?: THREE.ColorRepresentation;
	shutter?: THREE.ColorRepresentation;
	seed?: number;
	frameWidth?: number;
	shutterScale?: number;
	shutters?: boolean;
}) {
	const { w, h } = opts;
	const group = new THREE.Group();
	const frameColor = opts.frame ?? 0x22382c;
	const shutterColor = opts.shutter ?? 0x243a2d;

	// Warm pane (HDR so bloom lifts it a little).
	const pane = new THREE.Mesh(
		new THREE.PlaneGeometry(w, h),
		new THREE.MeshBasicMaterial({
			map: paneTexture(opts.seed ?? 1),
			color: hdr(1.12, 0.82, 0.48)
		})
	);
	pane.position.z = 0.012;
	group.add(pane);

	// Dark reveal border around the pane.
	addBox(group, w + 0.16, h + 0.16, 0.05, 0x0d0906, 0, 0, -0.02);

	const fw = opts.frameWidth ?? 0.105;
	// Wood grain runs with the bar's length: vertical bars tile V, horizontal ones swap UVs.
	const bar = (
		bw: number,
		bh: number,
		bd: number,
		x: number,
		y: number,
		z: number,
		c: THREE.ColorRepresentation = frameColor
	) =>
		addBox(group, bw, bh, bd, c, x, y, z, {
			roughness: 0.72,
			surface: 'wood',
			uv: bw > bh * 1.3 ? 'swap' : [1, Math.max(1, bh * 1.3)]
		});

	// Outer casing.
	bar(w + fw * 2, fw, 0.17, 0, h / 2 + fw / 2, 0.085);
	bar(w + fw * 2, fw, 0.17, 0, -h / 2 - fw / 2, 0.085);
	bar(fw, h, 0.17, -w / 2 - fw / 2, 0, 0.085);
	bar(fw, h, 0.17, w / 2 + fw / 2, 0, 0.085);

	// Mullions.
	bar(Math.max(0.052, w * 0.05), h, 0.12, 0, 0, 0.075, 0x1b2b22);
	bar(w, Math.max(0.052, h * 0.048), 0.12, 0, 0, 0.075, 0x1b2b22);

	// Slatted shutters on both sides.
	if (opts.shutters !== false) {
		for (const s of [-1, 1]) {
			const sw = w * (opts.shutterScale ?? 0.28);
			const sx = s * (w / 2 + fw + sw / 2 + 0.015);
			bar(sw, h + 0.08, 0.055, sx, 0, 0.1, shutterColor);
			for (const dy of [-h * 0.28, h * 0.28]) {
				bar(sw * 0.94, 0.07, 0.035, sx, dy, 0.14, new THREE.Color(shutterColor).multiplyScalar(0.72));
			}
			for (const dx of [-sw * 0.34, sw * 0.34]) {
				bar(0.055, h * 0.92, 0.03, sx + dx, 0, 0.14, new THREE.Color(shutterColor).multiplyScalar(0.82));
			}
			// Hinges on the outer edge of each shutter.
			for (const hy of [-h * 0.34, h * 0.34]) {
				addBox(group, 0.04, 0.085, 0.045, 0x171310, sx + s * (sw / 2 - 0.015), hy, 0.148, {
					roughness: 0.55,
					metalness: 0.45
				});
			}
		}
	}

	// Small brass latch on the meeting rail.
	addBox(group, 0.035, 0.085, 0.035, 0x7a5a2c, 0, -h * 0.02, 0.15, { roughness: 0.4, metalness: 0.65 });

	// Header and deep sill.
	bar(w + 0.36, 0.11, 0.24, 0, h / 2 + fw + 0.055, 0.1, 0x3b2616);
	addBox(group, w + 0.38, 0.1, 0.32, 0x5a3a22, 0, -h / 2 - fw - 0.05, 0.16, {
		roughness: 0.8,
		surface: 'wood',
		uv: 'swap'
	});
	// Sill brackets.
	for (const s of [-1, 1]) {
		addBox(group, 0.05, 0.14, 0.2, 0x3a2516, s * (w / 2 - 0.03), -h / 2 - fw - 0.150, 0.13, {
			roughness: 0.8,
			metalness: 0.05
		});
	}

	return group;
}

/* ── Lantern ─────────────────────────────────────────────────────── */

export interface LanternHandles {
	group: THREE.Group;
	light: THREE.PointLight | null;
	glow: THREE.Sprite;
	baseIntensity: number;
	phase: number;
}

export function makeLantern(opts: {
	intensity?: number;
	distance?: number;
	color?: THREE.ColorRepresentation;
	size?: number;
	glowSize?: number;
	light?: boolean;
	seed?: number;
} = {}): LanternHandles {
	const size = opts.size ?? 1;
	const group = new THREE.Group();
	const color = opts.color ?? 0xffb25a;

	// Metal cap and base.
	addBox(group, 0.17 * size, 0.05 * size, 0.17 * size, 0x1c1612, 0, 0.145 * size, 0, { roughness: 0.6, metalness: 0.4 });
	addBox(group, 0.14 * size, 0.04 * size, 0.14 * size, 0x1c1612, 0, -0.135 * size, 0, { roughness: 0.6, metalness: 0.4 });
	addCyl(group, 0.008 * size, 0.008 * size, 0.1 * size, 0x1c1612, 0, 0.215 * size, 0, 6);
	// Sloped roof.
	const roof = new THREE.Mesh(
		new THREE.ConeGeometry(0.15 * size, 0.09 * size, 4),
		new THREE.MeshStandardMaterial({ color: 0x1c1612, roughness: 0.6, metalness: 0.4 })
	);
	roof.rotation.y = Math.PI / 4;
	roof.position.y = 0.185 * size;
	group.add(roof);

	// Hanging ring at the crown.
	const ring = new THREE.Mesh(
		new THREE.TorusGeometry(0.032 * size, 0.007 * size, 5, 12),
		new THREE.MeshStandardMaterial({ color: 0x1c1612, roughness: 0.55, metalness: 0.5 })
	);
	ring.position.y = 0.27 * size;
	group.add(ring);

	// Glowing glass.
	const glass = new THREE.Mesh(
		new THREE.BoxGeometry(0.13 * size, 0.2 * size, 0.13 * size),
		new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.0) })
	);
	group.add(glass);
	// Thin corner posts on the glass + wire guard bands.
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
		addBox(group, 0.018 * size, 0.21 * size, 0.018 * size, 0x1c1612, sx * 0.07 * size, 0, sz * 0.07 * size, { roughness: 0.6, metalness: 0.4 });
	}
	for (const sz of [-1, 1]) {
		addBox(group, 0.15 * size, 0.011 * size, 0.011 * size, 0x1c1612, 0, 0.01 * size, sz * 0.072 * size, { roughness: 0.55, metalness: 0.45 });
	}

	const glow = new THREE.Sprite(
		new THREE.SpriteMaterial({
			map: softDot(),
			color: new THREE.Color(color).multiplyScalar(1.15),
			opacity: 0.62,
			blending: THREE.AdditiveBlending,
			depthWrite: false,
			transparent: true
		})
	);
		glow.material.opacity = 0.46;
		glow.scale.setScalar((opts.glowSize ?? 1.9) * size);
	group.add(glow);

	let light: THREE.PointLight | null = null;
	if (opts.light !== false) {
		light = new THREE.PointLight(color, opts.intensity ?? 2.2, opts.distance ?? 8, 2);
		light.position.set(0, 0, 0.01);
		group.add(light);
	}

	group.userData.noShadow = true;
	return { group, light, glow, baseIntensity: opts.intensity ?? 14, phase: (opts.seed ?? 1) * 1.37 };
}

export function flicker(l: LanternHandles, t: number) {
	const w = 0.9 + 0.08 * Math.sin(t * 6.3 + l.phase) * Math.sin(t * 2.7 + l.phase * 0.6) + 0.03 * Math.sin(t * 13.1 + l.phase * 2);
	if (l.light) l.light.intensity = l.baseIntensity * w;
	l.glow.material.opacity = 0.32 * w + 0.05;
}

/* ── Atmosphere props ────────────────────────────────────────────── */

export function addGlowSprite(
	parent: THREE.Object3D,
	x: number,
	y: number,
	z: number,
	color: THREE.Color,
	size: number,
	opacity = 0.8
) {
	const sprite = new THREE.Sprite(
		new THREE.SpriteMaterial({
			map: softDot(),
			color,
			opacity,
			blending: THREE.AdditiveBlending,
			depthWrite: false,
			transparent: true
		})
	);
	sprite.position.set(x, y, z);
	sprite.scale.setScalar(size);
	parent.add(sprite);
	return sprite;
}

export function addMist(
	parent: THREE.Object3D,
	opts: { items: [number, number, number, number, number][]; color?: THREE.Color; opacity?: number }
) {
	for (const [x, y, z, w, h] of opts.items) {
		const sprite = new THREE.Sprite(
			new THREE.SpriteMaterial({
				map: softDot(),
				color: opts.color ?? hdr(0.02, 0.034, 0.065),
				opacity: opts.opacity ?? 0.26,
				depthWrite: false,
				transparent: true
			})
		);
		sprite.position.set(x, y, z);
		sprite.scale.set(w, h, 1);
		parent.add(sprite);
	}
}

export function addRocks(
	parent: THREE.Object3D,
	opts: {
		count: number;
		cx: number;
		cz: number;
		spreadX: number;
		spreadZ: number;
		minR: number;
		maxR: number;
		y?: number;
		color?: THREE.ColorRepresentation;
		seed?: number;
		flatten?: number;
	}
) {
	const rand = prng(opts.seed ?? 9);
	const geos: THREE.BufferGeometry[] = [];
	const base = new THREE.DodecahedronGeometry(1, 0);
	for (let i = 0; i < opts.count; i++) {
		const g = base.clone();
		const r = opts.minR + rand() * (opts.maxR - opts.minR);
		g.scale(r * (0.8 + rand() * 0.5), r * (opts.flatten ?? 0.62), r * (0.8 + rand() * 0.5));
		g.rotateY(rand() * Math.PI * 2);
		g.rotateX((rand() - 0.5) * 0.5);
		g.translate(
			opts.cx + (rand() - 0.5) * opts.spreadX,
			(opts.y ?? 0) + r * 0.32,
			opts.cz + (rand() - 0.5) * opts.spreadZ
		);
		geos.push(g);
	}
	base.dispose();
	const merged = mergeGeometries(geos.map(nonIndexed));
	geos.forEach((g) => g.dispose());
	const mesh = new THREE.Mesh(
		merged,
		surfaceMaterial('stone', { color: opts.color ?? 0x2c303b, normalScale: 1.35, roughness: 0.96 })
	);
	parent.add(mesh);
	return mesh;
}

export function addReeds(
	parent: THREE.Object3D,
	opts: {
		items: [number, number, number][];
		count: number;
		minH: number;
		maxH: number;
		spread: number;
		color?: THREE.ColorRepresentation;
		seed?: number;
	}
) {
	const rand = prng(opts.seed ?? 4);
	const pos: number[] = [];
	const col: number[] = [];
	const push = (x: number, y: number, z: number, c: Triple) => {
		pos.push(x, y, z);
		col.push(c[0], c[1], c[2]);
	};
	const bladeBase: Triple = [0.0042, 0.0072, 0.0038];
	const bladeTip: Triple = [0.019, 0.027, 0.012];
	const headDark: Triple = [0.012, 0.0068, 0.0032];
	const headLit: Triple = [0.026, 0.014, 0.0065];

	for (const [cx, cz, cy] of opts.items) {
		for (let i = 0; i < opts.count; i++) {
			const h = opts.minH + rand() * (opts.maxH - opts.minH);
			const px = cx + (rand() - 0.5) * opts.spread;
			const pz = cz + (rand() - 0.5) * opts.spread * 0.7;
			const yaw = rand() * Math.PI;
			const wx = Math.cos(yaw);
			const wz = Math.sin(yaw);
			const lean = (rand() - 0.5) * 0.42 * h;
			const leanZ = (rand() - 0.5) * 0.24 * h;
			const bend = (rand() - 0.5) * 0.16 * h;
			const shade = 0.75 + rand() * 0.55;
			const w0 = 0.011 + rand() * 0.013;
			const steps = 3;
			let prevL: [number, number, number] | null = null;
			let prevR: [number, number, number] | null = null;
			let prevC: Triple = bladeBase;
			let prevY = cy;
			for (let s = 0; s <= steps; s++) {
				const t = s / steps;
				const cxP = px + lean * t + bend * t * t;
				const czP = pz + leanZ * t + bend * t * t;
				const py = cy + h * t * (0.96 + 0.04 * t);
				const half = w0 * (1 - t * 0.9);
				const tone = mix3(bladeBase, bladeTip, Math.pow(t, 1.25));
				const c = scale3(tone, shade);
				const L: [number, number, number] = [cxP + wx * half, py, czP + wz * half];
				const R: [number, number, number] = [cxP - wx * half, py, czP - wz * half];
				if (prevL && prevR) {
					push(prevL[0], prevY, prevL[2], prevC);
					push(R[0], py, R[2], c);
					push(L[0], py, L[2], c);
					push(prevL[0], prevY, prevL[2], prevC);
					push(prevR[0], prevY, prevR[2], prevC);
					push(R[0], py, R[2], c);
				}
				prevL = L;
				prevR = R;
				prevC = c;
				prevY = py;
			}
			// Occasional cattail: brown seed head riding the top of a stiff stem.
			if (rand() < 0.24) {
				const hh = h * (0.72 + rand() * 0.16);
				const stemC = scale3(mix3(bladeBase, bladeTip, 0.5), shade);
				const sx = px + lean * 0.95;
				const sz = pz + leanZ * 0.95;
				// Thin stem.
				const sw = 0.007;
				push(sx - sw, cy, sz, stemC);
				push(sx + sw, cy + hh + 0.16, sz, stemC);
				push(sx + sw, cy, sz, stemC);
				push(sx - sw, cy, sz, stemC);
				push(sx - sw, cy + hh + 0.16, sz, stemC);
				push(sx + sw, cy + hh + 0.16, sz, stemC);
				// Seed head: small tapered prism.
				const hw = 0.022 + rand() * 0.012;
				const hh2 = 0.14 + rand() * 0.06;
				const sidesN = 4;
				const baseC = scale3(headDark, shade);
				const tipC = scale3(headLit, shade);
				for (let q = 0; q < sidesN; q++) {
					const a = (q / sidesN) * Math.PI * 2;
					const b = ((q + 1) / sidesN) * Math.PI * 2;
					const ax = sx + Math.cos(a) * hw;
					const az = sz + Math.sin(a) * hw;
					const bx = sx + Math.cos(b) * hw;
					const bz = sz + Math.sin(b) * hw;
					push(ax, cy + hh, az, baseC);
					push(bx, cy + hh, bz, baseC);
					push(bx, cy + hh + hh2 * 0.82, bz, tipC);
					push(ax, cy + hh, az, baseC);
					push(bx, cy + hh + hh2 * 0.82, bz, tipC);
					push(ax, cy + hh + hh2 * 0.82, az, tipC);
					push(ax, cy + hh + hh2 * 0.82, az, tipC);
					push(bx, cy + hh + hh2 * 0.82, bz, tipC);
					push(sx, cy + hh + hh2, sz, tipC);
				}
			}
		}
	}
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
	const mesh = new THREE.Mesh(
		geo,
		new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide })
	);
	parent.add(mesh);
	return mesh;
}

export function addMotes(
	parent: THREE.Object3D,
	opts: {
		cx: number;
		cy: number;
		cz: number;
		rx: number;
		ry: number;
		rz: number;
		count: number;
		color?: THREE.Color;
		seed?: number;
		dpr?: number;
		size?: number;
	}
) {
	const rand = prng(opts.seed ?? 13);
	const pos = new Float32Array(opts.count * 3);
	const phase = new Float32Array(opts.count);
	const drift = new Float32Array(opts.count);
	for (let i = 0; i < opts.count; i++) {
		pos[i * 3] = opts.cx + (rand() - 0.5) * opts.rx;
		pos[i * 3 + 1] = opts.cy + (rand() - 0.5) * opts.ry;
		pos[i * 3 + 2] = opts.cz + (rand() - 0.5) * opts.rz;
		phase[i] = rand() * Math.PI * 2;
		drift[i] = 0.15 + rand() * 0.5;
	}
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
	geo.setAttribute('aDrift', new THREE.BufferAttribute(drift, 1));
	const uniforms = {
		uTime: { value: 0 },
		uDpr: { value: opts.dpr ?? 1 },
		uColor: { value: opts.color ?? hdr(1.1, 0.62, 0.26) },
		uSize: { value: opts.size ?? 0.9 }
	};
	const points = new THREE.Points(
		geo,
		new THREE.ShaderMaterial({
			uniforms,
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			vertexShader: /* glsl */ `
				uniform float uTime;
				uniform float uDpr;
				uniform float uSize;
				attribute float aPhase;
				attribute float aDrift;
				void main() {
					vec3 p = position;
					p.x += sin(uTime * 0.45 + aPhase * 2.0) * aDrift;
					p.y += sin(uTime * 0.62 + aPhase * 3.4) * aDrift * 0.6;
					p.z += cos(uTime * 0.38 + aPhase * 1.7) * aDrift * 0.7;
					vec4 mv = modelViewMatrix * vec4(p, 1.0);
					gl_Position = projectionMatrix * mv;
					float pulse = 0.55 + 0.45 * sin(uTime * 1.8 + aPhase * 4.0);
					gl_PointSize = clamp(uSize * uDpr * (0.6 + 0.5 * pulse) * (110.0 / max(-mv.z, 1.0)), 0.0, 11.0);
				}
			`,
			fragmentShader: /* glsl */ `
				uniform vec3 uColor;
				void main() {
					float d = length(gl_PointCoord - 0.5);
					float a = smoothstep(0.5, 0.05, d);
					gl_FragColor = vec4(uColor * a, a);
				}
			`
		})
	);
	points.frustumCulled = false;
	parent.add(points);
	return { points, uniforms };
}

/* ── DOM plane helpers ───────────────────────────────────────────── */

/** Soft contact-shadow decal on a floor/deck/ground plane. */
export function addGroundShadow(
	parent: THREE.Object3D,
	w: number,
	d: number,
	x: number,
	y: number,
	z: number,
	opacity = 0.55,
	rotY = 0
) {
	const mesh = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		new THREE.MeshBasicMaterial({
			map: softShadow(),
			color: 0x000000,
			transparent: true,
			opacity,
			depthWrite: false
		})
	);
	mesh.rotation.x = -Math.PI / 2;
	mesh.rotation.z = rotY;
	mesh.scale.set(w, d, 1);
	mesh.position.set(x, y, z);
	mesh.renderOrder = 1;
	parent.add(mesh);
	return mesh;
}

/** Soft shadow plane that sits behind a paper/board plane. */
export function makePlaneShadow() {
	const mesh = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		new THREE.MeshBasicMaterial({
			map: softShadow(),
			color: 0x000000,
			transparent: true,
			opacity: 0.62,
			depthWrite: false
		})
	);
	return mesh;
}

/** Portrait framing: park the camera on the plane normal and fit the plane in view. */
export function fitPlaneCamera(
	planeGroup: THREE.Group,
	W: number,
	H: number,
	aspect: number,
	fov = 32
) {
	const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov / 2));
	const coverW = 0.9;
	const coverH = 0.7;
	const distW = W / 2 / (coverW * tanHalf * aspect);
	const distH = H / 2 / (coverH * tanHalf);
	const dist = Math.max(distW, distH) + 0.3;
	planeGroup.updateWorldMatrix(true, false);
	const center = new THREE.Vector3().setFromMatrixPosition(planeGroup.matrixWorld);
	const normal = new THREE.Vector3(0, 0, 1).transformDirection(planeGroup.matrixWorld);
	const up = new THREE.Vector3(0, 1, 0).transformDirection(planeGroup.matrixWorld);
	const pos = center.clone().addScaledVector(normal, dist).addScaledVector(up, 0.05);
	return { pos, target: center.clone(), fov };
}

/* ── Tall screens ────────────────────────────────────────────────── */

export const isPortrait = () => innerWidth / Math.max(1, innerHeight) < 0.82;

/** A phone held sideways: wide, but with very little height. */
export const isShort = () => innerHeight <= 500 && innerWidth / Math.max(1, innerHeight) > 1.4;

/**
 * Framing for a tall screen: the camera sits square to the sheet and the sheet is placed low,
 * leaving room above it for the scene. All fractions are of the screen, measured from the top.
 */
export function portraitShot(
	planeGroup: THREE.Group,
	W: number,
	H: number,
	aspect: number,
	opts: { width: number; maxHeight: number; centre: number; centreX?: number; fov?: number }
) {
	const fov = opts.fov ?? 30;
	const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov / 2));
	const dist = Math.max(W / 2 / (opts.width * tanHalf * aspect), H / 2 / (opts.maxHeight * tanHalf));
	planeGroup.updateWorldMatrix(true, false);
	const center = new THREE.Vector3().setFromMatrixPosition(planeGroup.matrixWorld);
	const normal = new THREE.Vector3(0, 0, 1).transformDirection(planeGroup.matrixWorld);
	const up = new THREE.Vector3(0, 1, 0).transformDirection(planeGroup.matrixWorld);
	const target = center.clone().addScaledVector(up, (opts.centre - 0.5) * 2 * tanHalf * dist);
	// Pan so the sheet sits off-centre, leaving room for something beside it.
	target.x += (0.5 - (opts.centreX ?? 0.5)) * 2 * tanHalf * aspect * dist;
	const pos = target.clone().addScaledVector(normal, dist);

	const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 100);
	cam.position.copy(pos);
	cam.lookAt(target);
	cam.updateMatrixWorld(true);

	return {
		pose: { pos, target, fov },
		/** Where the top edge of the sheet lands on screen. */
		sheetTop: opts.centre - H / 2 / (2 * tanHalf * dist),
		/** The world point seen at screen position (x, y) on the upright plane at depth z. */
		at(x: number, y: number, z: number) {
			const dir = new THREE.Vector3(x * 2 - 1, 1 - y * 2, 0.5).unproject(cam).sub(cam.position);
			return cam.position.clone().addScaledVector(dir, (z - cam.position.z) / dir.z);
		}
	};
}

/**
 * Sizes and places an object (given its local bounds) in the free space above the sheet.
 */
export function fitAbove(
	object: THREE.Object3D,
	shot: ReturnType<typeof portraitShot>,
	z: number,
	bounds: { top: number; bottom: number; width: number }
) {
	const high = shot.at(0.5, 0.05, z).y;
	const low = shot.at(0.5, shot.sheetTop - 0.012, z).y;
	const span = shot.at(0.94, 0.5, z).x - shot.at(0.06, 0.5, z).x;
	const height = bounds.top - bounds.bottom;
	const scale = Math.max(0.3, Math.min(1, (high - low) / height, span / bounds.width));
	object.scale.setScalar(scale);
	object.position.set(
		shot.at(0.5, 0.5, z).x,
		low - bounds.bottom * scale + Math.max(0, high - low - height * scale) * 0.3,
		z
	);
	return scale;
}

/** Held sideways there is no room to enlarge anything: the sheet is shown at its own size. */
export const sidewaysShot = (
	planeGroup: THREE.Group,
	W: number,
	H: number,
	domW: number,
	centreX: number
) =>
	portraitShot(planeGroup, W, H, innerWidth / Math.max(1, innerHeight), {
		width: domW / innerWidth,
		maxHeight: 0.68,
		centre: 0.5,
		centreX
	});

/** Stands an object beside the sheet, at screen position (x, y), scaled to the height given. */
export function fitBeside(
	object: THREE.Object3D,
	shot: ReturnType<typeof portraitShot>,
	x: number,
	y: number,
	z: number,
	height: number,
	screenHeight = 0.56
) {
	const span = shot.at(x, y - screenHeight / 2, z).y - shot.at(x, y + screenHeight / 2, z).y;
	const scale = Math.max(0.3, Math.min(1, span / height));
	object.scale.setScalar(scale);
	object.position.copy(shot.at(x, y, z));
	return scale;
}
