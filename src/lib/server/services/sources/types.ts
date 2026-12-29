export type TSourceProvider = 'donation-alerts' | 'twitch';
export type TSourceStop = () => void | Promise<void>;

export type TSourceHandle = { stop: TSourceStop; refresh?: () => Promise<boolean> };

export type TSourceContext = {
	signal: AbortSignal;
	emit: (type: string, data: unknown) => void;
	onError: (error: unknown) => void;
};

export type TSourceStart = (
	userId: number,
	context: TSourceContext
) => Promise<TSourceHandle | null>;

export type TSourceConnection = {
	controller?: AbortController;
	handle?: TSourceHandle;
	retry?: ReturnType<typeof setTimeout>;
	work: Promise<void>;
	revision: number;
};

export type TUserSources = {
	present: boolean;
	timer?: ReturnType<typeof setTimeout>;
	connections: Map<TSourceProvider, TSourceConnection>;
};
