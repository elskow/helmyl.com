interface ImportMetaEnv {
	readonly GITHUB_API_TOKEN?: string;
	readonly PROD: boolean;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
