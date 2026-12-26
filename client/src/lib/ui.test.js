import { describe, expect, it } from 'vitest';
import { tabLabel } from '../App.jsx';

describe('tabLabel', () => {
  it('shows Account when logged in and Login otherwise', () => {
    expect(tabLabel('account', null)).toBe('Login');
    expect(tabLabel('account', { token: 't', user: { name: 'Fan' } })).toBe('Account');
    expect(tabLabel('feed', null)).toBe('Feed');
  });
});
