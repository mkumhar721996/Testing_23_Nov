export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');

export interface VerifiedIdentity {
  subject: string;
  givenName?: string;
  displayName?: string;
}

export interface TokenVerifier {
  verify(token: string): Promise<VerifiedIdentity>;
}
