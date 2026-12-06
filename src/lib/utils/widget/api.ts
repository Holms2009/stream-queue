import type { WidgetType } from './validation';

export async function issueWidgetKey(widgetType: WidgetType): Promise<string> {
	const response = await fetch('/api/widgets/key', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ widgetType })
	});

	if (!response.ok) throw new Error('Не удалось создать ссылку виджета');

	const { token }: { token: string } = await response.json();

	return token;
}
