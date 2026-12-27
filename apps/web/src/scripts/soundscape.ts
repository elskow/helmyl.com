/* The valley's sound, synthesised with Web Audio: ambient music, the lake, wind, leaves,
   crickets, frogs, night birds and the cabin fire. No audio files needed. */

// To use your own track instead of the generated music, put it in public/audio/
// and set its path here, e.g. '/audio/bgm.mp3' (make sure you have the rights to it).
const BGM_URL = '';

export type View = 'home' | 'projects' | 'experience' | 'about';
type Layer = 'music' | 'wind' | 'leaves' | 'water' | 'crickets' | 'frogs' | 'birds' | 'fire';

// How loud each layer is at each place: the lake by the jetty, the forest by the shore,
// the fire up close at the cabin.
const MIX: Record<View, Record<Layer, number>> = {
	home: { music: 0.6, wind: 0.8, leaves: 0.7, water: 1, crickets: 0.9, frogs: 0.8, birds: 0.8, fire: 0.35 },
	projects: { music: 0.55, wind: 0.6, leaves: 0.35, water: 1.6, crickets: 0.6, frogs: 1.2, birds: 0.6, fire: 0.3 },
	experience: { music: 0.55, wind: 1, leaves: 1.5, water: 0.55, crickets: 1.4, frogs: 0.6, birds: 1.4, fire: 0.25 },
	about: { music: 0.65, wind: 0.35, leaves: 0.35, water: 0.6, crickets: 0.45, frogs: 0.35, birds: 0.35, fire: 1.6 }
};

// Overall loudness of each layer. Turn one of these down if something gets on your nerves.
const TRIM: Record<Layer, number> = { music: 1, wind: 1, leaves: 2.6, water: 1, crickets: 2.6, frogs: 3.2, birds: 1.7, fire: 1.8 };

