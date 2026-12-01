import type { RequestStatus } from '@server/request';

const RUSSIAN_PLURAL_RULES = new Intl.PluralRules('ru');

export function copyToClipboard(value: string): Promise<void> {
	return navigator.clipboard.writeText(value);
}

export function getVerbForm(count: number, singular: string, plural: string): string {
	return RUSSIAN_PLURAL_RULES.select(count) === 'one' ? singular : plural;
}

const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
	waiting: 'Ожидает',
	active: 'Выполняется',
	deferred: 'Отложен',
	completed: 'Выполнен',
	deleted: 'Удалён'
};

export function getRequestStatusLabel(status: RequestStatus): string {
	return REQUEST_STATUS_LABELS[status];
}
