export type TOAuth2ClientConfig = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	authorizationUrl: string;
	tokenUrl: string;
	authorizationMethod: 'header' | 'body';
};

export type TOAuth2AuthorizationParams = { state: string; scopes: string[] };

export type TOAuth2Tokens = { accessToken: string; refreshToken: string; expiresAt: Date };