// Slow four-chord loop in D major, and the pentatonic notes the melody picks from.
const CHORDS = [
	[146.83, 220.0, 277.18, 329.63],
	[123.47, 220.0, 293.66, 369.99],
	[98.0, 196.0, 246.94, 369.99],
	[110.0, 220.0, 246.94, 329.63]
];
const NOTES = [440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
const CHORD_SECONDS = 9;

const between = (a: number, b: number) => a + Math.random() * (b - a);

export const createSoundscape = (ctx: BaseAudioContext) => {
	const master = ctx.createGain();
	master.gain.value = 0;
	const limiter = ctx.createDynamicsCompressor();
	limiter.threshold.value = -14;
	limiter.ratio.value = 6;
	master.connect(limiter).connect(ctx.destination);

	const gain = (value: number, to: AudioNode) => {
		const g = ctx.createGain();
		g.gain.value = value;
		g.connect(to);
		return g;
	};
	const filter = (type: BiquadFilterType, freq: number, q: number, to: AudioNode) => {
		const f = ctx.createBiquadFilter();
		f.type = type;
		f.frequency.value = freq;
		f.Q.value = q;
		f.connect(to);
		return f;
	};
	const pan = (value: number, to: AudioNode) => {
		const p = ctx.createStereoPanner();
		p.pan.value = value;
		p.connect(to);
		return p;
	};

	// A synthetic hall: decaying noise, different in each ear.
	const reverb = ctx.createConvolver();
	const tail = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 3.5), ctx.sampleRate);
	for (let c = 0; c < 2; c++) {
		const d = tail.getChannelData(c);
		for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
	}
	reverb.buffer = tail;
	reverb.connect(gain(0.5, master));

	const layers = {} as Record<Layer, GainNode>;
	(Object.keys(MIX.home) as Layer[]).forEach((name) => (layers[name] = gain(MIX.home[name] * TRIM[name], master)));
	// Everything musical or distant also feeds the hall, after the layer's own volume.
	(['music', 'frogs', 'birds'] as Layer[]).forEach((name) => layers[name].connect(reverb));
	const musicSwitch = gain(1, layers.music);

	const noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
	const samples = noise.getChannelData(0);
	for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
	const loopNoise = (to: AudioNode, offset = 0) => {
		const s = ctx.createBufferSource();
		s.buffer = noise;
		s.loop = true;
		s.connect(to);
		s.start(0, offset);
		return s;
	};
	const lfo = (rate: number, depth: number, target: AudioParam) => {
		const o = ctx.createOscillator();
		o.frequency.value = rate;
		const g = ctx.createGain();
		g.gain.value = depth;
		o.connect(g).connect(target);
		o.start();
	};

	// Wind: two bands of noise that swell and drift against each other.
	const windTone = filter('lowpass', 900, 0.4, layers.wind);
	[
		{ freq: 320, level: 0.16, rate: 0.071, side: -0.5 },
		{ freq: 620, level: 0.07, rate: 0.113, side: 0.5 }
	].forEach((w, i) => {
		const g = gain(w.level, pan(w.side, windTone));
		const band = filter('bandpass', w.freq, 0.7, g);
		lfo(w.rate, w.level * 0.7, g.gain);
		lfo(w.rate * 0.6, w.freq * 0.35, band.frequency);
		loopNoise(band, i * 2.3);
	});

	// The lake's constant movement: a low wash, and a brighter ripple on each side.
	loopNoise(filter('lowpass', 420, 0.5, gain(0.08, layers.water)), 1.1);
	[
		{ freq: 850, level: 0.05, rate: 0.23, side: -0.6 },
		{ freq: 1500, level: 0.022, rate: 0.37, side: 0.35 }
	].forEach((w, i) => {
		const g = gain(w.level, pan(w.side, layers.water));
		const band = filter('bandpass', w.freq, 0.8, g);
		lfo(w.rate, w.level * 0.55, g.gain);
		lfo(w.rate * 2.7, w.level * 0.25, g.gain);
		lfo(w.rate * 1.4, w.freq * 0.3, band.frequency);
		loopNoise(band, 0.7 + i * 1.9);
	});

	// A distant chorus of insects shimmering behind the two nearby crickets.
	[
		{ freq: 4700, rate: 23, side: -0.8 },
		{ freq: 5400, rate: 29, side: 0.8 }
	].forEach((c, i) => {
		const g = gain(0.03, pan(c.side, layers.crickets));
		lfo(c.rate, 0.024, g.gain);
		loopNoise(filter('bandpass', c.freq, 28, g), 2.9 + i);
	});

	// A tone with its own attack and release, cleaned up when it finishes.
	const tone = (to: AudioNode, type: OscillatorType, freq: number, at: number, attack: number, length: number, level: number) => {
		const o = ctx.createOscillator();
		const g = ctx.createGain();
		o.type = type;
		o.frequency.setValueAtTime(freq, at);
		g.gain.setValueAtTime(0, at);
		g.gain.linearRampToValueAtTime(level, at + attack);
		g.gain.exponentialRampToValueAtTime(0.0001, at + length);
		o.connect(g).connect(to);
		o.start(at);
		o.stop(at + length + 0.05);
		return o;
	};
	const burst = (to: AudioNode, type: BiquadFilterType, freq: number, q: number, at: number, attack: number, length: number, level: number) => {
		const s = ctx.createBufferSource();
		const f = ctx.createBiquadFilter();
		const g = ctx.createGain();
		s.buffer = noise;
		f.type = type;
		f.frequency.value = freq;
		f.Q.value = q;
		g.gain.setValueAtTime(0, at);
		g.gain.linearRampToValueAtTime(level, at + attack);
		g.gain.exponentialRampToValueAtTime(0.0001, at + length);
		s.connect(f).connect(g).connect(to);
		s.start(at, between(0, 4));
		s.stop(at + length + 0.05);
	};

	const padTone = filter('lowpass', 1100, 0.3, musicSwitch);
	const chord = (at: number, index: number) => {
		CHORDS[index % CHORDS.length].forEach((f, i) => {
			const side = pan((i - 1.5) * 0.35, padTone);
			// Two slightly detuned voices per note give the pad its warmth.
			[-4, 4].forEach((cents) => {
				const o = tone(side, i === 0 ? 'sine' : 'triangle', f, at, 3.2, CHORD_SECONDS + 3, i === 0 ? 0.05 : 0.022);
				o.detune.value = cents;
			});
		});
	};
	// A soft bell-like pluck: a fundamental and a quickly fading overtone.
	const pluck = (at: number) => {
		const f = NOTES[Math.floor(Math.random() * NOTES.length)];
		const side = pan(between(-0.4, 0.4), musicSwitch);
		tone(side, 'sine', f, at, 0.012, 2.6, 0.055);
		tone(side, 'sine', f * 2.01, at, 0.008, 0.7, 0.012);
	};
	const wave = (at: number) => {
		const side = pan(between(-0.7, 0.5), layers.water);
		const length = between(1.1, 2.2);
		// The swell, then the fizz of it breaking on the stones.
		burst(side, 'bandpass', between(350, 750), 1, at, length * 0.4, length, between(0.1, 0.22));
		burst(side, 'bandpass', between(1600, 3200), 1.6, at + length * 0.38, 0.09, length * 0.55, between(0.02, 0.06));
	};
	// A droplet: a short note that bends upwards.
	const plip = (at: number) => {
		const f = between(420, 1100);
		const o = tone(pan(between(-0.6, 0.6), layers.water), 'sine', f, at, 0.004, between(0.06, 0.13), between(0.012, 0.045));
		o.frequency.exponentialRampToValueAtTime(f * between(1.6, 2.4), at + 0.07);
	};
	// Water slapping under the jetty, sometimes nudging wood.
	const lap = (at: number) => {
		const side = pan(between(-0.3, 0.1), layers.water);
		burst(side, 'bandpass', between(230, 380), 3, at, 0.025, 0.22, between(0.14, 0.3));
		burst(side, 'bandpass', between(700, 1200), 4, at + 0.07, 0.02, 0.16, 0.06);
		if (Math.random() < 0.3) tone(side, 'triangle', between(110, 150), at + 0.12, 0.004, 0.16, 0.07);
	};
	// A fish breaking the surface.
	const splash = (at: number) => {
		const side = pan(between(-0.8, 0.3), layers.water);
		burst(side, 'bandpass', 1900, 0.9, at, 0.012, 0.3, 0.2);
		burst(side, 'bandpass', 600, 1.5, at + 0.05, 0.04, 0.5, 0.16);
		for (let i = 0; i < 5; i++) plip(at + 0.2 + i * between(0.05, 0.12));
	};
	// A croak is a buzzy note chopped into quick pulses.
	const croak = (at: number, pitch: number, side: number, level: number) => {
		const to = pan(side, layers.frogs);
		const throat = ctx.createBiquadFilter();
		throat.type = 'bandpass';
		throat.frequency.value = pitch * 6;
		throat.Q.value = 3;
		throat.connect(to);
		for (let i = 0; i < 7; i++) tone(throat, 'sawtooth', pitch * (1 + i * 0.012), at + i * 0.028, 0.004, 0.022, level);
	};
	const frogCall = (at: number) => {
		const low = Math.random() < 0.5;
		const count = 2 + Math.floor(Math.random() * 4);
		for (let i = 0; i < count; i++) croak(at + i * between(0.3, 0.42), low ? 128 : 205, low ? -0.45 : 0.5, low ? 0.14 : 0.09);
	};
	const rustle = (at: number) => {
		const side = pan(between(0.2, 0.9), layers.leaves);
		const length = between(2.5, 5);
		burst(side, 'highpass', 2400, 0.5, at, length * 0.45, length, between(0.03, 0.07));
		for (let i = 0; i < 14; i++) burst(side, 'bandpass', between(2500, 6000), 2, at + between(0.4, length * 0.8), 0.004, 0.05, between(0.015, 0.05));
	};
	// A far-off water bird calling across the lake.
	const loon = (at: number) => {
		const to = pan(-0.7, layers.birds);
		const o = tone(to, 'sine', 620, at, 0.25, 2.6, 0.045);
		o.frequency.linearRampToValueAtTime(930, at + 0.6);
		o.frequency.setValueAtTime(930, at + 1.5);
		o.frequency.linearRampToValueAtTime(780, at + 2.5);
	};
	const cricket = (at: number, freq: number, side: number) => {
		const to = pan(side, layers.crickets);
		for (let i = 0; i < 3; i++) tone(to, 'sine', freq, at + i * 0.055, 0.008, 0.038, 0.016);
	};
	const hoot = (at: number) => {
		const to = pan(0.65, layers.birds);
		[
			[0, 0.45],
			[0.62, 0.9]
		].forEach(([delay, length]) => {
			const o = tone(to, 'sine', 392, at + delay, 0.12, length, 0.06);
			o.frequency.linearRampToValueAtTime(352, at + delay + length);
		});
	};
	const crackle = (at: number) => {
		burst(pan(between(0.15, 0.45), layers.fire), 'highpass', between(1200, 4200), 0.8, at, 0.002, between(0.012, 0.05), between(0.02, 0.13));
	};
	// Low roar of the hearth under the crackles.
	loopNoise(filter('lowpass', 210, 0.7, gain(0.09, layers.fire)), 3.7);

	// Events are booked ahead of time, so timing stays exact even if the page is busy.
	const next = { chord: 0.05, pluck: 3, wave: 0.6, cricketA: 1.5, cricketB: 2.1, owl: 9, crackle: 0.3, plip: 0.8, lap: 1.4, splash: 7, frog: 2.5, rustle: 1, loon: 18 };
	let chordIndex = 0;
	const schedule = (until: number) => {
		while (next.chord < until) {
			if (!BGM_URL) chord(next.chord, chordIndex++);
			next.chord += CHORD_SECONDS;
		}
		while (next.pluck < until) {
			if (!BGM_URL && Math.random() < 0.7) pluck(next.pluck);
			next.pluck += 1.125 * Math.ceil(between(0, 3));
		}
		while (next.wave < until) {
			wave(next.wave);
			next.wave += between(1.1, 3);
		}
		while (next.plip < until) {
			plip(next.plip);
			next.plip += between(0.15, 1.1);
		}
		while (next.lap < until) {
			lap(next.lap);
			next.lap += between(0.5, 2.2);
		}
		while (next.splash < until) {
			splash(next.splash);
			next.splash += between(14, 30);
		}
		while (next.frog < until) {
			frogCall(next.frog);
			next.frog += between(2.5, 8);
		}
		while (next.rustle < until) {
			rustle(next.rustle);
			next.rustle += between(5, 12);
		}
		while (next.loon < until) {
			loon(next.loon);
			next.loon += between(35, 70);
		}
		// Each cricket chirps steadily, then rests for a while.
		while (next.cricketA < until) {
			cricket(next.cricketA, 4300, -0.6);
			next.cricketA += Math.random() < 0.08 ? between(3, 7) : 0.72;
		}
		while (next.cricketB < until) {
			cricket(next.cricketB, 3850, 0.55);
			next.cricketB += Math.random() < 0.12 ? between(4, 9) : 0.93;
		}
		while (next.owl < until) {
			hoot(next.owl);
			next.owl += between(22, 45);
		}
		while (next.crackle < until) {
			crackle(next.crackle);
			next.crackle += Math.random() < 0.3 ? between(0.02, 0.09) : between(0.15, 0.7);
		}
	};

	const glide = (param: AudioParam, value: number, seconds: number) => param.setTargetAtTime(value, ctx.currentTime, seconds / 3);

	return {
		schedule,
		layers,
		setOn: (on: boolean) => glide(master.gain, on ? 1.8 : 0, on ? 2.4 : 0.6),
		setMusic: (on: boolean) => glide(musicSwitch.gain, on ? 1 : 0, 1.2),
		musicInput: musicSwitch,
		setView: (view: View) => (Object.keys(layers) as Layer[]).forEach((l) => glide(layers[l].gain, MIX[view][l] * TRIM[l], 1.8)),
		/** Looking up opens the wind. */
		setGaze: (value: number) => glide(windTone.frequency, 900 + value * 2200, 0.4),
		/** A breath of air to go with a camera move. */
		whoosh: () => burst(master, 'bandpass', 520, 0.8, ctx.currentTime, 0.55, 1.5, 0.11),
		/** Small glass tick for buttons and links. */
		tick: (pitch = 1) => {
			tone(master, 'sine', 1320 * pitch, ctx.currentTime, 0.004, 0.09, 0.035);
		},
		/** Low swell while the pointer is held on the scene. */
		swell: () => {
			tone(reverb, 'sine', 146.83, ctx.currentTime, 0.8, 3.5, 0.09);
			tone(reverb, 'sine', 220, ctx.currentTime, 1.1, 3.5, 0.05);
		},
		bgmUrl: BGM_URL
	};
};

