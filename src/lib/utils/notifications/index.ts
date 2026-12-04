import { stack } from '@svelte-put/async-stack';

import Notification from '../../components/atoms/notification/index.svelte';

export function createNotificationStack() {
	return stack({ timeout: 5000 }).addVariant('notification', Notification).build();
}

type NotificationStack = ReturnType<typeof createNotificationStack>;
type NotificationType = 'info' | 'success' | 'warning' | 'error';
type NotificationOptions = { timeout?: number; action?: { label: string; onclick: () => void } };

let notifications: NotificationStack | undefined;

export function setNotifications(stack: NotificationStack) {
	notifications = stack;
}

function notify(type: NotificationType, message: string, options: NotificationOptions = {}) {
	if (!notifications) throw new Error('Стек уведомлений не инициализирован');

	return notifications.push('notification', {
		timeout: options.timeout,
		props: { type, message, action: options.action }
	});
}

export function notifyError(message: string, options?: NotificationOptions) {
	return notify('error', message, options);
}

export function notifySuccess(message: string, options?: NotificationOptions) {
	return notify('success', message, options);
}

export function notifyWarning(message: string, options?: NotificationOptions) {
	return notify('warning', message, options);
}

export function notifyInfo(message: string, options?: NotificationOptions) {
	return notify('info', message, options);
}
