import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createBakeEffects, createNightEnvironment, prepareShadows } from './bakefx';
import { createGradePass } from './grade';
import type { PlaceSet } from './types';

/**
 * Freeze what doesn't move, the same way the lake view does.
 *
 * bake()  once per place and screen size: the whole scene with its water reflection,
 *         the bloom, then everything static into a colour + depth cache.
 * draw()  every frame: the cache is copied back (depth included), only the water,
 *         the see-through effects and anything marked `userData.live` are drawn over
 *         it, and one grade pass puts it on screen.
 */

const CACHE_LAYER = 0;
const LIVE_LAYER = 1;
const LAMP_BOOST = 1.8;

interface Split {
	live: THREE.Object3D[];
	water: Reflector[];
	reflect: Reflector['onBeforeRender'][];
	backdrop: THREE.Mesh;
}

const backdropMaterial = () =>
	new THREE.ShaderMaterial({
		uniforms: { tColor: { value: null }, tDepth: { value: null } },
		depthTest: true,
		depthFunc: THREE.AlwaysDepth,
		depthWrite: true,
		vertexShader: /* glsl */ `
			varying vec2 vUv;
			void main() {
				vUv = uv;
				gl_Position = vec4(position.xy, 0.0, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			precision highp float;
			uniform sampler2D tColor;
			uniform highp sampler2D tDepth;
			varying vec2 vUv;
			void main() {
				gl_FragColor = texture2D(tColor, vUv);
				gl_FragDepth = texture2D(tDepth, vUv).x;
			}
		`
	});

export function createFrozenRenderer(renderer: THREE.WebGLRenderer, lowPower: boolean) {
	const samples = lowPower ? 2 : 4;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	renderer.shadowMap.autoUpdate = false;
	const environment = createNightEnvironment(renderer);
	const fx = createBakeEffects(lowPower ? 10 : 24);

	const target = (opts: THREE.RenderTargetOptions = {}) =>
		new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, ...opts });

	const cache = target({ samples, depthTexture: new THREE.DepthTexture(1, 1) });
	const frame = target({ samples });
	const scratch = target({ samples });

	const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.55, 0.85);
	const grade = createGradePass();
	const quad = new FullScreenQuad(grade.material);

	const backMat = backdropMaterial();
	backMat.uniforms.tColor.value = fx.lit.texture;
	backMat.uniforms.tDepth.value = cache.depthTexture;
	const backGeo = new THREE.PlaneGeometry(2, 2);

	const splits = new WeakMap<PlaceSet, Split>();
	const size = new THREE.Vector2();

	const split = (set: PlaceSet) => {
		let s = splits.get(set);
		if (s) return s;

		const backdrop = new THREE.Mesh(backGeo, backMat);
		backdrop.frustumCulled = false;
		backdrop.renderOrder = -1000;
		backdrop.layers.set(LIVE_LAYER);

		s = { live: [], water: [], reflect: [], backdrop };

		const visit = (obj: THREE.Object3D, inherited: boolean) => {
			const moving = inherited || obj.userData.live === true;
			if (obj instanceof THREE.Light) obj.layers.enable(LIVE_LAYER);
			const mesh = obj as THREE.Mesh;
			if (mesh.material) {
				const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
				if (obj instanceof Reflector) {
					s!.water.push(obj);
					s!.reflect.push(obj.onBeforeRender);
					s!.live.push(obj);
				} else if (moving || materials.some((m) => m.transparent)) {
					s!.live.push(obj);
				}
			}
			obj.children.forEach((child) => visit(child, moving));
		};
		visit(set.scene, false);

		prepareShadows(set.scene, lowPower ? 512 : 1024);
		set.scene.environment = environment;
		set.scene.add(backdrop);
		splits.set(set, s);
		return s;
	};

	return {
		/** Match the canvas. `bake()` must follow. */
		setSize() {
			renderer.getDrawingBufferSize(size);
			cache.setSize(size.x, size.y);
			frame.setSize(size.x, size.y);
			scratch.setSize(size.x, size.y);
			bloom.setSize(size.x, size.y);
			fx.setSize(size.x, size.y);
		},

		bake(set: PlaceSet) {
			const s = split(set);
			const cam = set.camera;

			// 1. Everything, with a fresh reflection: the source for the glow.
			s.backdrop.visible = false;
			s.live.forEach((o) => o.layers.set(CACHE_LAYER));
			s.water.forEach((w, i) => (w.onBeforeRender = s.reflect[i]));
			cam.layers.set(CACHE_LAYER);
			// The warm lamps carry the shaped light, so they burn brighter here; the night stays dark.
			const lamps: THREE.PointLight[] = [];
			set.scene.traverse((o) => {
				if ((o as THREE.PointLight).isPointLight && o.userData.key) lamps.push(o as THREE.PointLight);
			});
			lamps.forEach((l) => (l.intensity *= LAMP_BOOST));
			renderer.shadowMap.needsUpdate = true;
			renderer.setRenderTarget(scratch);
			renderer.render(set.scene, cam);

			bloom.strength = set.bloom.strength;
			bloom.radius = set.bloom.radius;
			bloom.threshold = set.bloom.threshold;
			bloom.render(renderer, frame, scratch, 0, false);

			// 2. The reflection stays as it is from here on; only the ripples move over it.
			s.water.forEach((w) => (w.onBeforeRender = () => {}));

			// 3. Static world only, colour and depth.
			s.live.forEach((o) => o.layers.set(LIVE_LAYER));
			renderer.setRenderTarget(cache);
			renderer.render(set.scene, cam);
			// 4. Occlusion and haze from that depth.
			fx.run(renderer, cache, set.scene, cam);
			s.backdrop.visible = true;
			lamps.forEach((l) => (l.intensity /= LAMP_BOOST));
		},

		draw(set: PlaceSet, time: number) {
			const cam = set.camera;
			cam.layers.set(LIVE_LAYER);
			renderer.setRenderTarget(frame);
			renderer.render(set.scene, cam);
			cam.layers.set(CACHE_LAYER);

			const u = grade.material.uniforms;
			u.tDiffuse.value = frame.texture;
			u.tBloom.value = bloom.renderTargetsHorizontal[0].texture;
			u.tHaze.value = fx.haze.texture;
			u.uTime.value = time;
			u.uExposure.value = set.exposure ?? 0;
			u.uWarmth.value = set.warmth ?? 1;
			renderer.setRenderTarget(null);
			quad.render(renderer);
		}
	};
}
