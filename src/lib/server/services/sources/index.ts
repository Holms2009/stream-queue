import { publishEvent } from '../events';
import { providers } from './providers';
import type { TSourceConnection, TSourceProvider, TUserSources } from './types';

const users = new Map<number, TUserSources>();
const DELAY = 30000;

function enqueue(connection: TSourceConnection, operation: () => Promise<void>) {
	connection.work = connection.work.then(operation).catch((error: unknown) => {
		console.error('Ошибка управления источником:', error instanceof Error ? error.message : error);
	});
}

async function close(connection: TSourceConnection) {
	const handle = connection.handle;
	connection.handle = undefined;
	await handle?.stop();
}

function invalidate(connection: TSourceConnection) {
	connection.revision++;
	connection.controller?.abort();
	connection.controller = undefined;

	if (connection.retry) clearTimeout(connection.retry);

	connection.retry = undefined;
}

async function start(userId: number, provider: TSourceProvider, connection: TSourceConnection) {
	const user = users.get(userId);

	if (!user?.present || user.connections.get(provider) !== connection || connection.handle) return;

	const revision = connection.revision;
	const controller = new AbortController();

	connection.controller = controller;

	function isCurrent() {
		return (
			users.get(userId) === user && connection.revision === revision && !controller.signal.aborted
		);
	}

	function onError(error: unknown) {
		if (!isCurrent()) return;

		console.error(
			`Не удалось подключить источник ${provider}:`,
			error instanceof Error ? error.message : error
		);

		invalidate(connection);
		enqueue(connection, () => close(connection));

		if (!user?.present) return;

		const nextRevision = connection.revision;

		connection.retry = setTimeout(() => {
			connection.retry = undefined;

			if (users.get(userId) === user && connection.revision === nextRevision) {
				enqueue(connection, () => start(userId, provider, connection));
			}
		}, DELAY);

		connection.retry.unref();
	}

	try {
		const handle = await providers[provider](userId, {
			signal: controller.signal,
			emit: (type, data) => {
				if (isCurrent() && user.present) publishEvent(`user:${userId}`, type, data);
			},
			onError
		});

		if (!isCurrent()) {
			await handle?.stop();
			return;
		}

		connection.handle = handle ?? undefined;
	} catch (error) {
		onError(error);
	}
}

export function startSourcesForUser(userId: number) {
	const user: TUserSources = users.get(userId) ?? { present: true, connections: new Map() };

	users.set(userId, user);
	user.present = true;

	if (user.timer) clearTimeout(user.timer);

	user.timer = undefined;

	for (const provider of Object.keys(providers) as TSourceProvider[]) {
		const connection = user.connections.get(provider) ?? { work: Promise.resolve(), revision: 0 };

		user.connections.set(provider, connection);

		if (!connection.retry) enqueue(connection, () => start(userId, provider, connection));
	}
}

export function stopSourcesForUser(userId: number) {
	const user = users.get(userId);

	if (!user || !user.present) return;

	user.present = false;
	user.timer = setTimeout(() => {
		if (user.present || users.get(userId) !== user) return;

		users.delete(userId);

		for (const connection of user.connections.values()) {
			invalidate(connection);
			enqueue(connection, () => close(connection));
		}
	}, DELAY);

	user.timer.unref();
}

export function refreshSourceForUser(userId: number, provider: TSourceProvider) {
	const connection = users.get(userId)?.connections.get(provider);

	if (!connection) return;
	if (!connection.handle) invalidate(connection);

	enqueue(connection, async () => {
		try {
			if (users.get(userId)?.present && (await connection.handle?.refresh?.())) return;
		} catch (error) {
			console.error(
				'Не удалось обновить источник:',
				error instanceof Error ? error.message : error
			);
		}

		invalidate(connection);
		await close(connection);
		await start(userId, provider, connection);
	});
}
