import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

/**
 * Lighting that is only affordable because the scene is frozen: it is all worked out
 * once, at bake time. Soft shadows, ambient occlusion, a little haze around the warm
 * lights, and a night-sky environment for reflections.
 *
 * Lights marked `userData.key` cast shadows; the point lights among them also glow in the haze.
 * An object marked `userData.noShadow` (a lantern around its own bulb) casts none.
 */

const HAZE_LIGHTS = 3;
const WATER_Y = 0;

export function prepareShadows(scene: THREE.Scene, mapSize: number) {
	const visit = (obj: THREE.Object3D, mute: boolean) => {
		const noCast = mute || obj.userData.noShadow === true;
		const mesh = obj as THREE.Mesh;
		if (mesh.isMesh && !(obj instanceof Reflector)) {
			const m = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
			const solid = !m.transparent && m.depthWrite;
			// Unlit materials are the glowing things; they must not block their own light.
			mesh.castShadow = solid && !noCast && !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial;
			mesh.receiveShadow = solid;
		}
		const light = obj as THREE.PointLight | THREE.DirectionalLight;
		if (light.isLight && obj.userData.key) {
			light.castShadow = true;
			const s = light.shadow;
			s.mapSize.set(mapSize, mapSize);
			s.radius = 5;
			// Never pitch black: the night sky still reaches into a shadow.
			s.intensity = 0.8;
			s.bias = -0.0006;
			s.normalBias = 0.025;
			if ((light as THREE.DirectionalLight).isDirectionalLight) {
				const cam = s.camera as THREE.OrthographicCamera;
				cam.left = cam.bottom = -9;
				cam.right = cam.top = 9;
				cam.near = 1;
				cam.far = 70;
				s.mapSize.set(mapSize * 2, mapSize * 2);
			} else {
				const cam = s.camera as THREE.PerspectiveCamera;
				cam.near = 0.08;
				cam.far = (light as THREE.PointLight).distance || 20;
			}
		}
		obj.children.forEach((child) => visit(child, noCast));
	};
	visit(scene, false);
}

/** A dim night sky with a moon and the cabin's warmth, pre-filtered for reflections. */
export function createNightEnvironment(renderer: THREE.WebGLRenderer) {
	const sky = new THREE.Scene();
	sky.add(
		new THREE.Mesh(
			new THREE.SphereGeometry(10, 48, 24),
			new THREE.ShaderMaterial({
				side: THREE.BackSide,
				vertexShader: /* glsl */ `
					varying vec3 vDir;
					void main() {
						vDir = position;
						gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
					}
				`,
				fragmentShader: /* glsl */ `
					varying vec3 vDir;
					void main() {
						vec3 d = normalize(vDir);
						vec3 col = mix(vec3(0.050, 0.095, 0.180), vec3(0.016, 0.032, 0.080), pow(max(d.y, 0.0), 0.5));
						col = mix(col, vec3(0.010, 0.008, 0.008), smoothstep(0.0, -0.25, d.y));
						col += vec3(0.9, 1.05, 1.4) * pow(max(dot(d, normalize(vec3(-0.35, 0.3, -0.89))), 0.0), 90.0);
						col += vec3(0.55, 0.27, 0.09) * pow(max(dot(d, normalize(vec3(0.7, 0.05, 0.4))), 0.0), 12.0);
						gl_FragColor = vec4(col, 1.0);
					}
				`
			})
		)
	);
	const pmrem = new THREE.PMREMGenerator(renderer);
	const env = pmrem.fromScene(sky, 0.02).texture;
	pmrem.dispose();
	return env;
}

const vertexShader = /* glsl */ `
	varying vec2 vUv;
	void main() {
		vUv = uv;
		gl_Position = vec4(position.xy, 0.0, 1.0);
	}
`;

