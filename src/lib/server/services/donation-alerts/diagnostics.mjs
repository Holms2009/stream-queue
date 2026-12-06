import { createDecipheriv } from 'node:crypto';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';

import { getDiagnosticDonationAlertsAccount } from '../../db/actions/donation-alerts-diagnostics.mjs';

const API_URL = 'https://www.donationalerts.com/api/v1';
const SOCKET_URL = 'wss://centrifugo.donationalerts.com/connection/websocket';
const commands =
	'page N — прочитать страницу; off/on — отключить/подключить WebSocket; poll — включить/выключить REST-опрос; mark ТЕКСТ — отметка в журнале; quit — выход';

let accessToken;
let channel;
let socket;
let socketTimer;
let pollingTimer;
let input;
let polling = false;
let pollPending = false;
let stopped = false;
let lastRequestAt = 0;
let requestQueue = Promise.resolve();
let commandQueue = Promise.resolve();
const requestsController = new AbortController();

function log(event, fields = {}) {
	console.log(JSON.stringify({ receivedAt: new Date().toISOString(), event, ...fields }));
}

function decryptAccessToken(value) {
	const key = process.env.DONATION_ALERTS_ENCRYPTION_KEY;
	if (!key || !/^[a-fA-F0-9]{64}$/.test(key)) {
		throw new Error('Не задан корректный DONATION_ALERTS_ENCRYPTION_KEY');
	}

	const [iv, tag, encrypted] = value.split('.').map((part) => Buffer.from(part, 'base64url'));
	const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
	decipher.setAuthTag(tag);

	return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

function request(path, options = {}) {
	const operation = requestQueue.then(async () => {
		await delay(Math.max(0, 1100 - (Date.now() - lastRequestAt)), undefined, {
			signal: requestsController.signal
		});
		lastRequestAt = Date.now();

		const response = await fetch(`${API_URL}${path}`, {
			...options,
			headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
			signal: AbortSignal.any([requestsController.signal, AbortSignal.timeout(10000)]),
			redirect: 'error'
		});

		if (!response.ok) {
			log('http.error', { path, status: response.status });
			throw new Error(`DonationAlerts вернул HTTP ${response.status}`);
		}

		try {
			return await response.json();
		} catch {
			throw new Error('DonationAlerts вернул некорректный JSON');
		}
	});

	requestQueue = operation.catch(() => {});
	return operation;
}

function donationFields(donation) {
	return {
		id: donation.id,
		username: donation.username,
		messageType: donation.message_type,
		message: donation.message,
		amount: donation.amount,
		currency: donation.currency,
		createdAt: donation.created_at,
		shownAt: donation.shown_at,
		isShown: donation.is_shown,
		reason: donation.reason
	};
}

async function readPage(page = 1) {
	const { data, meta, links } = await request(`/alerts/donations?page=${page}&per_page=1`);
	if (!Array.isArray(data)) throw new Error('Некорректный ответ истории DonationAlerts');

	log('rest.page', {
		page,
		lastPage: meta?.last_page,
		perPage: meta?.per_page,
		total: meta?.total,
		hasNextPage: Boolean(links?.next),
		donations: data.map(donationFields)
	});
}

async function subscribe(current, client) {
	const { channels } = await request('/centrifuge/subscribe', {
		method: 'POST',
		body: JSON.stringify({ channels: [channel], client })
	});
	const subscription = channels?.find((item) => item.channel === channel);
	if (!subscription?.token) throw new Error('Не получен токен подписки DonationAlerts');
	if (socket !== current || current.readyState !== WebSocket.OPEN) return;

	current.send(JSON.stringify({ id: 2, method: 1, params: subscription }));
}

async function handleSocketMessage(current, frame) {
	if (socket !== current) return;
	if (Object.keys(frame).length === 0) {
		current.send('{}');
		return;
	}
	if (frame.error) {
		log('ws.command-error', { commandId: frame.id, code: frame.error.code });
		disconnectSocket();
		return;
	}
	if (frame.id === 1 && frame.result?.client) {
		log('ws.connected', { version: frame.result.version, ttl: frame.result.ttl });
		await subscribe(current, frame.result.client);
	} else if (frame.id === 2) {
		clearTimeout(socketTimer);
		log('ws.subscribed', { channel });
	} else if (
		frame.result?.channel === channel &&
		(frame.result.type ?? 0) === 0 &&
		frame.result.data?.data?.id !== undefined
	) {
		log('ws.donation', donationFields(frame.result.data.data));
	} else {
		log('ws.control', {
			commandId: frame.id,
			type: frame.result?.type,
			channel: frame.result?.channel,
			fields: Object.keys(frame),
			resultFields: Object.keys(frame.result ?? {}),
			publicationFields: Object.keys(frame.result?.data ?? {}),
			payloadFields: Object.keys(frame.result?.data?.data ?? {})
		});
	}
}

function disconnectSocket() {
	clearTimeout(socketTimer);
	const current = socket;
	socket = null;
	current?.close();
}

async function connectSocket() {
	disconnectSocket();
	const { data } = await request('/user/oauth');
	if (stopped) return;
	if (!data?.socket_connection_token) throw new Error('Не получен токен WebSocket DonationAlerts');
	if (channel !== `$alerts:donation_${data.id}`)
		throw new Error('Аккаунт DonationAlerts изменился. Перезапусти скрипт');

	const current = new WebSocket(SOCKET_URL);
	function handleError() {
		if (stopped || socket !== current) return;
		log('ws.error');
		disconnectSocket();
	}

	socket = current;
	current.addEventListener('open', () => {
		if (socket !== current) return;
		current.send(JSON.stringify({ id: 1, params: { token: data.socket_connection_token } }));
	});
	current.addEventListener('message', (event) => {
		for (const line of String(event.data).split('\n').filter(Boolean)) {
			try {
				void handleSocketMessage(current, JSON.parse(line)).catch(handleError);
			} catch {
				handleError();
			}
		}
	});
	current.addEventListener('error', handleError);
	current.addEventListener('close', (event) => {
		if (socket === current) {
			clearTimeout(socketTimer);
			socket = null;
		}
		log('ws.closed', { code: event.code });
	});
	socketTimer = setTimeout(() => {
		log('ws.timeout');
		disconnectSocket();
	}, 15000);
}

async function poll() {
	if (!polling || pollPending || stopped) return;
	pollPending = true;
	try {
		await readPage();
	} catch {
		if (!stopped) log('rest.polling-stopped');
		polling = false;
	} finally {
		pollPending = false;
	}
}

async function handleCommand(line) {
	if (stopped) return;
	const [command, ...args] = line.trim().split(/\s+/);
	if (command === 'quit') stop();
	else if (command === 'off') disconnectSocket();
	else if (command === 'on') await connectSocket();
	else if (command === 'mark') log('mark', { text: args.join(' ') });
	else if (command === 'page' && Number.isSafeInteger(Number(args[0])) && Number(args[0]) > 0) {
		await readPage(Number(args[0]));
	} else if (command === 'poll') {
		polling = !polling;
		log('rest.polling', { enabled: polling });
	} else console.error(commands);
}

function stop() {
	if (stopped) return;
	stopped = true;
	polling = false;
	clearInterval(pollingTimer);
	disconnectSocket();
	requestsController.abort();
	input?.close();
	log('stopped');
}

async function main() {
	const userId = Number(process.argv[2]);
	if (!Number.isSafeInteger(userId) || userId <= 0) {
		throw new Error('Запуск: node src/lib/server/services/donation-alerts/diagnostics.mjs USER_ID');
	}
	if (typeof WebSocket !== 'function') throw new Error('Нужен Node.js 22.4 или новее');

	const account = await getDiagnosticDonationAlertsAccount(userId);
	if (!account || account.accessRevoked)
		throw new Error('Нет действующего подключения DonationAlerts');
	if (new Date(account.expiresAt).getTime() <= Date.now()) {
		throw new Error('Токен истёк. Обнови страницу настроек и запусти скрипт заново');
	}

	accessToken = decryptAccessToken(account.accessToken);
	channel = `$alerts:donation_${account.accountId}`;
	process.once('SIGINT', stop);
	process.once('SIGTERM', stop);
	log('started', { userId, accountId: account.accountId, tokenExpiresAt: account.expiresAt });
	await readPage();
	await connectSocket();
	polling = true;
	pollingTimer = setInterval(poll, 5000);
	input = createInterface({ input: process.stdin });
	input.on('line', (line) => {
		commandQueue = commandQueue
			.then(() => handleCommand(line))
			.catch(() => {
				if (!stopped) log('command.error');
			});
	});
	input.on('close', stop);
	console.error(commands);
}

main().catch((error) => {
	if (stopped) return;
	console.error(error.message);
	process.exitCode = 1;
	stop();
});
