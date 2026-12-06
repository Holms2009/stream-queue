import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hash } from '@node-rs/argon2';

import { consumePasswordResetToken, getPasswordResetToken } from '@db/actions/passwordReset';
import { getUserByEmail, getUserByID, updateUser } from '@db/actions/user';
import { requestPasswordReset, resetPassword } from '@server/auth/password';
import { createPasswordResetToken, hashToken } from '@server/auth/tokens';
import { sendResetPasswordLink } from '@server/email/actions/auth';
import { PASSWORD_RESET } from '../../../mock/password-reset';

vi.mock('@db', () => ({ db: { transaction: (callback: (tx: object) => unknown) => callback({}) } }));
vi.mock('@db/actions/passwordReset', () => ({
	consumePasswordResetToken: vi.fn(),
	getPasswordResetToken: vi.fn()
}));
vi.mock('@db/actions/session', () => ({ deleteUserSessions: vi.fn() }));
vi.mock('@node-rs/argon2', () => ({ hash: vi.fn(), verify: vi.fn() }));
vi.mock('@db/actions/user', () => ({
	getUserByEmail: vi.fn(),
	getUserByID: vi.fn(),
	updateUser: vi.fn()
}));
vi.mock('@server/auth/tokens', () => ({ createPasswordResetToken: vi.fn(), hashToken: vi.fn() }));
vi.mock('@server/email/actions/auth', () => ({ sendResetPasswordLink: vi.fn() }));

describe('requestPasswordReset', () => {
	beforeEach(() => vi.resetAllMocks());
	afterEach(() => vi.restoreAllMocks());

	it('создаёт токен и отправляет письмо существующему пользователю', async () => {
		vi.mocked(getUserByEmail).mockResolvedValue(PASSWORD_RESET.account);
		vi.mocked(createPasswordResetToken).mockResolvedValue(PASSWORD_RESET.token);

		const result = await requestPasswordReset(
			{ email: PASSWORD_RESET.email },
			PASSWORD_RESET.origin
		);

		expect(result).toEqual({ success: true });
		expect(getUserByEmail).toHaveBeenCalledExactlyOnceWith(PASSWORD_RESET.email);
		expect(createPasswordResetToken).toHaveBeenCalledExactlyOnceWith(PASSWORD_RESET.account.id);
		expect(sendResetPasswordLink).toHaveBeenCalledExactlyOnceWith({
			email: PASSWORD_RESET.account.email,
			token: PASSWORD_RESET.token,
			origin: PASSWORD_RESET.origin
		});
	});

	it('возвращает успех для неизвестной почты без создания токена и отправки письма', async () => {
		vi.mocked(getUserByEmail).mockResolvedValue(null);

		const result = await requestPasswordReset(
			{ email: PASSWORD_RESET.email },
			PASSWORD_RESET.origin
		);

		expect(result).toEqual({ success: true });
		expect(createPasswordResetToken).not.toHaveBeenCalled();
		expect(sendResetPasswordLink).not.toHaveBeenCalled();
	});

	it('логирует ошибку письма и возвращает успех', async () => {
		vi.mocked(getUserByEmail).mockResolvedValue(PASSWORD_RESET.account);
		vi.mocked(createPasswordResetToken).mockResolvedValue(PASSWORD_RESET.token);
		const error = new Error(PASSWORD_RESET.errorMessage);
		vi.mocked(sendResetPasswordLink).mockRejectedValue(error);
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});

		const result = await requestPasswordReset(
			{ email: PASSWORD_RESET.email },
			PASSWORD_RESET.origin
		);

		expect(result).toEqual({ success: true });
		expect(log).toHaveBeenCalledExactlyOnceWith('Ошибка отправки письма сброса пароля:', error);
	});

	it('передаёт ошибку поиска пользователя', async () => {
		vi.mocked(getUserByEmail).mockRejectedValue(new Error(PASSWORD_RESET.errorMessage));

		await expect(
			requestPasswordReset({ email: PASSWORD_RESET.email }, PASSWORD_RESET.origin)
		).rejects.toThrow(PASSWORD_RESET.errorMessage);
		expect(createPasswordResetToken).not.toHaveBeenCalled();
		expect(sendResetPasswordLink).not.toHaveBeenCalled();
	});

	it('передаёт ошибку создания токена и не отправляет письмо', async () => {
		vi.mocked(getUserByEmail).mockResolvedValue(PASSWORD_RESET.account);
		vi.mocked(createPasswordResetToken).mockRejectedValue(new Error(PASSWORD_RESET.errorMessage));

		await expect(
			requestPasswordReset({ email: PASSWORD_RESET.email }, PASSWORD_RESET.origin)
		).rejects.toThrow(PASSWORD_RESET.errorMessage);
		expect(sendResetPasswordLink).not.toHaveBeenCalled();
	});
});

describe('resetPassword', () => {
	beforeEach(() => {
		vi.resetAllMocks();
		vi.mocked(hashToken).mockReturnValue(PASSWORD_RESET.tokenHash);
		vi.mocked(hash).mockResolvedValue(PASSWORD_RESET.newPasswordHash);
	});

	it('хеширует пароль и токен и обновляет пароль', async () => {
		vi.mocked(getPasswordResetToken).mockResolvedValue({
			userId: PASSWORD_RESET.account.id
		} as NonNullable<Awaited<ReturnType<typeof getPasswordResetToken>>>);
		vi.mocked(getUserByID).mockResolvedValue(PASSWORD_RESET.account);
		vi.mocked(consumePasswordResetToken).mockResolvedValue({ id: 'token-id' });

		const result = await resetPassword(PASSWORD_RESET.token, {
			password: PASSWORD_RESET.newPassword,
			confirmPassword: PASSWORD_RESET.newPassword
		});

		expect(result).toEqual({ success: true });
		expect(hash).toHaveBeenCalledExactlyOnceWith(PASSWORD_RESET.newPassword, expect.any(Object));
		expect(hashToken).toHaveBeenCalledExactlyOnceWith(PASSWORD_RESET.token);
		expect(getPasswordResetToken).toHaveBeenCalledExactlyOnceWith(
			PASSWORD_RESET.tokenHash,
			expect.any(Object)
		);
		expect(updateUser).toHaveBeenCalledExactlyOnceWith(
			PASSWORD_RESET.account.id,
			{ passwordHash: PASSWORD_RESET.newPasswordHash },
			expect.any(Object)
		);
	});

	it('возвращает ошибку недействительного токена', async () => {
		vi.mocked(getPasswordResetToken).mockResolvedValue(null);

		const result = await resetPassword(PASSWORD_RESET.token, {
			password: PASSWORD_RESET.newPassword,
			confirmPassword: PASSWORD_RESET.newPassword
		});

		expect(result).toEqual({ success: false, reason: 'invalid-token' });
	});
});
