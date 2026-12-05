import type { ChangePasswordData } from './validation';

export async function logout(): Promise<void> {
	const response = await fetch('/api/logout', { method: 'POST' });

	if (!response.ok) throw new Error('Не удалось выйти из аккаунта');
}

export async function resendEmailVerification(): Promise<{ status: 'sent' | 'already_verified' }> {
	const response = await fetch('/api/email-verification', { method: 'POST' });

	if (!response.ok) throw new Error('Не удалось отправить письмо');

	const { status } = await response.json();

	if (status !== 'sent' && status !== 'already_verified') {
		throw new Error('Неожиданный ответ сервера');
	}

	return { status };
}

export async function changePassword(
	data: ChangePasswordData
): Promise<
	| { success: true }
	| {
			success: false;
			errors: Partial<Record<keyof ChangePasswordData, string[]>>;
			message?: string;
	  }
> {
	const response = await fetch('/api/password', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(data)
	});

	if (response.status === 400) {
		const result = await response.json();
		if (result.error === 'Неверный текущий пароль.') {
			return { success: false, errors: { currentPassword: [result.error] } };
		}
		return { success: false, errors: result.errors?.fieldErrors ?? {}, message: result.error };
	}

	if (!response.ok || response.redirected) throw new Error('Не удалось изменить пароль');

	return { success: true };
}
