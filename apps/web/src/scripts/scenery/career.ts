import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
	addBox,
	addCyl,
	addGlowSprite,
	addGroundShadow,
	addLogWall,
	addMist,
	addMotes,
	addPineBand,
	addShoreline,
	addSky,
	createWater,
	fitAbove,
	fitBeside,
	sidewaysShot,
	isPortrait,
	isShort,
	portraitShot,
	flicker,
	hdr,
	makeLantern,
	makePlaneShadow,
	makeWindow,
	mapUv,
	prng
} from './kit';
import { surfaceMaterial } from './procedural';
import type { CameraPose, PlaceSet } from './types';

/**
 * "Porch Newspaper" — an eye-level view down the cabin's night porch: log wall with a
 * 0.72 m window and flower box on the left, a broadsheet (1.06 m wide, real newspaper
 * spread) on its tilted reading lectern center-right, oil lantern and mug on the table,
 * and the railing, moonlit lake and tall far-shore conifers on the right.
 */
const SHEET_X = 0.63;
const FRAMING = { width: 0.84, maxHeight: 0.6, centre: 0.565 };

export function buildCareer(dpr = 1): PlaceSet {
	const scene = new THREE.Scene();
	const fogColor = new THREE.Color(0x050b16);
	scene.fog = new THREE.FogExp2(0x050b16, 0.0115);

	const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 420);
	// Moon in the right strip, held in the forest clearing at az 38.2°, el 10°.
	const moonDir = new THREE.Vector3(0.609, 0.174, -0.774).normalize();

	const sky = addSky(scene, { moonDir, seed: 34, dpr });
	const water = createWater({
		moonDir,
		fogColor,
		fogDensity: 0.0115,
		y: 0,
		textureWidth: 1024,
		textureHeight: 512,
		reflect: 0.72,
		waveScale: 1.2
	});
	scene.add(water.mesh);

	const warm = hdr(1.85, 0.95, 0.34);
	water.setLamp(0, -0.12, 1.5, 0.35, warm, 0.42);
	water.setLamp(1, -1.12, 1.9, -0.9, warm, 0.42);
	water.setLamp(2, 28, 0.8, -39.5, warm, 0.38);

	/* Lights */
	scene.add(new THREE.HemisphereLight(0x2c4470, 0x120e0a, 0.3));
	const moonLight = new THREE.DirectionalLight(0x9fb6e6, 0.58);
	moonLight.position.copy(moonDir).multiplyScalar(30);
	scene.add(moonLight);
	// Cool front-right lift so the table, mug, railing and logs keep readable form.
	const rimLight = new THREE.DirectionalLight(0x8aa0cc, 0.48);
	rimLight.position.set(5, 6, 4);
	scene.add(rimLight);
	rimLight.userData.key = true;

	const windowLight = new THREE.PointLight(0xffb15e, 1.0, 8, 2);
	windowLight.position.set(-1.12, 1.94, -0.55);
	scene.add(windowLight);

	const paperFill = new THREE.PointLight(0xffc07a, 0.28, 4, 2);
	paperFill.position.set(0.4, 2.15, 1.2);
	scene.add(paperFill);

	// Warm porch spill across the stacked log wall and its corner behind the lectern.
	const wallWarm = new THREE.PointLight(0xffab5c, 2.0, 6.5, 1.7);
	wallWarm.position.set(1.0, 2.05, -0.4);
	scene.add(wallWarm);
	wallWarm.userData.key = true;

	/* Porch deck: narrow boards run toward the lake so gaps converge in perspective */
	const FLOOR_Y = 0.55;
	const DECK_X0 = -4.4;
	const DECK_X1 = 2.95;
	const DECK_Z0 = -1.65;
	const DECK_Z1 = 2.2;
	{
		const rand = prng(17);
		const palette = [0x352315, 0x2c1c0e, 0x3b2618, 0x27180d, 0x33200f];
		const color = new THREE.Color();
		const geos: THREE.BufferGeometry[] = [];
		const boardLen = DECK_Z1 - DECK_Z0;
		for (let x = DECK_X0; x < DECK_X1; x += 0.19) {
			const g = new THREE.BoxGeometry(0.17, 0.055, boardLen, 1, 1, 1);
			mapUv(g, [1, boardLen * 0.7]);
			g.translate(x + 0.085, FLOOR_Y - 0.0275, (DECK_Z0 + DECK_Z1) / 2);
			color.setHex(palette[Math.floor(rand() * palette.length)]).multiplyScalar(0.7 + rand() * 0.46);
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
		addBox(scene, DECK_X1 - DECK_X0, 0.09, boardLen, 0x080605, (DECK_X0 + DECK_X1) / 2, FLOOR_Y - 0.085, (DECK_Z0 + DECK_Z1) / 2, {
			roughness: 0.96
		});
		// Deck rim beam on the open side.
		addBox(scene, 0.09, 0.16, boardLen, 0x1e130b, DECK_X1 - 0.04, FLOOR_Y - 0.06, (DECK_Z0 + DECK_Z1) / 2, {
			surface: 'wood',
			uv: 'swap'
		});
	}

	/* Log wall spans behind the window, lectern and paper, ending in a log corner on the right just like the home view */
	const WALL_Z = -1.44;
	const WALL_X0 = -3.8;
	const WALL_X1 = 2.3;
	const WALL_CX = (WALL_X0 + WALL_X1) / 2;
	const WALL_W = WALL_X1 - WALL_X0;
	addBox(scene, WALL_W, 3.5, 0.06, 0x0a0604, WALL_CX, 2.15, WALL_Z - 0.11, { surface: 'wood', uv: [5, 1.4] });
	addLogWall(scene, {
		x0: WALL_X0,
		x1: WALL_X1,
		rows: 13,
		radius: 0.112,
		spacing: 0.225,
		yStart: 0.54,
		z: WALL_Z,
		palette: [0x4a2a17, 0x3f2212, 0x54301c, 0x35200f],
		seed: 23
	});
	// Stone footing under the logs.
	addBox(scene, WALL_W - 0.1, 0.22, 0.36, 0x282c35, WALL_CX, 0.46, WALL_Z + 0.12, {
		surface: 'stone',
		uv: [5, 1],
		roughness: 0.95
	});
	// Corner post + cap.
	addBox(scene, 0.17, 3.15, 0.17, 0x2a1a10, WALL_X1 + 0.02, 2.08, WALL_Z + 0.08, { surface: 'wood', uv: [1, 2.4] });
	addBox(scene, 0.22, 0.07, 0.22, 0x22140c, WALL_X1 + 0.02, 0.6, WALL_Z + 0.08, { surface: 'wood', uv: [1, 0.4] });
	// Protruding round log ends of the return wall at the corner, like the cabin's stacked log corner in the lake view.
	{
		const bark = surfaceMaterial('bark', { color: 0x4e321d, roughness: 0.93 });
		const cut = surfaceMaterial('wood', { color: 0xb58752, roughness: 0.86 });
		const endGeo = new THREE.CylinderGeometry(0.114, 0.118, 0.5, 14);
		endGeo.rotateX(Math.PI / 2);
		for (let i = 0; i < 13; i++) {
			const logEnd = new THREE.Mesh(endGeo, [bark, cut, cut]);
			logEnd.position.set(WALL_X1 + 0.02, 0.54 + i * 0.225, WALL_Z + 0.15);
			// Slight irregularity so the stack reads as real timber, not a machined column.
			logEnd.rotation.x = (i % 2 ? 1 : -1) * 0.012;
			logEnd.rotation.z = ((i % 3) - 1) * 0.01;
			scene.add(logEnd);
		}
	}

	/* Window (0.72 x 0.88) with sill & flower box */
	const winW = 0.72;
	const winH = 0.88;
	const winX = -1.12;
	const winY = 1.94;
	const windowGroup = makeWindow({
		w: winW,
		h: winH,
		seed: 7,
		frameWidth: 0.078,
		shutterScale: 0.27
	});
	windowGroup.position.set(winX, winY, -1.3);
	scene.add(windowGroup);

	// Flower box hung under the sill with foliage & pale blossoms.
	const boxY = -winH / 2 - 0.078 - 0.155;
	addBox(windowGroup, 0.82, 0.14, 0.2, 0x33210f, 0, boxY, 0.22, {
		surface: 'wood',
		uv: 'swap',
		roughness: 0.86
	});
	addBox(windowGroup, 0.76, 0.03, 0.16, 0x140d07, 0, boxY + 0.07, 0.22, { roughness: 0.98 });
	const leafMat = new THREE.MeshStandardMaterial({ color: 0x3a5a30, roughness: 0.9 });
	const blossomMat = new THREE.MeshStandardMaterial({ color: 0x9a8a70, roughness: 0.85 });
	const farLeafMat = new THREE.MeshStandardMaterial({ color: 0x203520, roughness: 0.92 });
	const bushGeo = new THREE.SphereGeometry(1, 7, 5);
	const fboxRand = prng(31);
	for (let i = 0; i < 16; i++) {
		const leaf = new THREE.Mesh(bushGeo, i % 3 === 0 ? farLeafMat : leafMat);
		const t = i / 15;
		const lx = -0.35 + t * 0.7 + (fboxRand() - 0.5) * 0.05;
		const lz = 0.22 + (fboxRand() - 0.5) * 0.11;
		const ly = boxY + 0.12 + fboxRand() * 0.1;
		leaf.position.set(lx, ly, lz);
		leaf.scale.set(0.045 + fboxRand() * 0.035, 0.04 + fboxRand() * 0.035, 0.04 + fboxRand() * 0.03);
		leaf.rotation.set(fboxRand() * 2, fboxRand() * 3, fboxRand());
		windowGroup.add(leaf);
	}
	for (let i = 0; i < 5; i++) {
		const bl = new THREE.Mesh(bushGeo, blossomMat);
		bl.position.set(-0.3 + i * 0.15 + (fboxRand() - 0.5) * 0.03, boxY + 0.19 + fboxRand() * 0.04, 0.24 + fboxRand() * 0.05);
		bl.scale.setScalar(0.013 + fboxRand() * 0.007);
		windowGroup.add(bl);
	}

	/* Porch reading table: 2.2 m x 1.14 m, top at 1.35 m */
	const TABLE_Y = 1.35;
	const TABLE_X = 0.88;
	const TABLE_Z = 0.15;
	addBox(scene, 2.2, 0.075, 1.14, 0x4a3120, TABLE_X, TABLE_Y - 0.0375, TABLE_Z, {
		roughness: 0.92,
		normalScale: 0.7,
		surface: 'wood',
		uv: [1.6, 3.1]
	});
	// Apron + turned legs + stretcher.
	addBox(scene, 2.05, 0.11, 0.05, 0x2c1b0f, TABLE_X, TABLE_Y - 0.13, TABLE_Z + 0.5, { surface: 'wood', uv: 'swap' });
	addBox(scene, 2.05, 0.11, 0.05, 0x2c1b0f, TABLE_X, TABLE_Y - 0.13, TABLE_Z - 0.5, { surface: 'wood', uv: 'swap' });
	addBox(scene, 0.05, 0.11, 0.96, 0x2c1b0f, TABLE_X - 1.03, TABLE_Y - 0.13, TABLE_Z, { surface: 'wood', uv: [1, 1.4] });
	addBox(scene, 0.05, 0.11, 0.96, 0x2c1b0f, TABLE_X + 1.03, TABLE_Y - 0.13, TABLE_Z, { surface: 'wood', uv: [1, 1.4] });
	for (const lx of [TABLE_X - 0.98, TABLE_X + 0.98]) {
		for (const lz of [TABLE_Z - 0.46, TABLE_Z + 0.46]) {
			const leg = addCyl(scene, 0.038, 0.03, 0.7, 0x2e1d11, lx, (FLOOR_Y + TABLE_Y - 0.075) / 2, lz, 10, 'wood');
			leg.geometry.translate(0, 0, 0);
			addBox(scene, 0.085, 0.075, 0.085, 0x2a1a0f, lx, TABLE_Y - 0.11, lz, { surface: 'wood', uv: [1, 0.4] });
			addBox(scene, 0.075, 0.06, 0.075, 0x26170d, lx, FLOOR_Y + 0.03, lz, { surface: 'wood', uv: [1, 0.4] });
		}
	}
	addBox(scene, 1.96, 0.045, 0.05, 0x281809, TABLE_X, FLOOR_Y + 0.16, TABLE_Z, { surface: 'wood', uv: 'swap' });

	// Contact shadows on the tabletop.
	addGroundShadow(scene, 1.5, 0.9, 0.56, TABLE_Y + 0.004, 0.3, 0.34);
	addGroundShadow(scene, 0.4, 0.34, -0.12, TABLE_Y + 0.004, 0.36, 0.36);

	/* Table props: enamel mug with coffee, folded newspaper stack, ink bottle + pen */
	{
		const mugMat = new THREE.MeshStandardMaterial({ color: 0xcfc2a4, roughness: 0.5, metalness: 0.05 });
		const mugX = 1.56;
		const mugZ = 0.28;
		const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.115, 16), mugMat);
		mug.position.set(mugX, TABLE_Y + 0.0575, mugZ);
		scene.add(mug);
		const coffee = new THREE.Mesh(
			new THREE.CylinderGeometry(0.044, 0.044, 0.008, 14),
			new THREE.MeshStandardMaterial({ color: 0x1b0e07, roughness: 0.3 })
		);
		coffee.position.set(mugX, TABLE_Y + 0.113, mugZ);
		scene.add(coffee);
		const handle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), mugMat);
		handle.rotation.y = Math.PI / 2;
		handle.position.set(mugX + 0.054, TABLE_Y + 0.06, mugZ);
		scene.add(handle);
		addGroundShadow(scene, 0.26, 0.22, mugX + 0.02, TABLE_Y + 0.005, mugZ + 0.01, 0.36);

		for (let i = 0; i < 3; i++) {
			addBox(
				scene,
				0.44 - i * 0.03,
				0.018,
				0.31,
				i % 2 ? 0xd6cbb6 : 0xcabfa8,
				1.58 + (i % 2) * 0.015,
				TABLE_Y + 0.009 + i * 0.02,
				-0.24,
				{
					rotY: 0.2 - i * 0.06,
					roughness: 0.95,
					surface: 'paper'
				}
			);
		}

		const glassMat = new THREE.MeshStandardMaterial({ color: 0x0e131a, roughness: 0.25, metalness: 0.25 });
		const ink = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.075, 10), glassMat);
		ink.position.set(1.16, TABLE_Y + 0.0375, 0.47);
		scene.add(ink);
		const cork = new THREE.Mesh(
			new THREE.CylinderGeometry(0.022, 0.02, 0.02, 8),
			new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.85 })
		);
		cork.position.set(1.16, TABLE_Y + 0.085, 0.47);
		scene.add(cork);
		addBox(scene, 0.19, 0.009, 0.009, 0x9a7a4c, 1.03, TABLE_Y + 0.007, 0.46, {
			rotY: 0.32,
			roughness: 0.6
		});
		addBox(scene, 0.035, 0.012, 0.012, 0x1a1410, 0.93, TABLE_Y + 0.007, 0.43, {
			rotY: 0.32,
			roughness: 0.4,
			metalness: 0.3
		});
	}

	/* Oil lantern sitting on the table, left of the broadsheet */
	const lantern = makeLantern({ intensity: 1.25, distance: 8, size: 0.5, glowSize: 1.15, seed: 4 });
	if (lantern.light) lantern.light.userData.key = true;
	lantern.group.position.set(-0.12, TABLE_Y + 0.155 * 0.5, 0.36);
	if (lantern.light) {
		// Lift the bulb to glass height and soften falloff so the pool reaches the mug without nuking the table.
		lantern.light.position.set(0, 0.07, 0.02);
		lantern.light.decay = 1.6;
		lantern.light.distance = 8.5;
	}
	scene.add(lantern.group);

	/* Railing along the open lake edge, beyond the log corner */
	const RAIL_X = 2.85;
	for (const z of [-1.38, -0.42, 0.54, 1.5]) {
		addBox(scene, 0.1, 1.02, 0.1, 0x20150e, RAIL_X, FLOOR_Y + 0.5, z, { surface: 'wood', uv: [1, 0.8] });
		addBox(scene, 0.14, 0.045, 0.14, 0x1c120c, RAIL_X, FLOOR_Y + 1.03, z, { surface: 'wood', uv: [1, 0.3] });
	}
	addBox(scene, 0.1, 0.075, 3.45, 0x2a1c12, RAIL_X, FLOOR_Y + 0.9, 0.04, { surface: 'wood', uv: 'swap' });
	addBox(scene, 0.07, 0.065, 3.45, 0x22160e, RAIL_X, FLOOR_Y + 0.2, 0.04, { surface: 'wood', uv: 'swap' });
	for (let z = -1.32; z <= 1.5; z += 0.165) {
		addBox(scene, 0.032, 0.68, 0.032, 0x25180f, RAIL_X, FLOOR_Y + 0.55, z, { surface: 'wood', uv: [1, 0.6] });
	}

	/* Far shore: tall conifers, moon clearing, small lit cabin across the water */
	addShoreline(scene, { x0: -46, x1: 64, z: -46, ridge: 3.2, seed: 41, gap: [24, 46] });
	addShoreline(scene, { x0: -56, x1: 78, z: -58, ridge: 4.2, seed: 47, gap: [30, 58] });
	addPineBand(scene, {
		x0: -36,
		x1: 40,
		z: -44,
		count: 44,
		minH: 9,
		maxH: 15.5,
		spread: 6,
		seed: 42,
		detail: 'far',
		tint: 1.06,
		gap: [24, 46]
	});
	addPineBand(scene, {
		x0: -48,
		x1: 60,
		z: -55,
		count: 46,
		minH: 11,
		maxH: 18,
		spread: 8,
		seed: 44,
		detail: 'far',
		tint: 1.14,
		gap: [30, 58]
	});
	// Low saplings in the clearing keep the moon framed without blocking it.
	addPineBand(scene, {
		x0: 29,
		x1: 44,
		z: -44,
		count: 5,
		minH: 2.4,
		maxH: 3.4,
		spread: 2,
		seed: 49,
		detail: 'far',
		tint: 1.0
	});

	// Small lit cabin on the far shore, inside the moon gap's left shoulder.
	{
		const far = new THREE.Group();
		far.position.set(28.5, 0.2, -39.5);
		addBox(far, 1.7, 1.15, 1.25, 0x0b0c0f, 0, 0.58, 0);
		const roofL = addBox(far, 1.02, 0.07, 1.45, 0x08090b, -0.46, 1.28, 0);
		roofL.rotation.z = 0.42;
		const roofR = addBox(far, 1.02, 0.07, 1.45, 0x08090b, 0.46, 1.28, 0);
		roofR.rotation.z = -0.42;
		const lit = new THREE.Mesh(
			new THREE.PlaneGeometry(0.34, 0.38),
			new THREE.MeshBasicMaterial({ color: hdr(1.45, 0.86, 0.36) })
		);
		lit.position.set(0.32, 0.68, 0.63);
		far.add(lit);
		const door = new THREE.Mesh(
			new THREE.PlaneGeometry(0.22, 0.52),
			new THREE.MeshBasicMaterial({ color: hdr(0.32, 0.18, 0.08) })
		);
		door.position.set(-0.32, 0.46, 0.63);
		far.add(door);
		addGlowSprite(far, 0.32, 0.68, 0.8, hdr(0.85, 0.45, 0.16), 1.5, 0.32);
		scene.add(far);
	}

	// A moored skiff far out in the right strip, hull catching the moon.
	{
		const skiff = new THREE.Group();
		const skiffMat = surfaceMaterial('wood', { color: 0x24180e, roughness: 0.86 });
		const hull = new THREE.Mesh(
			new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
			skiffMat
		);
		hull.scale.set(0.34, 0.2, 1.15);
		hull.position.y = 0.17;
		skiff.add(hull);
		skiff.position.set(18, 0.02, -33);
		skiff.rotation.y = 0.7;
		scene.add(skiff);
	}

	addMist(scene, {
		items: [
			[16, 0.9, -40, 44, 3.8],
			[-10, 0.9, -50, 46, 4.4]
		],
		opacity: 0.15
	});

	const motes = addMotes(scene, {
		cx: -0.2,
		cy: 1.9,
		cz: 0.5,
		rx: 3.2,
		ry: 1.5,
		rz: 2.0,
		count: 12,
		seed: 12,
		dpr,
		size: 0.68
	});

	/* DOM plane: the broadsheet on its wooden reading lectern */
	const planeGroup = new THREE.Group();
	planeGroup.position.set(0.54, 1.8, 0.5);
	planeGroup.rotation.set(-0.33, -0.1, 0);
	scene.add(planeGroup);

	const planeShadow = makePlaneShadow();
	planeGroup.add(planeShadow);
	const paperEdge = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		surfaceMaterial('paper', { color: 0x8d816c, roughness: 0.95 })
	);
	const paperBacking = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		surfaceMaterial('paper', { color: 0xd1c4ad, roughness: 0.92 })
	);
	paperEdge.position.z = -0.02;
	paperBacking.position.z = -0.01;
	// The sheet itself is drawn in the DOM with its own paper texture and ragged edge.
	paperEdge.visible = paperBacking.visible = false;
	planeGroup.add(paperEdge, paperBacking);

	const lectern = new THREE.Mesh(
		new THREE.BoxGeometry(1, 1, 1),
		surfaceMaterial('wood', { color: 0x4c321e, roughness: 0.74 })
	);
	const lip = new THREE.Mesh(
		new THREE.BoxGeometry(1, 1, 1),
		surfaceMaterial('wood', { color: 0x5a3b22, roughness: 0.7 })
	);
	const brassMat = new THREE.MeshStandardMaterial({ color: 0xb98a3e, roughness: 0.4, metalness: 0.65 });
	const clipL = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), brassMat);
	const clipR = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), brassMat);
	lectern.position.z = -0.058;
	planeGroup.add(lectern, lip, clipL, clipR);

	const baseW = 1.06;
	let W = baseW;
	let H = baseW * 0.82;

	let sheetPx = 600;
	const layout = (domW: number, domH: number) => {
		sheetPx = domW;
		W = baseW;
		H = baseW * (domH / domW);
		paperBacking.scale.set(W + 0.03, H + 0.026, 1);
		paperEdge.scale.set(W + 0.06, H + 0.05, 1);
		lectern.scale.set(W + 0.18, H + 0.16, 0.06);
		lip.scale.set(W + 0.24, 0.062, 0.15);
		lip.position.set(0, -H / 2 - 0.004, 0.055);
		clipL.scale.set(0.085, 0.065, 0.04);
		clipR.scale.set(0.085, 0.065, 0.04);
		clipL.position.set(-(W / 2 - 0.11), H / 2 + 0.04, 0.002);
		clipR.position.set(W / 2 - 0.11, H / 2 + 0.04, 0.002);
		planeShadow.scale.set(W + 0.42, H + 0.4, 1);
		planeShadow.position.set(0.04, -0.05, -0.035);

		// Tall screens have no room beside the paper, so the porch window moves above it.
		if (isPortrait()) {
			const shot = portraitShot(planeGroup, W, H, innerWidth / innerHeight, FRAMING);
			const scale = fitAbove(windowGroup, shot, -0.5, { top: 0.52, bottom: -0.72, width: 1.25 });
			windowLight.position.set(windowGroup.position.x, windowGroup.position.y, windowGroup.position.z + 0.75 * scale);
		} else if (isShort()) {
			const shot = sidewaysShot(planeGroup, W, H, domW, SHEET_X);
			const scale = fitBeside(windowGroup, shot, 0.15, 0.46, -0.5, 1.24);
			windowLight.position.set(windowGroup.position.x, windowGroup.position.y, windowGroup.position.z + 0.75 * scale);
		} else {
			windowGroup.scale.setScalar(1);
			windowGroup.position.set(winX, winY, -1.3);
			windowLight.position.set(-1.12, 1.94, -0.55);
		}
	};
	layout(600, 495);

	scene.updateMatrixWorld(true);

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
		exposure: 0,
		warmth: 1.02,
		pose(aspect: number): CameraPose {
			if (isShort()) return sidewaysShot(planeGroup, W, H, sheetPx, SHEET_X).pose;
			if (aspect < 0.82) return portraitShot(planeGroup, W, H, aspect, FRAMING).pose;
			return {
				pos: new THREE.Vector3(0, 2.12, 2.44),
				target: new THREE.Vector3(0.38, 1.91, 0.3),
				fov: 40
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
			flicker(lantern, time);
			windowLight.intensity = 1.15 * (0.95 + 0.05 * Math.sin(time * 1.6 + 0.7) + 0.025 * Math.sin(time * 4.1));
			paperFill.intensity = 0.32 * (0.96 + 0.04 * Math.sin(time * 2.1));
			wallWarm.intensity = 2.0 * (0.97 + 0.03 * Math.sin(time * 1.3 + 1.8));
		}
	};
}
