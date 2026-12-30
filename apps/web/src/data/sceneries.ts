export type SceneryId = 'helmy' | 'career' | 'work';
export type PlaceId = 'home' | SceneryId;

export interface SceneryMeta {
	id: SceneryId;
	label: string;
	propName: string;
	hint: string;
	ariaLabel: string;
	keys: string[];
}

export const SCENERIES: readonly SceneryMeta[] = [
	{
		id: 'helmy',
		label: 'Who?',
		propName: 'Cabin Window',
		hint: 'Cabin Window · Who am i?',
		ariaLabel: 'Cabin Window — Who am i?',
		keys: ['1', 'h', 'a']
	},
	{
		id: 'career',
		label: 'Career',
		propName: 'Porch Paper',
		hint: 'Porch Paper · Career',
		ariaLabel: 'Porch Newspaper — Career',
		keys: ['2', 'c', 'e']
	},
	{
		id: 'work',
		label: 'Work',
		propName: 'Jetty Board',
		hint: 'Jetty Board · Work',
		ariaLabel: 'Jetty Corkboard — Work',
		keys: ['3', 'w', 'p']
	}
] as const;

export const LEGACY_HASH_ALIASES: Record<string, SceneryId> = {
	about: 'helmy',
	experience: 'career',
	projects: 'work'
};

export const SCENERY_IDS: readonly SceneryId[] = SCENERIES.map((s) => s.id);

export const resolvePlace = (rawHash: string): PlaceId => {
	const clean = rawHash.replace(/^#/, '').trim().toLowerCase();
	if (clean === 'helmy' || clean === 'career' || clean === 'work') return clean;
	return LEGACY_HASH_ALIASES[clean] ?? 'home';
};

export const getSceneryMeta = (id: SceneryId): SceneryMeta =>
	SCENERIES.find((s) => s.id === id) ?? SCENERIES[0];
