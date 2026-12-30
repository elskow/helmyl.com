import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
	type LanternHandles,
	addBox,
	addCyl,
	addGlowSprite,
	addGroundShadow,
	addLogWall,
	addMist,
	addMotes,
	addPineBand,
	addReeds,
	addRocks,
	addShoreline,
	addSky,
	createWater,
	isShort,
	portraitShot,
	sidewaysShot,
	flicker,
	hdr,
	makeLantern,
	makeWindow,
	mapUv,
	prng
} from './kit';
import { surfaceMaterial } from './procedural';
import type { CameraPose, PlaceSet } from './types';

/**
 * "Jetty Pinboard" — matching the lake home view: the plank jetty comes in from the
 * lower-left with the 1.45 m hooded cork board left of center, and the cabin sits
 * close on the right with its log corner, lit porch window, door, stone steps and
 * rocks. Lake, moored rowboat, reeds, lantern post and the moon hold the left side.
 */
const FRAMING = { width: 0.83, maxHeight: 0.62, centre: 0.54 };

export function buildWork(dpr = 1): PlaceSet {
	const scene = new THREE.Scene();
	const fogColor = new THREE.Color(0x050b16);
	scene.fog = new THREE.FogExp2(0x050b16, 0.015);

	const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 420);
	// Moon upper-left: az -17.7°, elevation 10.3°.
	const moonDir = new THREE.Vector3(-0.299, 0.179, -0.938).normalize();

	const sky = addSky(scene, { moonDir, seed: 51, dpr });
	const water = createWater({
		moonDir,
		fogColor,
		fogDensity: 0.015,
		y: 0,
		textureWidth: 1024,
		textureHeight: 512,
		reflect: 0.82,
		waveScale: 1.15
	});
	scene.add(water.mesh);

	const warm = hdr(1.85, 0.95, 0.34);
	water.setLamp(0, -1.12, 1.56, 1.35, warm, 0.72);
	water.setLamp(1, -0.52, 2.3, 0.9, warm, 0.55);
		water.setLamp(3, 0, 0, 0, warm, 0);

	/* Lights */
	scene.add(new THREE.HemisphereLight(0x2c4470, 0x120e0a, 0.28));
	const moonLight = new THREE.DirectionalLight(0x9fb6e6, 0.58);
	moonLight.position.copy(moonDir).multiplyScalar(30);
	scene.add(moonLight);
	// Cool left-front rim so the jetty planks, piles, shore rocks and board frame read in silhouette.
	const rimLight = new THREE.DirectionalLight(0x8aa0cc, 0.34);
	rimLight.position.set(-5, 6, 4);
	scene.add(rimLight);
	rimLight.userData.key = true;

	const fillLight = new THREE.PointLight(0xffbf7a, 0.28, 5, 2);
	fillLight.position.set(-0.2, 1.65, 2.2);
	scene.add(fillLight);

	// Movable props animated gently in update().
	const bobbers: { obj: THREE.Object3D; y: number; phase: number; amp: number }[] = [];

	/* ── Jetty walkway: from the foreground to the cabin steps ──
	   It runs past the right side of the notice board, which stands on its own piles
	   in the water. Nobody builds a board across the only way to the door. */
	const DECK_Y = 0.55;
	const JETTY_X = 1.24;
	const JETTY_W = 1.32;
	// How far the cabin stands behind the board. On the lake they are clearly apart.
	const CABIN_BACK = 4.4;
	const JETTY_Z0 = -1.95 - CABIN_BACK;
	const JETTY_Z1 = 4.2;
	{
		const rand = prng(29);
		const palette = [0x442c1c, 0x392414, 0x4d3220, 0x31200f, 0x422b19];
		const color = new THREE.Color();
		const geos: THREE.BufferGeometry[] = [];
		for (let z = JETTY_Z0 + 0.105; z <= JETTY_Z1; z += 0.21) {
			const plankW = JETTY_W - rand() * 0.07;
			const g = new THREE.BoxGeometry(plankW, 0.052, 0.175, 1, 1, 1);
			// Planks run along X; swap UVs so the grain follows the plank length.
			mapUv(g, 'swap');
			g.rotateY((rand() - 0.5) * 0.025);
			g.translate(
				JETTY_X + (rand() - 0.5) * 0.045,
				DECK_Y - 0.026 + rand() * 0.004,
				z
			);
			color.setHex(palette[Math.floor(rand() * palette.length)]).multiplyScalar(0.7 + rand() * 0.48);
			const n = g.attributes.position.count;
			const colors = new Float32Array(n * 3);
			for (let k = 0; k < n; k++) {
				colors[k * 3] = color.r;
				colors[k * 3 + 1] = color.g;
				colors[k * 3 + 2] = color.b;
			}
			g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
			geos.push(g.toNonIndexed());
		}
		const merged = mergeGeometries(geos);
		geos.forEach((g) => g.dispose());
		scene.add(new THREE.Mesh(merged, surfaceMaterial('wood', { vertexColors: true })));

		const jettyLen = JETTY_Z1 - JETTY_Z0;
		const jettyMid = (JETTY_Z0 + JETTY_Z1) / 2;
		// Stringers under the deck + dark underside.
		for (const sx of [JETTY_X - 0.5, JETTY_X + 0.5]) {
			addBox(scene, 0.1, 0.14, jettyLen + 0.1, 0x2a1b10, sx, DECK_Y - 0.13, jettyMid, {
				surface: 'wood',
				uv: 'swap'
			});
		}
		addBox(scene, JETTY_W - 0.12, 0.035, jettyLen, 0x070504, JETTY_X, DECK_Y - 0.075, jettyMid, {
			roughness: 0.98
		});
		// Cross-bearers + support piles standing in the water.
		const postGeo = new THREE.CylinderGeometry(0.07, 0.082, 1.9, 8);
		mapUv(postGeo, [1, 0.9]);
		const postMat = surfaceMaterial('bark', { color: 0x372416, roughness: 0.9 });
		const zs = [3.4, 1.7, 0, -1.55, -3.4, -5.1];
		for (const pz of zs) {
			addBox(scene, JETTY_W + 0.1, 0.11, 0.09, 0x261910, JETTY_X, DECK_Y - 0.185, pz, {
				surface: 'wood',
				uv: 'swap'
			});
			for (const px of [JETTY_X - 0.7, JETTY_X + 0.7]) {
				const post = new THREE.Mesh(postGeo, postMat);
				post.position.set(px, -0.26, pz);
				scene.add(post);
				// Rope wrap just above the deck line on every other pile.
				if (Math.round(pz * 2) % 2 === 0) {
					addCyl(scene, 0.082, 0.082, 0.06, 0x6e5a3e, px, DECK_Y + 0.075, pz, 8);
				}
			}
		}
	}

	// Mooring crate + rope coil on the deck beside the board.
	addBox(scene, 0.42, 0.3, 0.34, 0x4a3420, 1.62, DECK_Y + 0.15, -0.75, {
		rotY: 0.16,
		surface: 'wood',
		uv: [1, 1]
	});
	addBox(scene, 0.44, 0.035, 0.36, 0x3a2818, 1.62, DECK_Y + 0.31, -0.75, { rotY: 0.16, roughness: 0.9 });
	const coil = new THREE.Mesh(
		new THREE.TorusGeometry(0.085, 0.022, 5, 14),
		new THREE.MeshStandardMaterial({ color: 0xa08a63, roughness: 0.95 })
	);
	coil.rotation.x = Math.PI / 2;
	coil.position.set(1.6, DECK_Y + 0.345, -0.77);
	scene.add(coil);
	addGroundShadow(scene, 0.6, 0.5, 1.62, DECK_Y + 0.006, -0.75, 0.36);

	/* Low lamp post off the jetty's left edge, lantern hanging near board height */
	const nearPostX = -1.62;
	const nearPostZ = 1.35;
	addCyl(scene, 0.062, 0.085, 2.05, 0x342214, nearPostX, 0.92, nearPostZ, 10, 'wood', [1, 2]);
	addBox(scene, 0.52, 0.06, 0.075, 0x2f1f12, nearPostX + 0.24, 1.86, nearPostZ, {
		surface: 'wood',
		uv: [1, 2]
	});
	addBox(scene, 0.035, 0.035, 0.3, 0x2a1b10, nearPostX + 0.11, 1.71, nearPostZ, {
		rotZ: 0.72,
		surface: 'wood',
		uv: [1, 1]
	});
	addCyl(scene, 0.008, 0.008, 0.14, 0x171310, nearPostX + 0.5, 1.76, nearPostZ, 6);
	const nearLamp = makeLantern({ intensity: 1.18, distance: 9, size: 0.58, glowSize: 1.15, seed: 6 });
	if (nearLamp.light) nearLamp.light.userData.key = true;
	nearLamp.group.position.set(nearPostX + 0.5, 1.56, nearPostZ);
	scene.add(nearLamp.group);
	// Rope lashing at post base.
	addCyl(scene, 0.09, 0.09, 0.11, 0x6e5a3e, nearPostX, 0.72, nearPostZ, 8);

	// Hanging porch lantern by the cabin door (declared below with the house).
	let doorLamp: LanternHandles | null = null;

	/* Rowboat moored beside the jetty in the open water left of the board */
	{
		const boat = new THREE.Group();
		boat.position.set(-3.0, 0.02, -3.0);
		boat.rotation.y = 0.06;
		const hullMat = surfaceMaterial('wood', { color: 0x7c4a2b, roughness: 0.82 });
		const trimMat = surfaceMaterial('wood', { color: 0xa07a50, roughness: 0.84 });
		const hull = new THREE.Mesh(
			new THREE.SphereGeometry(1, 22, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
			hullMat
		);
		hull.scale.set(0.4, 0.25, 1.02);
		boat.add(hull);
		const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 6, 30), trimMat);
		rim.rotation.x = Math.PI / 2;
		rim.scale.set(0.4, 1.02, 0.2);
		rim.position.y = 0.02;
		boat.add(rim);
		// Two thwarts + floor boards.
		for (const tz of [-0.34, 0.28]) {
			addBox(boat, 0.68, 0.04, 0.16, 0x4f2f1b, 0, 0.0, tz, { surface: 'wood', uv: 'swap' });
		}
		addBox(boat, 0.46, 0.025, 1.25, 0x4a2c19, 0, -0.16, 0, { roughness: 0.92, surface: 'wood', uv: [1, 2] });
		// Oar resting across the gunwales.
		const oar = new THREE.Group();
		const shaft = addCyl(oar, 0.014, 0.018, 1.5, 0x5f4126, 0, 0, 0, 6, 'wood');
		shaft.rotation.z = Math.PI / 2;
		addBox(oar, 0.36, 0.015, 0.11, 0x6b492b, 0.86, 0, 0, { surface: 'wood', uv: 'swap' });
		oar.position.set(0.1, 0.07, 0.2);
		oar.rotation.y = 0.55;
		boat.add(oar);
		scene.add(boat);

		// Mooring line sagging from the gunwale across to the board's near pile.
		const curve = new THREE.CatmullRomCurve3([
			new THREE.Vector3(-2.65, 0.16, -2.42),
			new THREE.Vector3(-2.1, 0.05, -1.6),
			new THREE.Vector3(-1.55, 0.08, -0.6),
			new THREE.Vector3(-1.12, 0.42, 0.18)
		]);
		const rope = new THREE.Mesh(
			new THREE.TubeGeometry(curve, 14, 0.012, 5, false),
			new THREE.MeshStandardMaterial({ color: 0x9a8662, roughness: 0.96 })
		);
		scene.add(rope);
		boat.userData.live = true;
		bobbers.push({ obj: boat, y: boat.position.y, phase: 1.3, amp: 0.022 });
	}

	/* Reeds along the lake side of the jetty and in front of the cabin rocks */
	addReeds(scene, {
		items: [
			[-1.62, 0.45, 0.02],
			[-1.8, -0.85, 0.02],
			[-1.52, 1.9, 0.02]
		],
		count: 13,
		minH: 0.55,
		maxH: 1.05,
		spread: 0.42,
		seed: 14
	});

	/* Small buoys floating in view */
	{
		const buoyCream = new THREE.MeshStandardMaterial({ color: 0xe0d0a8, roughness: 0.6 });
		const buoyRed = new THREE.MeshStandardMaterial({ color: 0xa8462e, roughness: 0.6 });
		const floatGeo = new THREE.SphereGeometry(1, 12, 8);
		for (const [bx, bz, s, mat, tilt] of [
			[-2.35, -1.5, 0.1, buoyRed, 0.12],
			[-2.95, -3.0, 0.1, buoyCream, -0.1],
			[-3.6, -4.5, 0.1, buoyRed, 0.08]
		] as const) {
			const buoy = new THREE.Mesh(floatGeo, mat);
			buoy.scale.set(s, s * 1.05, s);
			buoy.position.set(bx, s * 0.55, bz);
			buoy.rotation.z = tilt;
			scene.add(buoy);
			addCyl(scene, 0.007, 0.007, 0.15, 0x1c1610, bx, s + 0.09, bz, 5);
			buoy.userData.live = true;
			bobbers.push({ obj: buoy, y: s * 0.55, phase: bx * 1.7 + bz, amp: 0.015 });
		}
	}

	/* ── Cabin on the right, across the water at the far end of the jetty ──────────────── */
	const house = new THREE.Group();
	house.position.z = -CABIN_BACK;
	scene.add(house);
	{

		/* Rocky shore bank joining the jetty to the cabin */
		addBox(house, 4.9, 0.62, 4.4, 0x1a1611, 2.85, 0.18, -1.3, {
			surface: 'ground',
			uv: [3, 3],
			roughness: 0.98
		});
		addBox(house, 4.15, 0.56, 2.65, 0x252932, 2.48, 0.73, -3.35, {
			surface: 'stone',
			uv: [3, 1.6],
			roughness: 0.95
		});
		addRocks(house, {
			count: 36,
			cx: 1.25,
			cz: -0.55,
			spreadX: 2.35,
			spreadZ: 2.5,
			minR: 0.18,
			maxR: 0.62,
			y: 0.06,
			color: 0x2a303b,
			seed: 88,
			flatten: 0.6
		});
		addRocks(house, {
			count: 24,
			cx: 0.95,
			cz: 0.95,
			spreadX: 1.65,
			spreadZ: 1.9,
			minR: 0.14,
			maxR: 0.45,
			y: 0.02,
			color: 0x242a34,
			seed: 92,
			flatten: 0.55
		});
		addRocks(house, {
			count: 16,
			cx: 3.05,
			cz: -1.35,
			spreadX: 1.15,
			spreadZ: 0.55,
			minR: 0.2,
			maxR: 0.52,
			y: 0.52,
			color: 0x2c323d,
			seed: 96,
			flatten: 0.62
		});

		/* Stone steps descending from the porch toward the jetty side */
		addBox(house, 1.12, 0.18, 0.54, 0x767a82, 1.2, 0.91, -1.0, {
			surface: 'stone',
			uv: [1.2, 0.6]
		});
		addBox(house, 1.08, 0.18, 0.54, 0x70747c, 1.2, 0.75, -0.64, {
			surface: 'stone',
			uv: [1.2, 0.6]
		});
		addBox(house, 1.04, 0.18, 0.54, 0x6a6e76, 1.2, 0.59, -0.28, {
			surface: 'stone',
			uv: [1.2, 0.6]
		});

		/* Porch deck slab + front fascia */
		addBox(house, 3.95, 0.14, 1.05, 0x33231a, 2.48, 0.95, -1.55, { surface: 'wood', uv: [3, 1] });
		addBox(house, 4.0, 0.13, 0.1, 0x24170f, 2.48, 0.88, -1.04, { surface: 'wood', uv: 'swap' });

		/* Cabin body + log front wall */
		addBox(house, 3.8, 2.0, 2.3, 0x2c1b10, 2.45, 2.0, -3.2, { surface: 'wood', uv: [3, 1.6] });
		addLogWall(house, {
			x0: 0.55,
			x1: 4.35,
			rows: 9,
			radius: 0.112,
			spacing: 0.225,
			yStart: 1.14,
			z: -2.06,
			palette: [0x4a2a17, 0x3f2212, 0x54301c, 0x35200f],
			seed: 77
		});

		// Stacked log ends at the cabin's near-left corner, right beside the board.
		const cornerBark = surfaceMaterial('bark', { color: 0x4e321d, roughness: 0.93 });
		const cornerCut = surfaceMaterial('wood', { color: 0xb58752, roughness: 0.86 });
		const endGeo = new THREE.CylinderGeometry(0.114, 0.118, 0.5, 14);
		endGeo.rotateX(Math.PI / 2);
		for (let i = 0; i < 9; i++) {
			const end = new THREE.Mesh(endGeo, [cornerBark, cornerCut, cornerCut]);
			end.position.set(0.53, 1.14 + i * 0.225, -1.8);
			end.rotation.z = (i % 3 - 1) * 0.02;
			house.add(end);
		}
		addBox(house, 0.16, 2.05, 0.16, 0x2a1a10, 0.53, 2.0, -1.96, { surface: 'wood', uv: [1, 2.2] });

		/* Warm multi-pane windows, dark door, flower box */
		const w1 = makeWindow({ w: 0.68, h: 0.82, seed: 73, frameWidth: 0.065, shutterScale: 0.22 });
		w1.position.set(1.28, 2.12, -2.0);
		house.add(w1);
		const w2 = makeWindow({ w: 0.68, h: 0.82, seed: 79, frameWidth: 0.065, shutterScale: 0.22 });
		w2.position.set(3.12, 2.12, -2.0);
		house.add(w2);
		addBox(house, 0.56, 1.1, 0.06, 0x321e12, 2.18, 1.59, -2.02, { surface: 'wood', uv: [0.6, 1.4] });
		addBox(house, 0.66, 0.085, 0.12, 0x1d110a, 2.18, 2.17, -1.99, { surface: 'wood', uv: 'swap' });
		const knob = new THREE.Mesh(
			new THREE.SphereGeometry(0.035, 8, 6),
			new THREE.MeshStandardMaterial({ color: 0xb08a46, roughness: 0.4, metalness: 0.5 })
		);
		knob.position.set(2.37, 1.58, -1.97);
		house.add(knob);
		// Flower box under the left window.
		addBox(house, 0.86, 0.17, 0.24, 0x33210f, 1.28, 1.5, -1.92, { surface: 'wood', uv: 'swap' });
		const leafMat = new THREE.MeshStandardMaterial({ color: 0x36532c, roughness: 0.85 });
		for (let i = 0; i < 7; i++) {
			const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.095, 7, 5), leafMat);
			leaf.position.set(0.94 + i * 0.115, 1.63 + (i % 2) * 0.035, -1.9);
			leaf.scale.set(1, 0.7 + (i % 3) * 0.14, 1);
			house.add(leaf);
		}

		/* Porch post, eave beam, rafters */
		addBox(house, 0.13, 2.12, 0.13, 0x2e1e13, 4.32, 2.08, -1.12, { surface: 'wood', uv: [1, 1.6] });
		addBox(house, 4.0, 0.14, 0.15, 0x2a1c12, 2.48, 3.16, -1.1, { surface: 'wood', uv: 'swap' });
		for (const rx of [0.75, 1.45, 2.15, 2.85, 3.55, 4.25]) {
			addBox(house, 0.075, 0.1, 1.0, 0x24170e, rx, 3.17, -1.52, { surface: 'wood', uv: 'swap' });
		}

		/* Roof slope rising back toward the ridge (top runs out of frame like the lake view) */
		const roofFront = addBox(house, 4.45, 0.11, 2.85, 0x2c313b, 2.5, 3.72, -2.45, {
			surface: 'roof',
			uv: [3, 2]
		});
		roofFront.rotation.x = 0.42;
		addBox(house, 4.5, 0.13, 0.2, 0x241a12, 2.5, 3.1, -1.06, { surface: 'wood', uv: 'swap' });
		addBox(house, 0.36, 0.9, 0.36, 0x1c1714, 3.95, 3.95, -3.15, { roughness: 0.9 });

		/* Hanging porch lantern + warm spill */
		doorLamp = makeLantern({ intensity: 1.25, distance: 8, size: 0.42, glowSize: 0.95, seed: 9 });
		doorLamp.group.position.set(2.18, 2.82, -1.42);
		house.add(doorLamp.group);
		addCyl(house, 0.01, 0.01, 0.28, 0x171310, 2.18, 3.04, -1.42, 5);
		const porchLight = new THREE.PointLight(0xffb05c, 4.6, 10, 1.7);
		porchLight.position.set(1.55, 2.45, -1.05);
		house.add(porchLight);
		porchLight.userData.key = true;
		addGlowSprite(house, 1.28, 2.12, -1.94, hdr(0.8, 0.44, 0.16), 2.1, 0.22);
		addGlowSprite(house, 3.12, 2.12, -1.94, hdr(0.8, 0.44, 0.16), 2.1, 0.22);

		/* Shore grasses between the rocks, clear of the steps */
		addReeds(house, {
			items: [
				[1.72, 0.48, 0.6],
				[2.45, 0.05, 0.62],
				[3.12, 0.72, 0.6]
			],
			count: 9,
			minH: 0.32,
			maxH: 0.62,
			spread: 0.24,
			seed: 21
		});

		/* Tall conifers directly behind the cabin */
		addPineBand(house, {
			x0: 0.25,
			x1: 5.3,
			z: -4.8,
			count: 7,
			minH: 7.5,
			maxH: 12,
			spread: 1.7,
			seed: 81,
			detail: 'near',
			tint: 0.98
		});
		addPineBand(house, {
			x0: -0.8,
			x1: 6.0,
			z: -6.4,
			count: 6,
			minH: 10,
			maxH: 14.5,
			spread: 2.2,
			seed: 83,
			detail: 'far',
			tint: 1.06
		});
	}

	/* ── Far shore forest with moon clearing ─────────────────────── */
	addShoreline(scene, { x0: -42, x1: 46, z: -38, ridge: 3.2, seed: 55, gap: [-18, -10] });
	addShoreline(scene, { x0: -54, x1: 58, z: -48, ridge: 4.4, seed: 57, gap: [-24, -14] });
	addPineBand(scene, {
		x0: -36,
		x1: 38,
		z: -37,
		count: 52,
		minH: 8,
		maxH: 13,
		spread: 5,
		seed: 56,
		detail: 'far',
		tint: 1.06,
		gap: [-18, -10]
	});
	addPineBand(scene, {
		x0: -48,
		x1: 52,
		z: -46,
		count: 54,
		minH: 10,
		maxH: 15.5,
		spread: 7,
		seed: 58,
		detail: 'far',
		tint: 1.15,
		gap: [-24, -14]
	});

	addMist(scene, {
		items: [
			[-14, 0.9, -34, 30, 3.4],
			[-6, 0.7, -18, 16, 2.0],
			[8, 0.9, -30, 26, 3.6]
		],
		opacity: 0.15
	});

	const motes = addMotes(scene, {
		cx: -0.4,
		cy: 1.7,
		cz: 0.4,
		rx: 2.0,
		ry: 1.2,
		rz: 1.2,
		count: 7,
		seed: 15,
		dpr,
		size: 0.5
	});

	/* ── Corkboard on two piles: plane group left of center, on the jetty ── */
	const planeGroup = new THREE.Group();
	planeGroup.position.set(-0.52, 1.6, 0.35);
	planeGroup.rotation.set(-0.012, 0.1, 0);
	scene.add(planeGroup);

	const woodMat = surfaceMaterial('wood', { color: 0x6e4a2e, roughness: 0.8 });
	const darkWoodMat = surfaceMaterial('bark', { color: 0x412b1c, roughness: 0.88 });
	const unitGeo = (swap: boolean, tile: [number, number]) => {
		const g = new THREE.BoxGeometry(1, 1, 1);
		if (swap) mapUv(g, 'swap', tile);
		else mapUv(g, tile);
		return g;
	};
	const frameHorizGeo = unitGeo(true, [1, 2.4]);
	const frameVertGeo = unitGeo(false, [1, 2.4]);
	const plainUnit = new THREE.BoxGeometry(1, 1, 1);
	const makePart = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
		const m = new THREE.Mesh(geo, mat);
		planeGroup.add(m);
		return m;
	};

	const backing = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		surfaceMaterial('cork', { color: 0x47321f, roughness: 0.98 })
	);
	backing.position.z = -0.022;
	planeGroup.add(backing);

	const boardBack = makePart(plainUnit, darkWoodMat);
	const frameT = makePart(frameHorizGeo, woodMat);
	const frameB = makePart(frameHorizGeo, woodMat);
	const frameL = makePart(frameVertGeo, woodMat);
	const frameR = makePart(frameVertGeo, woodMat);
	const roof = makePart(frameHorizGeo, darkWoodMat);
	roof.rotation.x = 0.26;
	const fascia = makePart(frameHorizGeo, darkWoodMat);
	const underBoard = makePart(frameHorizGeo, darkWoodMat);
	const lampHousing = makePart(frameHorizGeo, darkWoodMat);
	const lampBar = new THREE.Mesh(plainUnit, new THREE.MeshBasicMaterial({ color: hdr(0.82, 0.5, 0.24) }));
	planeGroup.add(lampBar);
	// Little iron brackets that carry the hood off the side frames.
	const bracketGeo = new THREE.BoxGeometry(1, 1, 1);
	const bracketMat = new THREE.MeshStandardMaterial({ color: 0x1c1612, roughness: 0.6, metalness: 0.35 });
	const bracketL = new THREE.Mesh(bracketGeo, bracketMat);
	const bracketR = new THREE.Mesh(bracketGeo, bracketMat);
	planeGroup.add(bracketL, bracketR);
	// Corner joinery caps.
	const capMat = new THREE.MeshStandardMaterial({ color: 0x261910, roughness: 0.75 });
	const caps = [0, 1, 2, 3].map(() => {
		const c = new THREE.Mesh(plainUnit, capMat);
		planeGroup.add(c);
		return c;
	});
	const hoodGlow = addGlowSprite(planeGroup, 0, 0, 0.42, hdr(0.95, 0.52, 0.22), 0.8, 0.2);
	hoodGlow.name = 'hood-glow';

	// Cross-beam + diagonal knee braces behind the bottom rail.
	const crossBeam = makePart(frameHorizGeo, darkWoodMat);
	const braceL = makePart(unitGeo(false, [1, 1]), darkWoodMat);
	const braceR = makePart(unitGeo(false, [1, 1]), darkWoodMat);

	// Point light under the hood.
	const hoodLight = new THREE.PointLight(0xffb15c, 1.0, 8, 2);
	scene.add(hoodLight);

	// Two timber piles standing in the water, meeting the board's lower rail.
	const postGeo = unitGeo(false, [1, 3]);
	const postMat = surfaceMaterial('bark', { color: 0x473120, roughness: 0.9 });
	const postL = new THREE.Mesh(postGeo, postMat);
	const postR = new THREE.Mesh(postGeo, postMat);
	scene.add(postL, postR);

	const baseW = 1.45;
	let W = baseW;
	let H = baseW * 0.85;

	const localToWorld = (x: number, y: number, z: number) => {
		planeGroup.updateWorldMatrix(true, false);
		return planeGroup.localToWorld(new THREE.Vector3(x, y, z));
	};

	let sheetPx = 514;
	const layout = (domW: number, domH: number) => {
		sheetPx = domW;
		W = baseW;
		H = baseW * (domH / domW);
		const frame = 0.085;

		backing.scale.set(W + 0.04, H + 0.04, 1);
		boardBack.scale.set(W + frame * 1.5, H + frame * 1.5, 0.075);
		boardBack.position.set(0, 0, -0.075);

		frameT.scale.set(W + frame * 2, frame, 0.115);
		frameT.position.set(0, H / 2 + frame / 2, -0.028);
		frameB.scale.set(W + frame * 2, frame, 0.115);
		frameB.position.set(0, -H / 2 - frame / 2, -0.028);
		frameL.scale.set(frame, H + frame, 0.115);
		frameL.position.set(-W / 2 - frame / 2, 0, -0.028);
		frameR.scale.set(frame, H + frame, 0.115);
		frameR.position.set(W / 2 + frame / 2, 0, -0.028);

		// Join caps on the frame corners.
		const cxs = [-(W / 2), W / 2, -(W / 2), W / 2];
		const cys = [H / 2, H / 2, -H / 2, -H / 2];
		caps.forEach((c, i) => {
			c.scale.set(0.15, 0.15, 0.135);
			c.position.set(cxs[i], cys[i], -0.03);
		});

		// Hood: shallow roof, fascia, underside slats and the warm strip light.
		roof.scale.set(W + 0.36, 0.045, 0.44);
		roof.position.set(0, H / 2 + 0.235, 0.12);
		fascia.scale.set(W + 0.38, 0.095, 0.055);
		fascia.position.set(0, H / 2 + 0.168, 0.285);
		underBoard.scale.set(W + 0.2, 0.035, 0.34);
		underBoard.position.set(0, H / 2 + 0.13, 0.1);
		lampHousing.scale.set(Math.min(0.8, W * 0.52), 0.072, 0.055);
		lampHousing.position.set(0, H / 2 + 0.082, 0.228);
		lampBar.scale.set(Math.min(0.72, W * 0.46), 0.032, 0.05);
		lampBar.position.set(0, H / 2 + 0.078, 0.26);
		hoodGlow.position.set(0, H / 2 + 0.075, 0.4);
		hoodGlow.scale.setScalar(Math.min(0.86, W * 0.6));
		bracketL.scale.set(0.04, 0.04, 0.3);
		bracketL.position.set(-W / 2 + 0.02, H / 2 + 0.175, 0.15);
		bracketL.rotation.x = -0.5;
		bracketR.scale.set(0.04, 0.04, 0.3);
		bracketR.position.set(W / 2 - 0.02, H / 2 + 0.175, 0.15);
		bracketR.rotation.x = -0.5;

		// Braced back frame under the bottom rail.
		crossBeam.scale.set(W * 0.7, 0.07, 0.08);
		crossBeam.position.set(0, -H / 2 - 0.19, -0.11);
		braceL.scale.set(0.06, 0.32, 0.065);
		braceL.position.set(-W * 0.33 + 0.1, -H / 2 - 0.17, -0.105);
		braceL.rotation.z = -0.72;
		braceR.scale.set(0.06, 0.32, 0.065);
		braceR.position.set(W * 0.33 - 0.1, -H / 2 - 0.17, -0.105);
		braceR.rotation.z = 0.72;

		const lampWorld = localToWorld(0, H / 2 + 0.02, 0.55);
		hoodLight.position.copy(lampWorld);
		water.setLamp(1, lampWorld.x, lampWorld.y, lampWorld.z, warm, 0.65);

		for (const [post, px] of [
			[postL, -W * 0.33],
			[postR, W * 0.33]
		] as const) {
			const top = localToWorld(px, -H / 2 - 0.05, -0.12);
			const bottom = DECK_Y - 0.02;
			post.scale.set(0.13, top.y - bottom, 0.13);
			post.position.set(top.x, (top.y + bottom) / 2, top.z);
		}
	};
	layout(514, 468);

	scene.updateMatrixWorld(true);
	if (doorLamp) water.setLamp(2, 2.18, 2.82, -1.42 - CABIN_BACK, warm, 0.5);

	return {
		scene,
		camera,
		planeGroup,
		planeWidth: baseW,
		get W() {
			return W;
		},
		get H() {
			return H;
		},
		bloom: { strength: 0.27, radius: 0.55, threshold: 0.84 },
		exposure: 0.02,
		warmth: 1.0,
		pose(aspect: number): CameraPose {
			if (isShort()) return sidewaysShot(planeGroup, W, H, sheetPx, 0.5).pose;
			if (aspect < 0.82) return portraitShot(planeGroup, W, H, aspect, FRAMING).pose;
			return {
				pos: new THREE.Vector3(-0.15, 1.68, 4.15),
				target: new THREE.Vector3(-0.06, 1.58, 0.15),
				fov: 36
			};
		},
		layout,
		resize(w: number, h: number) {
			water.resize(w * dpr * 0.72, h * dpr * 0.72);
		},
		update(time: number) {
			water.uniforms.uTime.value = time;
			sky.starUniforms.uTime.value = time;
			motes.uniforms.uTime.value = time;
			flicker(nearLamp, time);
			if (doorLamp) flicker(doorLamp, time);
			for (const b of bobbers) {
				b.obj.position.y = b.y + Math.sin(time * 0.85 + b.phase) * b.amp;
				b.obj.rotation.z = Math.sin(time * 0.6 + b.phase) * 0.025;
			}
			hoodLight.intensity = 1.0 * (0.95 + 0.05 * Math.sin(time * 1.4 + 0.4) + 0.025 * Math.sin(time * 3.9));
		}
	};
}
