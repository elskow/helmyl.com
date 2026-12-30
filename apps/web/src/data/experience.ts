export interface CareerEntry {
	id: string;
	headline: string;
	role: string;
	company: string;
	logo: string;
	link: string;
	location: string;
	dateline: string;
	description: string;
	start: string;
	end: string | null;
}

export const experience: CareerEntry[] = [
	{
		id: 'ziverge',
		headline: 'Type-Safe Schemas Shipped in Scala',
		role: 'Scala Software Engineer',
		company: 'Ziverge (Zio)',
		logo: '/images/companies/ziverge.png',
		start: '2025-12',
		end: '2026-03',
		location: 'New York, US · Remote, Freelance',
		dateline: 'NEW YORK · REMOTE',
		description:
			'Maintained zio-blocks, a composable Scala library for strict, type-safe data schemas.',
		link: 'https://www.ziverge.com/'
	},
	{
		id: 'bca',
		headline: 'B2B Banking Core Built in Jakarta',
		role: 'Application Developer',
		company: 'Bank Central Asia',
		logo: '/images/companies/bca.png',
		start: '2025-03',
		end: '2026-03',
		location: 'Central Jakarta, ID · On-site',
		dateline: 'JAKARTA · ON-SITE',
		description: 'Engineered enterprise B2B banking applications running on Java EE and EJB.',
		link: 'https://www.bca.co.id/'
	},
	{
		id: 'prequel',
		headline: 'Reliability Rules Catch Cloud Failures Early',
		role: 'DevOps Engineer',
		company: 'Prequel',
		logo: '/images/companies/prequel.png',
		start: '2025-06',
		end: '2025-10',
		location: 'New York, US · Remote',
		dateline: 'NEW YORK · REMOTE',
		description:
			'Authored CRE detection rules that spot reliability regressions across cloud-native services.',
		link: 'https://www.prequel.co/'
	},
	{
		id: 'gitlab',
		headline: 'GLQL Parser Rewritten from JavaScript to Rust',
		role: 'Open Source Developer',
		company: 'GitLab',
		logo: '/images/companies/gitlab.svg',
		start: '2025-04',
		end: '2025-06',
		location: 'San Francisco, US · Remote',
		dateline: 'SAN FRANCISCO · REMOTE',
		description:
			"Contributed to GitLab's query language by porting its parser from JavaScript to Rust.",
		link: 'https://gitlab.com/'
	},
	{
		id: 'bangkit',
		headline: 'Google-Backed ML & Cloud Cohort',
		role: 'Machine Learning Cohort',
		company: 'Bangkit Academy',
		logo: '/images/companies/bangkit.png',
		start: '2024-09',
		end: '2025-01',
		location: 'Jakarta, ID · Remote',
		dateline: 'JAKARTA · REMOTE',
		description:
			'Completed applied machine learning, TensorFlow, and cloud deployment track.',
		link: 'https://grow.google/intl/id_id/bangkit/'
	}
];

const toIndex = (ym: string) => {
	const [y, m] = ym.split('-').map(Number);
	return y * 12 + (m - 1);
};

export const formatMonthYear = (ym: string) => {
	const [y, m] = ym.split('-').map(Number);
	return new Date(y, m - 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
};

export const formatRange = (start: string, end: string | null) =>
	`${formatMonthYear(start)} – ${end ? formatMonthYear(end) : 'Present'}`;

export const sortedExperience = [...experience]
	.sort(
		(a, b) =>
			toIndex(b.end ?? '9999-12') - toIndex(a.end ?? '9999-12') ||
			toIndex(b.start) - toIndex(a.start)
	)
	.map((entry, idx) => ({
		...entry,
		issueNo: String(idx + 1).padStart(2, '0'),
		range: formatRange(entry.start, entry.end)
	}));
