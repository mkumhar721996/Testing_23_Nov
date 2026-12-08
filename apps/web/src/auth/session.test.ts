import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setAccessTokenSource, setSignInAction, signIn, useSignedIn } from './session';

afterEach(() => {
  setAccessTokenSource(async () => '');
  setSignInAction(() => undefined);
});

describe('session', () => {
  it('is signed out with the default empty token', async () => {
    const { result } = renderHook(() => useSignedIn());
    expect(result.current).toBe(false);
    await Promise.resolve();
    expect(result.current).toBe(false);
  });

  it('is signed in once a token is available', async () => {
    setAccessTokenSource(async () => 'token');
    const { result } = renderHook(() => useSignedIn());
    expect(result.current).toBe(false);
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('runs the sign-in action the identity story supplies', () => {
    const action = vi.fn();
    setSignInAction(action);
    signIn();
    expect(action).toHaveBeenCalledOnce();
  });
});
