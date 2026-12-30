import * as THREE from 'three';
import {
	addBox,
	addCyl,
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
	makeWindow
} from './kit';
import { surfaceMaterial } from './procedural';
import type { CameraPose, PlaceSet } from './types';

/**
 * "Cabin Window" — the cabin sits on the right like the lake home view, with
 * the open lake, moon and far conifers on the left. The warm front window,
 * wall lantern and firewood hold the right quarter, the pinned field note
 * hangs between the lake corner and the window. Human-scale: 0.6 m window
 * pane, 0.78 m wall chart.
 */
const SHEET_X = 0.32;
const FRAMING = { width: 0.84, maxHeight: 0.5, centre: 0.62 };

export function buildHelmy(dpr = 1): PlaceSet {
	const scene = new THREE.Scene();
	const fogColor = new THREE.Color(0x050b16);
	scene.fog = new THREE.FogExp2(0x050b16, 0.0135);

	const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 420);

	// Moon sits high in the left quarter of the frame, over the far shore clearing.
	const moonDir = new THREE.Vector3(-0.28, 0.174, -0.944).normalize();
	const sky = addSky(scene, { moonDir, seed: 21, dpr });
	const water = createWater({
		moonDir,
		fogColor,
		fogDensity: 0.0135,
		y: 0,
		textureWidth: 1024,
		textureHeight: 512,
		reflect: 0.72,
		waveScale: 1.35
	});
	scene.add(water.mesh);

	const warm = hdr(1.85, 0.95, 0.34);
	water.setLamp(0, 1.22, 1.84, 0.7, warm, 0.78);
	water.setLamp(1, 1.64, 2.06, 0.3, warm, 0.55);

	/* Lights */
	scene.add(new THREE.HemisphereLight(0x2c4470, 0x120e0a, 0.28));
	const moonLight = new THREE.DirectionalLight(0x9fb6e6, 0.6);
	moonLight.position.copy(moonDir).multiplyScalar(30);
	scene.add(moonLight);
	// Faint cool bounce off the lake so the log wall keeps some form away from the window.
	const lakeBounce = new THREE.DirectionalLight(0x6d87b6, 0.2);
	lakeBounce.position.set(-6, 4, -5);
	scene.add(lakeBounce);
	// Soft sky fill from the viewer's side keeps the timber grain readable across the wall.
	const wallFill = new THREE.DirectionalLight(0x8aa0cc, 0.28);
	wallFill.position.set(-5, 6, 5);
	scene.add(wallFill);
	wallFill.userData.key = true;

	const windowLight = new THREE.PointLight(0xffb15e, 1.15, 7, 2);
	windowLight.position.set(1.22, 1.86, 0.8);
	scene.add(windowLight);
	windowLight.userData.key = true;

	// Barely-there warm bounce onto the paper so it sits in the glow.
	const noteFill = new THREE.PointLight(0xffbf7a, 0.26, 4, 2);
	noteFill.position.set(0.1, 2.02, 1.15);
	scene.add(noteFill);

	/* Shore under the cabin */
	addBox(scene, 4.4, 0.34, 2.2, 0x2f261e, 1.15, 0.2, -0.25, {
		roughness: 0.96,
		surface: 'ground',
		uv: [3, 2]
	});
	// Stone footing just proud of the waterline.
	addBox(scene, 3.5, 0.4, 0.5, 0x2a2e37, 1.15, 0.26, 0.16, {
		roughness: 0.95,
		surface: 'stone',
		uv: [3, 1]
	});
	addRocks(scene, {
		count: 30,
		cx: 1.0,
		cz: 0.42,
		spreadX: 3.5,
		spreadZ: 0.34,
		minR: 0.09,
		maxR: 0.24,
		y: 0.08,
		color: 0x2a2f3a,
		seed: 4,
		flatten: 0.56
	});
	addRocks(scene, {
		count: 8,
		cx: -0.72,
		cz: 0.42,
		spreadX: 0.9,
		spreadZ: 0.3,
		minR: 0.08,
		maxR: 0.2,
		y: 0.03,
		color: 0x262b35,
		seed: 14,
		flatten: 0.5
	});
	addGroundShadow(scene, 3.4, 1.1, 0.95, 0.14, 0.5, 0.38);

	/* Log wall, beginning at x = -0.56 where the lake opens up on the left */
	const wallX0 = -0.56;
	const wallX1 = 2.55;
	const wallCX = (wallX0 + wallX1) / 2;
	addBox(scene, wallX1 - wallX0, 3.5, 0.08, 0x090604, wallCX, 2.05, -0.12, {
		surface: 'wood'
	});
	addLogWall(scene, {
		x0: wallX0,
		x1: wallX1,
		rows: 13,
		radius: 0.115,
		spacing: 0.225,
		yStart: 0.46,
		z: -0.06,
		palette: [0x4a2a17, 0x3f2212, 0x54301c, 0x35200f],
		seed: 11
	});
	// Corner board + end grain.
	addBox(scene, 0.13, 3.5, 0.27, 0x28160c, -0.585, 2.05, -0.04, {
		surface: 'wood',
		uv: [1, 4]
	});
	const logEndMat = surfaceMaterial('bark', { color: 0x5c3d24, roughness: 0.92 });
	for (let i = 0; i < 13; i += 2) {
		const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.094, 0.05, 10), logEndMat);
		cap.rotation.z = Math.PI / 2;
		cap.position.set(-0.665, 0.46 + i * 0.225, -0.06);
		scene.add(cap);
	}

	// Firewood stacked end-out under the right of the window (reads in the lower-right).
	{
		const barkMat = surfaceMaterial('bark', { color: 0x332314, roughness: 0.92 });
		const cutMat = surfaceMaterial('wood', { color: 0x765a38, roughness: 0.92 });
		const fwRand = (n: number) => {
			const v = Math.sin(n * 78.233 + 1.7) * 43758.5453;
			return v - Math.floor(v);
		};
		let n = 0;
		for (let row = 0; row < 5; row++) {
			for (let col = 0; col < 4 - (row % 2); col++) {
				n++;
				const r = 0.05 + fwRand(n) * 0.014;
				const log = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.34, 9), barkMat);
				log.rotation.x = Math.PI / 2;
				log.position.set(
					1.68 - col * 0.108 - (row % 2) * 0.054 - (fwRand(n + 9) - 0.5) * 0.02,
					0.835 + row * 0.098,
					0.19 + (fwRand(n + 4) - 0.5) * 0.03
				);
				scene.add(log);
				const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.86, 9), cutMat);
				face.position.set(log.position.x, log.position.y, log.position.z + 0.172);
				scene.add(face);
			}
		}
	}
	// Low sea chest under the note: anchors the lower wall and catches the window spill.
	{
		const cx = -0.05;
		const cz = 0.34;
		addBox(scene, 0.94, 0.56, 0.36, 0x4a3120, cx, 0.84, cz, {
			surface: 'wood',
			uv: [1.4, 1],
			roughness: 0.82
		});
		addBox(scene, 0.98, 0.055, 0.4, 0x573b26, cx, 1.118, cz, {
			surface: 'wood',
			uv: [1.4, 1],
			roughness: 0.78
		});
		for (const sx of [-0.31, 0.31]) {
			addBox(scene, 0.052, 0.58, 0.012, 0x1c1814, cx + sx, 0.84, cz + 0.184, {
				roughness: 0.55,
				metalness: 0.3
			});
			addBox(scene, 0.03, 0.06, 0.012, 0x1c1814, cx + sx, 1.118, cz + 0.203, {
				roughness: 0.55,
				metalness: 0.3
			});
		}
		addBox(scene, 0.075, 0.09, 0.022, 0x9a7440, cx, 1.05, cz + 0.192, {
			roughness: 0.42,
			metalness: 0.55
		});
		// Folded wool blanket with a warm stripe.
		addBox(scene, 0.34, 0.062, 0.26, 0x355160, cx + 0.22, 1.177, cz + 0.01, {
			roughness: 0.97,
			rotY: -0.08
		});
		addBox(scene, 0.342, 0.018, 0.262, 0x9a6a45, cx + 0.22, 1.213, cz + 0.008, {
			roughness: 0.95,
			rotY: -0.08
		});
		// Two leather-bound books on the other end of the lid.
		addBox(scene, 0.22, 0.036, 0.16, 0x6b2f25, cx - 0.27, 1.165, cz, {
			rotY: 0.14,
			roughness: 0.85
		});
		addBox(scene, 0.2, 0.03, 0.145, 0x2f4b43, cx - 0.28, 1.198, cz - 0.01, {
			rotY: 0.06,
			roughness: 0.85
		});
	}

	// Stone footing strip at wall base (covers the log/pier join).
	addRocks(scene, {
		count: 12,
		cx: 0.4,
		cz: 0.12,
		spreadX: 3.6,
		spreadZ: 0.16,
		minR: 0.1,
		maxR: 0.2,
		y: 0.26,
		color: 0x2c313b,
		seed: 24,
		flatten: 0.7
	});

	/* Window assembly: 0.6 m pane, narrow shutters, sill at ~1.25 m */
	const winW = 0.6;
	const winH = 0.78;
	const winX = 1.22;
	const winY = 1.72;
	const windowGroup = makeWindow({
		w: winW,
		h: winH,
		seed: 3,
		frameWidth: 0.075,
		shutterScale: 0.26
	});
	windowGroup.position.set(winX, winY, 0.04);
	scene.add(windowGroup);

	// Sill props: enamel mug, two stacked books, terracotta herb pot.
	const sillTop = -winH / 2 - 0.075;
	const mugMat = new THREE.MeshStandardMaterial({ color: 0xcfc2a4, roughness: 0.5, metalness: 0.05 });
	const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.11, 16), mugMat);
	mug.position.set(-0.235, sillTop + 0.055, 0.19);
	windowGroup.add(mug);
	const coffee = new THREE.Mesh(
		new THREE.CylinderGeometry(0.042, 0.042, 0.008, 14),
		new THREE.MeshStandardMaterial({ color: 0x1d0f08, roughness: 0.35 })
	);
	coffee.position.set(-0.235, sillTop + 0.108, 0.19);
	windowGroup.add(coffee);
	const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 12), mugMat);
	mugHandle.rotation.y = Math.PI / 2;
	mugHandle.position.set(-0.235 - 0.052, sillTop + 0.058, 0.19);
	windowGroup.add(mugHandle);

	addBox(windowGroup, 0.23, 0.045, 0.17, 0x7b2d24, 0.26, sillTop + 0.023, 0.19, {
		rotY: -0.14,
		roughness: 0.8,
		surface: 'wood',
		uv: 'swap'
	});
	addBox(windowGroup, 0.2, 0.038, 0.15, 0x2e4034, 0.26, sillTop + 0.065, 0.185, {
		rotY: 0.07,
		roughness: 0.8,
		surface: 'wood',
		uv: 'swap'
	});
	addCyl(windowGroup, 0.05, 0.038, 0.095, 0xa65a34, -0.02, sillTop + 0.048, 0.2, 12, 'stone');
	const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f4a26, roughness: 0.9 });
	const leafGeo = new THREE.SphereGeometry(1, 6, 4);
	const leafRand = (n: number) => {
		const v = Math.sin(n * 12.9898) * 43758.5453;
		return v - Math.floor(v);
	};
	for (let i = 0; i < 9; i++) {
		const leaf = new THREE.Mesh(leafGeo, leafMat);
		const a = -1.25 + i * 0.32;
		const len = 0.032 + leafRand(i + 2) * 0.022;
		leaf.scale.set(0.034, len, 0.022);
		leaf.position.set(
			-0.02 - Math.sin(a) * 0.05,
			sillTop + 0.115 + leafRand(i) * 0.035,
			0.2 + Math.cos(a) * 0.025
		);
		leaf.rotation.z = -a * 0.75;
		leaf.rotation.x = (leafRand(i + 5) - 0.5) * 0.6;
		windowGroup.add(leaf);
	}

	/* Wall bracket lantern right of the window */
	const ironMat = { roughness: 0.62, metalness: 0.42 };
	addBox(scene, 0.05, 0.3, 0.03, 0x171310, 1.64, 2.32, 0.085, ironMat);
	addBox(scene, 0.032, 0.032, 0.27, 0x171310, 1.64, 2.42, 0.2, ironMat);
	addBox(scene, 0.024, 0.024, 0.2, 0x171310, 1.64, 2.36, 0.17, { ...ironMat, rotX: -0.72 });
	addCyl(scene, 0.007, 0.007, 0.13, 0x171310, 1.64, 2.21, 0.32, 6);
	const lantern = makeLantern({
		intensity: 0.92,
		distance: 5.5,
		size: 0.5,
		glowSize: 1.1,
		seed: 2
	});
	if (lantern.light) lantern.light.userData.key = true;
	lantern.group.position.set(1.64, 2.0, 0.32);
	scene.add(lantern.group);

	/* Reeds at the waterline on the lake side and beside the footing */
	addReeds(scene, {
		items: [
			[1.96, 0.32, 0.03],
			[1.8, 0.14, 0.02],
			[-0.78, 0.34, 0.03],
			[-1.08, 0.2, 0.02]
		],
		count: 13,
		minH: 0.36,
		maxH: 0.82,
		spread: 0.4,
		seed: 6
	});

	/* Far shore: ridge silhouette, forest with a moon clearing, and a closer framing pine */
	addShoreline(scene, { x0: -62, x1: 26, z: -33, ridge: 2.4, seed: 31, gap: [-12, -7.5] });
	addShoreline(scene, { x0: -70, x1: 34, z: -44, ridge: 3.2, seed: 37, gap: [-16, -10] });
	addPineBand(scene, {
		x0: -30,
		x1: 0,
		z: -29,
		count: 34,
		minH: 8,
		maxH: 14.5,
		spread: 4.5,
		seed: 33,
		detail: 'near',
		tint: 1.06,
		gap: [-12, -7.5]
	});
	addPineBand(scene, {
		x0: -54,
		x1: 24,
		z: -38,
		count: 46,
		minH: 9,
		maxH: 16,
		spread: 6.5,
		seed: 35,
		detail: 'far',
		tint: 1.14,
		gap: [-15, -9]
	});
	// A small sapling on the far shore left of the moon gap softens the horizon.
	addPineBand(scene, {
		x0: -17,
		x1: -13.5,
		z: -29.5,
		count: 2,
		minH: 4.5,
		maxH: 6.5,
		spread: 1.2,
		seed: 39,
		detail: 'far',
		tint: 1.04
	});

	// A canoe pulled up across the cove, small against the far shore.
	const canoe = new THREE.Group();
	const canoeMat = surfaceMaterial('wood', { color: 0x2f1f13, roughness: 0.86 });
	const hullGeo = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
	const hull = new THREE.Mesh(hullGeo, canoeMat);
	hull.scale.set(0.3, 0.22, 1.05);
	hull.position.y = 0.2;
	canoe.add(hull);
	const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 4, 16), canoeMat);
	rim.rotation.x = Math.PI / 2;
	rim.scale.set(0.3, 1.05, 1);
	rim.position.y = 0.2;
	canoe.add(rim);
	canoe.position.set(-6.6, 0.02, -24);
	canoe.rotation.y = -0.4;
	scene.add(canoe);

	addMist(scene, {
		items: [
			[-9, 0.9, -23, 26, 3.0],
			[-17, 0.8, -32, 30, 4.0]
		],
		opacity: 0.16
	});

	const motes = addMotes(scene, {
		cx: 1.1,
		cy: 1.86,
		cz: 0.95,
		rx: 2.3,
		ry: 1.5,
		rz: 1.1,
		count: 11,
		seed: 5,
		dpr,
		size: 0.72
	});

	/* DOM plane: the field chart pinned to the wall between lake corner and window */
	const planeGroup = new THREE.Group();
	planeGroup.position.set(0.0, 1.66, 0.14);
	planeGroup.rotation.set(-0.012, -0.02, 0.014);
	scene.add(planeGroup);

	const planeShadow = makePlaneShadow();
	planeGroup.add(planeShadow);
	const paperEdge = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		surfaceMaterial('paper', { color: 0x8a7f6b, roughness: 0.95 })
	);
	const paperBacking = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		surfaceMaterial('paper', { color: 0xd2c6ae, roughness: 0.92 })
	);
	paperEdge.position.z = -0.018;
	paperBacking.position.z = -0.009;
	// The sheet itself is drawn in the DOM with its own paper texture and ragged edge.
	paperEdge.visible = paperBacking.visible = false;
	planeGroup.add(paperEdge, paperBacking);

	const baseW = 0.78;
	let W = baseW;
	let H = baseW * 0.76;

	let sheetPx = 385;
	const layout = (domW: number, domH: number) => {
		sheetPx = domW;
		W = baseW;
		H = baseW * (domH / domW);
		paperBacking.scale.set(W + 0.024, H + 0.02, 1);
		paperEdge.scale.set(W + 0.04, H + 0.034, 1);
		planeShadow.scale.set(W + 0.2, H + 0.18, 1);
		planeShadow.position.set(-0.015, -0.02, -0.025);
		planeGroup.position.set(0.0, 1.66, 0.14);

		// Tall screens have no room beside the note, so the window moves above it.
		if (isPortrait()) {
			const shot = portraitShot(planeGroup, W, H, innerWidth / innerHeight, FRAMING);
			const scale = fitAbove(windowGroup, shot, 0.04, { top: 0.5, bottom: -0.52, width: 1.05 });
			windowLight.position.set(windowGroup.position.x, windowGroup.position.y + 0.14 * scale, 0.8);
		} else if (isShort()) {
			const shot = sidewaysShot(planeGroup, W, H, domW, SHEET_X);
			const scale = fitBeside(windowGroup, shot, 0.76, 0.48, 0.04, 1.02);
			windowLight.position.set(windowGroup.position.x, windowGroup.position.y + 0.14 * scale, 0.8);
		} else {
			windowGroup.scale.setScalar(1);
			windowGroup.position.set(winX, winY, 0.04);
			windowLight.position.set(1.22, 1.86, 0.8);
		}
	};
	layout(385, 290);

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
		bloom: { strength: 0.28, radius: 0.55, threshold: 0.82 },
		exposure: 0.02,
		warmth: 1.05,
		pose(aspect: number): CameraPose {
			if (isShort()) return sidewaysShot(planeGroup, W, H, sheetPx, SHEET_X).pose;
			if (aspect < 0.82) return portraitShot(planeGroup, W, H, aspect, FRAMING).pose;
			return {
				pos: new THREE.Vector3(-0.06, 1.67, 3.02),
				target: new THREE.Vector3(0.24, 1.69, 0.0),
				fov: 34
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
			windowLight.intensity = 1.15 * (0.95 + 0.05 * Math.sin(time * 1.7) + 0.025 * Math.sin(time * 4.3));
		}
	};
}
