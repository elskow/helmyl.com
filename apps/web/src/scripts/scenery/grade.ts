import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/**
 * Final filmic grade for the place scenes. Mirrors the lake composite: exposure →
 * ACES filmic tone map → sRGB → split-tone grade (cool shadows, warm highlights) →
 * gentle contrast, restrained saturation, warm halation around hot lamps, fine grain.
 */
const GradeShader = {
	name: 'PlaceSceneGrade',
	uniforms: {
		tDiffuse: { value: null as THREE.Texture | null },
		tBloom: { value: null as THREE.Texture | null },
		tHaze: { value: null as THREE.Texture | null },
		uTime: { value: 0 },
		uExposure: { value: 0 },
		uWarmth: { value: 1 },
		uGrain: { value: 0.016 },
		uVignette: { value: 0.52 }
	},
	vertexShader: /* glsl */ `
		varying vec2 vUv;
		void main() {
			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
		}
	`,
	fragmentShader: /* glsl */ `
		precision highp float;
		uniform sampler2D tDiffuse;
		uniform sampler2D tBloom;
		uniform sampler2D tHaze;
		uniform float uTime;
		uniform float uExposure;
		uniform float uWarmth;
		uniform float uGrain;
		uniform float uVignette;
		varying vec2 vUv;

		highp float hash(highp vec2 p) {
			return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
		}

		float ign(vec2 p) {
			return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
		}

		vec3 acesFilm(vec3 x) {
			float a = 2.51;
			float b = 0.03;
			float c = 2.43;
			float d = 0.59;
			float e = 0.14;
			return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
		}

		vec3 linearToSRGB(vec3 c) {
			c = max(c, vec3(0.0));
			vec3 lo = c * 12.92;
			vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
			return mix(lo, hi, step(vec3(0.0031308), c));
		}

		vec3 applyColorGrade(vec3 c) {
			float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
			vec3 shadowTint = vec3(0.92, 0.97, 1.09);
			vec3 highlightTint = vec3(1.04, 0.99, 0.96);
			float shMask = pow(1.0 - clamp(luma, 0.0, 1.0), 2.2);
			float hiMask = smoothstep(0.32, 0.95, luma);
			c *= mix(vec3(1.0), shadowTint, shMask * 0.44);
			c *= mix(vec3(1.0), highlightTint, hiMask * 0.25 * uWarmth);

			vec3 sCurve = c * c * (3.0 - 2.0 * c);
			c = mix(c, sCurve, 0.20);

			float maxC = max(c.r, max(c.g, c.b));
			float minC = min(c.r, min(c.g, c.b));
			float sat = maxC - minC;
			float vib = (1.0 - clamp(sat * 1.4, 0.0, 1.0)) * 0.20;
			float gLuma = dot(c, vec3(0.2126, 0.7152, 0.0722));
			c = mix(vec3(gLuma), c, 1.0 + vib);

			c = max(c - vec3(0.004, 0.004, 0.003), vec3(0.0)) * 1.02;
			return clamp(c, 0.0, 1.0);
		}

		void main() {
			vec2 centered = vUv - 0.5;
			float r2 = dot(centered, centered);
			// Very light barrel swell so the frame feels like glass, not a screenshot.
			vec2 uv = clamp(0.5 + centered * (1.0 + r2 * 0.018), 0.001, 0.999);
			vec3 col = texture2D(tDiffuse, uv).rgb + texture2D(tBloom, uv).rgb + texture2D(tHaze, uv).rgb;

			col *= exp2(0.08 + uExposure * 0.85);
			col = acesFilm(col);

			// Lens falloff before the print grade, as in the lake pass.
			float vig = pow(clamp(1.0 - r2 * 0.68, 0.0, 1.0), 1.45);
			col *= mix(1.0, vig, uVignette);

			col = linearToSRGB(col);
			col = applyColorGrade(col);

			float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
			col = mix(vec3(lum), col, 0.87);
			col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
			col *= mix(vec3(0.88, 1.0, 1.07), vec3(1.07, 1.0, 0.90), smoothstep(0.08, 0.60, lum));
			col = col * 0.992 + vec3(0.003, 0.005, 0.008);

			// Warm halation bleeding off the hottest lamps/windows.
			vec3 hot = max(col - vec3(0.66), vec3(0.0));
			col += hot * vec3(1.05, 0.32, 0.08) * 0.34 * uWarmth;

			// Fixed + animated grain; fixed component keeps stills from banding.
			float g1 = ign(gl_FragCoord.xy);
			float g2 = hash(gl_FragCoord.xy + fract(uTime * 0.31) * 47.0);
			col += (mix(g1, g2, 0.55) - 0.5) * uGrain * (1.0 - 0.55 * lum);

			gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
		}
	`
};

export interface GradeOptions {
	exposure?: number;
	warmth?: number;
	grain?: number;
	vignette?: number;
}

export const createGradePass = (opts: GradeOptions = {}) => {
	const pass = new ShaderPass(GradeShader);
	pass.material.uniforms.uExposure.value = opts.exposure ?? 0;
	pass.material.uniforms.uWarmth.value = opts.warmth ?? 1;
	pass.material.uniforms.uGrain.value = opts.grain ?? 0.016;
	pass.material.uniforms.uVignette.value = opts.vignette ?? 0.52;
	return pass;
};
