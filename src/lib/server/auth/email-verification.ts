import { withTransaction } from '@db';
import { deleteEmailVerifyTokens, getEmailVerifyToken } from '@db/actions/emailVerify';
import { getUserByID, updateUser } from '@db/actions/user';
import { sendEmailVerifyLink } from '@server/email/actions/auth';
import { createEmailVerificationToken, hashToken } from './tokens';

export async function sendEmailVerification({
	userId,
	email,
	origin
}: {
	userId: number;
	email: string;
	origin: string;
}): Promise<boolean> {
	const token = await createEmailVerificationToken(userId);

	if (!token) return false;

	await sendEmailVerifyLink({ email, token, origin });
	return true;
}

export async function resendEmailVerification(
	userId: number,
	origin: string
): Promise<'sent' | 'not_found' | 'already_verified'> {
	const user = await getUserByID(userId);

	if (!user) return 'not_found';
	if (user.emailVerified) return 'already_verified';

	const sent = await sendEmailVerification({ userId: user.id, email: user.email, origin });

	return sent ? 'sent' : 'already_verified';
}

export async function confirmEmail(token: string) {
	return await confirmEmailByTokenHash(hashToken(token));
}

export async function confirmEmailByTokenHash(
	tokenHash: string
): Promise<{ status: 'invalid-token' | 'expired-token' | 'success' }> {
	return await withTransaction(async (transaction) => {
		const foundToken = await getEmailVerifyToken(tokenHash, transaction);

		if (!foundToken) return { status: 'invalid-token' };

		const user = await getUserByID(foundToken.userId, transaction, true);

		if (!user) return { status: 'invalid-token' };

		const token = await getEmailVerifyToken(tokenHash, transaction, true);

		if (!token) return { status: 'invalid-token' };
		if (token.expiresAt <= new Date()) return { status: 'expired-token' };

		await updateUser(token.userId, { emailVerified: true }, transaction);
		await deleteEmailVerifyTokens(token.userId, transaction);

		return { status: 'success' };
	});
}
