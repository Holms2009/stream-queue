import {
	createCipheriv,
	createDecipheriv,
	createHmac,
	randomBytes,
	timingSafeEqual
} from 'node:crypto';

import { DONATION_ALERTS_ENCRYPTION_KEY } from '$app/env/private';

function getKey() {
	const value = DONATION_ALERTS_ENCRYPTION_KEY;

	if (!value || !/^[a-fA-F0-9]{64}$/.test(value)) {
		throw new Error('DONATION_ALERTS_ENCRYPTION_KEY должен содержать 64 шестнадцатеричных символа');
	}

	return Buffer.from(value, 'hex');
}

export function encryptDonationAlertsToken(value: string) {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', getKey(), iv);
	const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);

	return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join('.');
}

export function decryptDonationAlertsToken(value: string) {
	const [iv, tag, encrypted] = value.split('.').map((part) => Buffer.from(part, 'base64url'));
	const cipher = createDecipheriv('aes-256-gcm', getKey(), iv);

	cipher.setAuthTag(tag);

	return Buffer.concat([cipher.update(encrypted), cipher.final()]).toString('utf8');
}

export function getOAuthStateCookie(state: string, sessionId: string) {
	return createHmac('sha256', getKey())
		.update(sessionId)
		.update(':')
		.update(state)
		.digest('base64url');
}

export function isValidOAuthState(state: string, cookie: string, sessionId: string) {
	const actual = Buffer.from(cookie, 'base64url');
	const expected = Buffer.from(getOAuthStateCookie(state, sessionId), 'base64url');

	return actual.length === expected.length && timingSafeEqual(actual, expected);
}
