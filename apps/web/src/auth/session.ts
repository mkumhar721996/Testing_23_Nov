import { useEffect, useState } from 'react';

// Seam for the signed-in session. Sign-in through Entra ID (ADR-0005) is delivered
// separately and replaces this with the real access-token source.
let tokenSource: () => Promise<string> = async () => '';
let signInAction: () => void = () => undefined;

export function setAccessTokenSource(source: () => Promise<string>): void {
  tokenSource = source;
}

export function getAccessToken(): Promise<string> {
  return tokenSource();
}

// An empty access token means signed out.
export function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let current = true;
    getAccessToken().then(
      (token) => current && setSignedIn(token !== ''),
      () => current && setSignedIn(false),
    );
    return () => {
      current = false;
    };
  }, []);
  return signedIn;
}

// Seam the identity story fills; does nothing until then.
export function setSignInAction(action: () => void): void {
  signInAction = action;
}

export function signIn(): void {
  signInAction();
}
