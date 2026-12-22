export type ServiceConnection =
	| { status: 'disconnected' }
	| { status: 'connected' | 'revoked'; name: string };

export type AuthorizationResult = 'connected' | 'denied' | 'error';

export type ServiceAuthorization = {
	open: () => boolean;
	close: () => void;
};