const common = /* glsl */ `
	precision highp float;
	uniform highp sampler2D tDepth;
	uniform mat4 uProj;
	uniform mat4 uProjInv;
	varying vec2 vUv;
	vec3 viewPos(vec2 uv, float depth) {
		vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
		return p.xyz / p.w;
	}
	vec3 viewAt(vec2 uv) {
		return viewPos(uv, texture2D(tDepth, uv).x);
	}
	float hashAt(vec2 p) {
		return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
	}
`;

export function createBakeEffects(samples: number) {
	const half = () =>
		new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
	const occlusion = half();
	const haze = half();
	/** Static colour with the occlusion applied. */
	const lit = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

	const camUniforms = {
		tDepth: { value: null as THREE.Texture | null },
		uProj: { value: new THREE.Matrix4() },
		uProjInv: { value: new THREE.Matrix4() }
	};

	const aoMat = new THREE.ShaderMaterial({
		defines: { SAMPLES: samples },
		uniforms: { ...camUniforms, uTexel: { value: new THREE.Vector2() } },
		vertexShader,
		fragmentShader: /* glsl */ `
			${common}
			uniform vec2 uTexel;
			const float RADIUS = 0.34;
			void main() {
				float depth = texture2D(tDepth, vUv).x;
				if (depth >= 0.99999) { gl_FragColor = vec4(1.0); return; }
				vec3 p = viewPos(vUv, depth);
				// Surface normal from whichever neighbour is on the same surface.
				vec3 r = viewAt(vUv + vec2(uTexel.x, 0.0)) - p;
				vec3 l = p - viewAt(vUv - vec2(uTexel.x, 0.0));
				vec3 u = viewAt(vUv + vec2(0.0, uTexel.y)) - p;
				vec3 d = p - viewAt(vUv - vec2(0.0, uTexel.y));
				vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
				float reach = clamp(RADIUS * uProj[1][1] * 0.5 / -p.z, 0.004, 0.09);
				float turn = hashAt(gl_FragCoord.xy) * 6.2831853;
				float occ = 0.0;
				for (int i = 0; i < SAMPLES; i++) {
					float f = (float(i) + 0.5) / float(SAMPLES);
					float a = turn + float(i) * 2.39996323;
					vec2 off = vec2(cos(a) * uProj[0][0] / uProj[1][1], sin(a)) * reach * sqrt(f);
					vec3 v = viewAt(vUv + off) - p;
					float len = length(v);
					occ += max(dot(n, v / max(len, 1e-4)) - 0.12, 0.0) * (1.0 - smoothstep(RADIUS * 0.6, RADIUS * 1.6, len));
				}
				float ao = clamp(1.0 - occ / float(SAMPLES) * 2.6, 0.0, 1.0);
				gl_FragColor = vec4(vec3(mix(ao, 1.0, smoothstep(12.0, 24.0, -p.z))), 1.0);
			}
		`
	});

	const applyMat = new THREE.ShaderMaterial({
		uniforms: {
			...camUniforms,
			tColor: { value: null as THREE.Texture | null },
			tAo: { value: occlusion.texture },
			uAoTexel: { value: new THREE.Vector2() }
		},
		vertexShader,
		fragmentShader: /* glsl */ `
			${common}
			uniform sampler2D tColor;
			uniform sampler2D tAo;
			uniform vec2 uAoTexel;
			void main() {
				vec3 col = texture2D(tColor, vUv).rgb;
				float z = viewAt(vUv).z;
				// Blur the noisy occlusion without letting it bleed across edges.
				float sum = 0.0;
				float weight = 0.0;
				for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
					vec2 uv = vUv + (vec2(float(x), float(y)) + 0.5) * uAoTexel;
					float w = 1.0 / (0.02 + abs(viewAt(uv).z - z));
					sum += texture2D(tAo, uv).r * w;
					weight += w;
				}
				// Lit windows and lamps are light sources, so nothing darkens them.
				float ao = mix(sum / weight, 1.0, smoothstep(0.12, 0.55, dot(col, vec3(0.2126, 0.7152, 0.0722))));
				gl_FragColor = vec4(col * ao, 1.0);
			}
		`
	});

	const hazeMat = new THREE.ShaderMaterial({
		defines: { LIGHTS: HAZE_LIGHTS },
		uniforms: {
			...camUniforms,
			uCamWorld: { value: new THREE.Matrix4() },
			uLightPos: { value: Array.from({ length: HAZE_LIGHTS }, () => new THREE.Vector3()) },
			uLightColor: { value: Array.from({ length: HAZE_LIGHTS }, () => new THREE.Color()) },
			uDensity: { value: 0.002 }
		},
		vertexShader,
		fragmentShader: /* glsl */ `
			${common}
			uniform mat4 uCamWorld;
			uniform vec3 uLightPos[LIGHTS];
			uniform vec3 uLightColor[LIGHTS];
			uniform float uDensity;
			void main() {
				float depth = texture2D(tDepth, vUv).x;
				vec3 ro = uCamWorld[3].xyz;
				vec3 far = (uCamWorld * vec4(viewPos(vUv, min(depth, 0.9999)), 1.0)).xyz;
				float tMax = min(length(far - ro), 40.0);
				vec3 rd = normalize(far - ro);
				// The water is not in this depth buffer, so stop the ray at its surface.
				if (rd.y < 0.0) tMax = min(tMax, (${WATER_Y.toFixed(1)} - ro.y) / rd.y);
				vec3 sum = vec3(0.0);
				for (int i = 0; i < LIGHTS; i++) {
					// Light scattered towards the eye along the ray, solved exactly for a point light.
					vec3 q = uLightPos[i] - ro;
					float b = dot(q, rd);
					float h = sqrt(max(dot(q, q) - b * b, 0.0) + 0.09);
					float s = (atan((tMax - b) / h) - atan(-b / h)) / h;
					sum += uLightColor[i] * s * exp(-h * h * 0.55);
				}
				gl_FragColor = vec4(sum * uDensity, 1.0);
			}
		`
	});

	const quad = new FullScreenQuad(aoMat);
	const pass = (renderer: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => {
		quad.material = mat;
		renderer.setRenderTarget(to);
		quad.render(renderer);
	};
	const world = new THREE.Vector3();

	return {
		lit,
		haze,
		setSize(w: number, h: number) {
			lit.setSize(w, h);
			const hw = Math.max(1, Math.round(w / 2));
			const hh = Math.max(1, Math.round(h / 2));
			occlusion.setSize(hw, hh);
			haze.setSize(hw, hh);
			aoMat.uniforms.uTexel.value.set(1 / w, 1 / h);
			applyMat.uniforms.uAoTexel.value.set(1 / hw, 1 / hh);
		},
		run(
			renderer: THREE.WebGLRenderer,
			source: THREE.WebGLRenderTarget,
			scene: THREE.Scene,
			camera: THREE.PerspectiveCamera
		) {
			camUniforms.tDepth.value = source.depthTexture;
			camUniforms.uProj.value.copy(camera.projectionMatrix);
			camUniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
			pass(renderer, aoMat, occlusion);
			applyMat.uniforms.tColor.value = source.texture;
			pass(renderer, applyMat, lit);

			const lights: THREE.PointLight[] = [];
			scene.traverse((o) => {
				if ((o as THREE.PointLight).isPointLight && o.userData.key) lights.push(o as THREE.PointLight);
			});
			const u = hazeMat.uniforms;
			u.uCamWorld.value.copy(camera.matrixWorld);
			for (let i = 0; i < HAZE_LIGHTS; i++) {
				const light = lights[i];
				if (light) {
					(u.uLightPos.value[i] as THREE.Vector3).copy(light.getWorldPosition(world));
					(u.uLightColor.value[i] as THREE.Color).copy(light.color).multiplyScalar(light.intensity);
				} else {
					(u.uLightColor.value[i] as THREE.Color).setRGB(0, 0, 0);
				}
			}
			pass(renderer, hazeMat, haze);
		}
	};
}
