export async function resendEmailVerification(): Promise<{ status: 'sent' | 'already_verified' }> {
	const response = await fetch('/api/email-verification', { method: 'POST' });

	if (!response.ok) throw new Error('Не удалось отправить письмо');

	const { status } = await response.json();

	if (status !== 'sent' && status !== 'already_verified') {
		throw new Error('Неожиданный ответ сервера');
	}

	return { status };
}
