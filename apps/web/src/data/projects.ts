export interface Project {
	slug: string;
	name: string;
	description: string;
	github: string;
	stacks: string[];
	date: string;
	priority: number;
	tilt: number;
	screenshot?: string;
}

export const projects: Project[] = [
	{
		slug: 'tutortoise',
		screenshot: '/images/projects/tutortoise.jpg',
		name: 'Tutortoise',
		description:
			'Tutor marketplace with recommendation and moderation models running on ONNX Runtime and Vowpal Wabbit.',
		github: 'https://github.com/tutortoise',
		stacks: ['Express.Js', 'Google Cloud Platform', 'Go', 'ONNX Runtime', 'Vowpal Wabbit'],
		date: '2024-12-10',
		priority: 1,
		tilt: -1.3
	},
	{
		slug: 'tonesync',
		screenshot: '/images/projects/tonesync.jpg',
		name: 'ToneSync',
		description:
			'Native Swift utility for calibrating Hackintosh webcams for cleaner exposure and truer color.',
		github: 'https://github.com/elskow/ToneSync',
		stacks: ['Swift'],
		date: '2024-12-01',
		priority: 1,
		tilt: 1.1
	},
	{
		slug: 'code-pair',
		screenshot: '/images/projects/code-pair.jpg',
		name: 'Code Pair',
		description:
			'Real-time collaborative coding room built over Go, WebSockets, and WebRTC for live technical interviews.',
		github: 'https://github.com/elskow/codepair',
		stacks: ['Go', 'React', 'WebSockets', 'WebRTC'],
		date: '2024-09-18',
		priority: 1,
		tilt: 0.9
	},
	{
		slug: 'microservices-for-bank-loan-use-cases',
		screenshot: '/images/projects/microservices-for-bank-loan-use-cases.jpg',
		name: 'Bank Loan Microservices',
		description:
			'Account, card, and loan services split across Spring Boot, Docker, Kubernetes, and Helm to study distributed boundaries.',
		github: 'https://github.com/elskow/learn-microservice-k8s',
		stacks: ['Java Spring Boot', 'Docker', 'Kubernetes', 'Helm'],
		date: '2024-05-10',
		priority: 1,
		tilt: -1.1
	}
];

export const sortedProjects = [...projects].sort((a, b) => {
	if (a.priority !== b.priority) {
		return b.priority - a.priority;
	}
	return new Date(b.date).getTime() - new Date(a.date).getTime();
});