/** Wires the soundscape to the page: the two buttons, places, gaze and hover. */
export const initSound = () => {
	const soundBtn = document.querySelector<HTMLButtonElement>('[data-btn-sound]');
	const musicBtn = document.querySelector<HTMLButtonElement>('[data-btn-music]');
	if (!soundBtn) return { toggle: () => {} };

	const load = (key: string) => {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	};
	const save = (key: string, on: boolean) => {
		try {
			localStorage.setItem(key, on ? 'on' : 'off');
		} catch {}
	};

	let ctx: AudioContext | null = null;
	let scape: ReturnType<typeof createSoundscape> | null = null;
	let timer = 0;
	let suspendTimer = 0;
	let on = false;
	let music = load('obs-music') !== 'off';

	const viewNow = (): View => {
		const hash = location.hash.slice(1);
		return hash === 'projects' || hash === 'experience' || hash === 'about' ? hash : 'home';
	};
	let view = viewNow();

	const label = () => {
		soundBtn.textContent = on ? 'Sound On' : 'Sound Off';
		soundBtn.setAttribute('aria-pressed', String(on));
		if (musicBtn) {
			musicBtn.hidden = !on;
			musicBtn.textContent = music ? 'Music On' : 'Music Off';
			musicBtn.setAttribute('aria-pressed', String(music));
		}
	};

	const build = () => {
		const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!Ctx) return false;
		ctx = new Ctx();
		scape = createSoundscape(ctx);
		scape.setMusic(music);
		scape.setView(view);
		if (scape.bgmUrl) {
			const track = new Audio(scape.bgmUrl);
			track.loop = true;
			ctx.createMediaElementSource(track).connect(scape.musicInput);
			track.play().catch(() => {});
		}
		return true;
	};

	const run = () => {
		if (!ctx || !scape) return;
		window.clearTimeout(suspendTimer);
		ctx.resume();
		scape.schedule(ctx.currentTime + 1.5);
		window.clearInterval(timer);
		timer = window.setInterval(() => scape!.schedule(ctx!.currentTime + 1.5), 250);
	};
	const rest = () => {
		window.clearInterval(timer);
		ctx?.suspend();
	};

	const setOn = (value: boolean) => {
		if (value && !ctx && !build()) return;
		on = value;
		label();
		if (!scape) return;
		if (on) run();
		scape.setOn(on);
		// Let the fade finish before putting the audio engine to sleep.
		if (!on) suspendTimer = window.setTimeout(rest, 900);
	};

	const toggle = () => {
		setOn(!on);
		save('obs-sound', on);
	};
	soundBtn.addEventListener('click', toggle);
	musicBtn?.addEventListener('click', () => {
		music = !music;
		save('obs-music', music);
		scape?.setMusic(music);
		label();
	});
	label();

	// Browsers only allow sound after a gesture, so it fades in with the first click, tap or
	// key press, unless the visitor has turned it off before.
	if (load('obs-sound') !== 'off') {
		const wake = (e: Event) => {
			const onControl = e.target instanceof Element && e.target.closest('[data-btn-sound]');
			const soundKey = e instanceof KeyboardEvent && e.key.toLowerCase() === 'm';
			// Keys that do not count as a gesture for the browser.
			if (e instanceof KeyboardEvent && (e.key === 'Escape' || e.key === 'Tab')) return;
			if (document.documentElement.classList.contains('booting')) return;
			window.removeEventListener('pointerup', wake);
			window.removeEventListener('keydown', wake);
			if (!on && !onControl && !soundKey) setOn(true);
		};
		window.addEventListener('pointerup', wake);
		window.addEventListener('keydown', wake);
	}

	const moved = () => {
		const to = viewNow();
		if (to === view) return;
		view = to;
		if (!on || !scape) return;
		scape.setView(view);
		scape.whoosh();
	};
	['hashchange', 'popstate', 'obs-focus'].forEach((type) => window.addEventListener(type, moved));

	window.addEventListener('obs-scroll', (e) => on && scape?.setGaze((e as CustomEvent<{ value: number }>).detail.value));
	window.addEventListener('obs-hold', (e) => on && (e as CustomEvent<{ active: boolean }>).detail.active && scape?.swell());

	const controls = 'main button, main a, .place button, .place a, .about button, .about a';
	document.addEventListener('pointerover', (e) => {
		if (!on || e.pointerType !== 'mouse' || !(e.target instanceof Element)) return;
		const el = e.target.closest(controls);
		if (el && !el.contains(e.relatedTarget as Node | null)) scape?.tick();
	});
	document.addEventListener('click', (e) => {
		if (on && e.target instanceof Element && e.target.closest(controls)) scape?.tick(0.75);
	});

	document.addEventListener('visibilitychange', () => {
		if (!on) return;
		if (document.hidden) rest();
		else run();
	});

	return { toggle };
};
