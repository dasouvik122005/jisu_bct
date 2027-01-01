import { TestBed } from '@angular/core/testing';
import { AuthTokenStore } from './auth-token.store';

const createToken = (expiration: number) => {
  const payload = btoa(JSON.stringify({ exp: expiration }))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `header.${payload}.signature`;
};

describe('AuthTokenStore', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('keeps a token only while its expiry is still in the future', () => {
    localStorage.setItem('token', createToken(Math.floor(Date.now() / 1000) + 60));
    const store = TestBed.inject(AuthTokenStore);

    expect(store.getToken()).toBe(localStorage.getItem('token'));
    expect(store.isLoggedIn()).toBe(true);
  });

  it('removes an expired token and clears logged-in state', () => {
    localStorage.setItem('token', createToken(Math.floor(Date.now() / 1000) - 1));
    const store = TestBed.inject(AuthTokenStore);

    expect(store.getToken()).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(store.isLoggedIn()).toBe(false);
  });
});
