import { getUserByEmail } from '@db/actions/user';
import type { LoginData } from '../../utils/auth/validation';
import type { AppErrors } from '../../utils/errors';
import { verifyPasswordHash } from './password';

export async function loginUser({ email, password }: LoginData) {
	const user = await getUserByEmail(email);

	if (!user || !(await verifyPasswordHash(user.passwordHash, password))) {
		return {
			success: false as const,
			reason: 'invalid-credentials' as const,
			errors: { formErrors: ['Неверная почта или пароль'], fieldErrors: {} } satisfies AppErrors
		};
	}

	return { success: true as const, userId: user.id };
}
