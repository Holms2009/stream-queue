import { hash, verify } from '@node-rs/argon2';
import { sendResetPasswordLink } from '@server/email/actions/auth';

import { withTransaction } from '@db';
import { consumePasswordResetToken, getPasswordResetToken } from '@db/actions/passwordReset';
import { deleteUserSessions } from '@db/actions/session';
import { getUserByEmail, getUserByID, updateUser } from '@db/actions/user';

import type {
	ChangePasswordData,
	PasswordResetRequestData,
	ResetPasswordData
} from '../../utils/auth/validation';
import { createPasswordResetToken, hashToken } from './tokens';

export async function hashPassword(password: string): Promise<string> {
	return await hash(password, { memoryCost: 19456, timeCost: 2, outputLen: 32, parallelism: 1 });
}

export async function verifyPasswordHash(hash: string, password: string): Promise<boolean> {
	return await verify(hash, password);
}

export async function changePassword(userId: number, sessionId: string, data: ChangePasswordData) {
	return await withTransaction(async (transaction) => {
		const user = await getUserByID(userId, transaction, true);
		if (!user || !(await verifyPasswordHash(user.passwordHash, data.currentPassword))) return false;

		const passwordHash = await hashPassword(data.password);
		await updateUser(userId, { passwordHash }, transaction);
		await deleteUserSessions({ userId, transaction, exceptions: [sessionId] });
		return true;
	});
}

export async function requestPasswordReset({ email }: PasswordResetRequestData, origin: string) {
	const user = await getUserByEmail(email);

	if (!user) return { success: true as const };

	const token = await createPasswordResetToken(user.id);

	try {
		await sendResetPasswordLink({ email: user.email, token, origin });
	} catch (error) {
		console.error('Ошибка отправки письма сброса пароля:', error);
	}

	return { success: true as const };
}

export async function resetPassword(token: string, { password }: ResetPasswordData) {
	const passwordHash = await hashPassword(password);
	const updated = await resetPasswordByTokenHash(hashToken(token), passwordHash);

	if (!updated) return { success: false as const, reason: 'invalid-token' as const };

	return { success: true as const };
}

export async function resetPasswordByTokenHash(tokenHash: string, passwordHash: string) {
	return await withTransaction(async (transaction) => {
		const token = await getPasswordResetToken(tokenHash, transaction);

		if (!token) return false;

		const user = await getUserByID(token.userId, transaction, true);

		if (!user) return false;

		const consumedToken = await consumePasswordResetToken(user.id, tokenHash, transaction);

		if (!consumedToken) return false;

		await updateUser(user.id, { passwordHash }, transaction);
		await deleteUserSessions({ userId: user.id, transaction });

		return true;
	});
}
