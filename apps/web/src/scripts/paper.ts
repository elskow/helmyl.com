// Surface textures for the things you can read: newsprint, writing paper and cork. They are
// drawn once on a canvas from noise (no image files) and handed to CSS as variables.

const SIZE = 512;

const seeded = (seed: number) => () => {
	seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
	return seed / 4294967296;
};

// Soft noise that repeats without a seam, so one tile can cover any size of sheet.
const noise = (rand: () => number, cells: number) => {
	const grid = Array.from({ length: cells * cells }, rand);
	return (x: number, y: number) => {
		const fx = (x / SIZE) * cells;
		const fy = (y / SIZE) * cells;
		const ix = Math.floor(fx);
		const iy = Math.floor(fy);
		const tx = fx - ix;
		const ty = fy - iy;
		const at = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)];
		const sx = tx * tx * (3 - 2 * tx);
		const sy = ty * ty * (3 - 2 * ty);
		const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
		const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
		return a + (b - a) * sy;
	};
};

interface Recipe {
	seed: number;
	base: [number, number, number];
	/** Broad uneven tone, fine tooth, and how strongly each shows. */
	mottle: number;
	tooth: number;
	fibres: number;
	specks: number;
}

const draw = ({ seed, base, mottle, tooth, fibres, specks }: Recipe) => {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = SIZE;
	const g = canvas.getContext('2d')!;
	const rand = seeded(seed);
	const broad = noise(rand, 5);
	const mid = noise(rand, 23);
	const fine = noise(rand, 171);
	const image = g.createImageData(SIZE, SIZE);
	for (let y = 0; y < SIZE; y++) {
		for (let x = 0; x < SIZE; x++) {
			const shade =
				(broad(x, y) - 0.5) * mottle + (mid(x, y) - 0.5) * mottle * 0.6 + (fine(x, y) - 0.5) * tooth + (rand() - 0.5) * tooth * 0.7;
			const i = (y * SIZE + x) * 4;
			image.data[i] = base[0] + shade;
			image.data[i + 1] = base[1] + shade;
			// Darker patches lean yellow, the way old paper does.
			image.data[i + 2] = base[2] + shade * 1.25;
			image.data[i + 3] = 255;
		}
	}
	g.putImageData(image, 0, 0);

	// Short paper fibres, drawn again across the edges so the tile stays seamless.
	const wrapped = (paint: (ox: number, oy: number) => void) => {
		for (const ox of [-SIZE, 0, SIZE]) for (const oy of [-SIZE, 0, SIZE]) paint(ox, oy);
	};
	g.lineWidth = 0.7;
	for (let i = 0; i < fibres; i++) {
		const x = rand() * SIZE;
		const y = rand() * SIZE;
		const a = rand() * Math.PI * 2;
		const len = 3 + rand() * 9;
		g.strokeStyle = rand() < 0.5 ? 'rgba(90,70,45,0.16)' : 'rgba(255,250,235,0.3)';
		wrapped((ox, oy) => {
			g.beginPath();
			g.moveTo(x + ox, y + oy);
			g.quadraticCurveTo(x + ox + Math.cos(a) * len * 0.5 + 1.5, y + oy + Math.sin(a) * len * 0.5, x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len);
			g.stroke();
		});
	}
	for (let i = 0; i < specks; i++) {
		const x = rand() * SIZE;
		const y = rand() * SIZE;
		const r = 0.3 + rand() * rand() * 1.6;
		g.fillStyle = `rgba(60,42,24,${0.12 + rand() * 0.3})`;
		wrapped((ox, oy) => {
			g.beginPath();
			g.arc(x + ox, y + oy, r, 0, Math.PI * 2);
			g.fill();
		});
	}
	return canvas.toDataURL('image/jpeg', 0.86);
};

/** A torn or guillotined edge: a rectangle whose sides wander by a few pixels. */
const ragged = (seed: number, depth: number) => {
	const rand = seeded(seed);
	const steps = 36;
	const bite = () => `${(rand() * depth).toFixed(1)}px`;
	const at = (i: number) => `${((i / steps) * 100).toFixed(2)}%`;
	const points: string[] = [];
	for (let i = 0; i <= steps; i++) points.push(`${at(i)} ${bite()}`);
	for (let i = 1; i <= steps; i++) points.push(`calc(100% - ${bite()}) ${at(i)}`);
	for (let i = steps - 1; i >= 0; i--) points.push(`${at(i)} calc(100% - ${bite()})`);
	for (let i = steps - 1; i >= 1; i--) points.push(`${bite()} ${at(i)}`);
	return `polygon(${points.join(',')})`;
};

export const applyPaperTextures = () => {
	const style = document.documentElement.style;
	const texture = (name: string, recipe: Recipe) => style.setProperty(name, `url("${draw(recipe)}")`);
	texture('--tex-newsprint', { seed: 7, base: [212, 204, 184], mottle: 22, tooth: 30, fibres: 900, specks: 260 });
	texture('--tex-paper', { seed: 19, base: [232, 222, 196], mottle: 16, tooth: 18, fibres: 420, specks: 60 });
	texture('--tex-cork', { seed: 31, base: [112, 78, 48], mottle: 34, tooth: 70, fibres: 120, specks: 2600 });
	style.setProperty('--edge-newsprint', ragged(5, 2.4));
	style.setProperty('--edge-paper', ragged(11, 3.2));
};
