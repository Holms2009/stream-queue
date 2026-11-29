import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestPasswordReset, resetPassword } from '@server/auth/password';
import { verifyResetToken } from '@server/auth/tokens';
import { actions, load } from '../../../routes/reset-password/+page.server';
import { actions as forgotActions } from '../../../routes/forgot-password/+page.server';
import { PASSWORD_RESET } from '../../mock/password-reset';

vi.mock('@server/auth/password', () => ({
	resetPassword: vi.fn(),
	requestPasswordReset: vi.fn()
}));
vi.mock('@server/auth/tokens', () => ({ verifyResetToken: vi.fn() }));

function loadEvent(url: string) {
	return { url: new URL(url) } as Parameters<typeof load>[0];
}

function actionEvent(
	token = PASSWORD_RESET.token,
	password = PASSWORD_RESET.newPassword,
	confirmPassword = password
) {
	const form = new FormData();
	form.set('token', token);
	form.set('password', password);
	form.set('confirmPassword', confirmPassword);
	return {
		request: new Request(PASSWORD_RESET.resetPageUrl, { method: 'POST', body: form })
	} as Parameters<typeof actions.default>[0];
}

describe('страница установки пароля: сервер', () => {
	beforeEach(() => vi.resetAllMocks());

	it('показывает форму для действительного токена', async () => {
		vi.mocked(verifyResetToken).mockResolvedValue({ userId: PASSWORD_RESET.userId } as Awaited<
			ReturnType<typeof verifyResetToken>
		>);
		expect(await load(loadEvent(PASSWORD_RESET.resetPageUrl))).toEqual({ status: 'valid-token' });
		expect(verifyResetToken).toHaveBeenCalledExactlyOnceWith(PASSWORD_RESET.token);
	});

	it('отклоняет отсутствующий, недействительный и просроченный токен', async () => {
		expect(await load(loadEvent(PASSWORD_RESET.origin))).toEqual({ status: 'invalid-token' });
		vi.mocked(verifyResetToken).mockResolvedValue(null);
		expect(await load(loadEvent(PASSWORD_RESET.resetPageUrl))).toEqual({ status: 'invalid-token' });
	});

	it('возвращает ошибку при сбое проверки токена', async () => {
		vi.mocked(verifyResetToken).mockRejectedValue(new Error(PASSWORD_RESET.errorMessage));
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		try {
			expect(await load(loadEvent(PASSWORD_RESET.resetPageUrl))).toEqual({ status: 'error' });
		} finally {
			log.mockRestore();
		}
	});

	it('передаёт данные в сценарий и возвращает успех', async () => {
		vi.mocked(resetPassword).mockResolvedValue({ success: true });
		expect(await actions.default(actionEvent())).toEqual({ status: 'success' });
		expect(resetPassword).toHaveBeenCalledExactlyOnceWith(PASSWORD_RESET.token, {
			password: PASSWORD_RESET.newPassword,
			confirmPassword: PASSWORD_RESET.newPassword
		});
	});

	it.each([
		{
			password: PASSWORD_RESET.shortPassword,
			confirmPassword: PASSWORD_RESET.shortPassword,
			field: 'password'
		},
		{
			password: PASSWORD_RESET.newPassword,
			confirmPassword: PASSWORD_RESET.differentPassword,
			field: 'confirmPassword'
		}
	])(
		'возвращает ошибку поля $field и не меняет пароль',
		async ({ password, confirmPassword, field }) => {
			const result = await actions.default(
				actionEvent(PASSWORD_RESET.token, password, confirmPassword)
			);
			expect(result).toMatchObject({
				status: 400,
				data: { status: 'invalid', errors: { fieldErrors: { [field]: expect.any(Array) } } }
			});
			expect(resetPassword).not.toHaveBeenCalled();
		}
	);

	it('возвращает ошибку недействительного токена', async () => {
		vi.mocked(resetPassword).mockResolvedValue({ success: false, reason: 'invalid-token' });
		expect(await actions.default(actionEvent())).toMatchObject({
			status: 400,
			data: { status: 'invalid-token' }
		});
		expect(await actions.default(actionEvent(''))).toMatchObject({
			status: 400,
			data: { status: 'invalid-token' }
		});
	});

	it('возвращает ошибку сервера при сбое сценария', async () => {
		vi.mocked(resetPassword).mockRejectedValue(new Error(PASSWORD_RESET.errorMessage));
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		try {
			expect(await actions.default(actionEvent())).toMatchObject({
				status: 500,
				data: { status: 'error' }
			});
		} finally {
			log.mockRestore();
		}
	});
});

describe('обработчик запроса сброса пароля', () => {
	beforeEach(() => vi.resetAllMocks());

	function event(email: string) {
		const form = new FormData();
		form.set('email', email);
		return {
			request: new Request(PASSWORD_RESET.origin, { method: 'POST', body: form }),
			url: new URL(PASSWORD_RESET.origin)
		} as Parameters<typeof forgotActions.default>[0];
	}

	it.each(PASSWORD_RESET.invalidEmails)(
		'отклоняет некорректную почту $email',
		async ({ email, error }) => {
			expect(await forgotActions.default(event(email))).toMatchObject({
				status: 400,
				data: { errors: { fieldErrors: { email: [error] } } }
			});
			expect(requestPasswordReset).not.toHaveBeenCalled();
		}
	);

	it('нормализует почту перед поиском', async () => {
		vi.mocked(requestPasswordReset).mockResolvedValue({ success: true });
		await forgotActions.default(event(PASSWORD_RESET.unnormalizedEmail));
		expect(requestPasswordReset).toHaveBeenCalledExactlyOnceWith(
			{ email: PASSWORD_RESET.email },
			PASSWORD_RESET.origin
		);
	});
});
