export interface Project {
	slug: string;
	name: string;
	description: string;
	github: string;
	stacks: string[];
	date: string;
	priority: number;
	screenshot?: string;
}

export const projects: Project[] = [
	{
		slug: 'microservices-for-bank-loan-use-cases',
		screenshot: '/images/projects/microservices-for-bank-loan-use-cases.jpg',
		name: 'Bank Loan Microservices',
		description:
			'Account, card and loan services, split apart to study how microservices work together.',
		github: 'https://github.com/elskow/learn-microservice-k8s',
		stacks: ['Java Springboot', 'Docker', 'Kubernetes', 'Helm'],
		date: '2024-05-10',
		priority: 1
	},
	{
		slug: 'code-pair',
		screenshot: '/images/projects/code-pair.jpg',
		name: 'Code Pair',
		description:
			'A shared coding room for solving problems and practising interviews together.',
		github: 'https://github.com/elskow/codepair',
		stacks: ['Go', 'React', 'Websockets', 'WebRTC'],
		date: '2024-09-18',
		priority: 1
	},
	{
		slug: 'tonesync',
		screenshot: '/images/projects/tonesync.jpg',
		name: 'ToneSync',
		description:
			'Webcam tuning for Hackintosh, for cleaner video and truer colour.',
		github: 'https://github.com/elskow/ToneSync',
		stacks: ['Swift'],
		date: '2024-12-01',
		priority: 1
	},
	{
		slug: 'tutortoise',
		screenshot: '/images/projects/tutortoise.jpg',
		name: 'Tutortoise',
		description:
			'Connects learners with tutors, with AI-driven recommendations and moderation.',
		github: 'https://github.com/tutortoise',
		stacks: ['Express.Js', 'Google Cloud Platform', 'Go', 'ONNX Runtime', 'Vowpal Wabbit'],
		date: '2024-12-10',
		priority: 1
	}
];

export const sortedProjects = [...projects].sort((a, b) => {
	if (a.priority !== b.priority) {
		return b.priority - a.priority;
	}
	return new Date(b.date).getTime() - new Date(a.date).getTime();
});
