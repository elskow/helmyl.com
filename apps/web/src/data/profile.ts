export interface ProfileLink {
	label: string;
	href: string;
	external: boolean;
}

export const profile = {
	name: 'Helmy Luqmanulhakim',
	roleLine: 'software engineer · jakarta',
	eyebrow: 'CABIN WINDOW · FIELD NOTE',
	lead: "Hey, I'm Helmy. I write backend systems, parsers, and the occasional 3D lake at 2am.",
	paragraphs: [
		"Lately that has meant maintaining type-safe Scala schemas at Ziverge, shipping B2B banking software in Java at Bank Central Asia, porting GitLab's GLQL parser to Rust, and writing cloud reliability rules at Prequel.",
		'I care about tools that feel fast, code that stays legible a year later, and shipping things you can actually touch.'
	],
	stacks: ['Scala', 'Rust', 'Go', 'Java', 'TypeScript', 'Swift'],
	links: [
		{ label: 'Email', href: 'mailto:helmyl.work@gmail.com', external: false },
		{ label: 'GitHub', href: 'https://github.com/elskow', external: true },
		{ label: 'LinkedIn', href: 'https://linkedin.com/in/helmyl', external: true }
	] satisfies ProfileLink[]
};
