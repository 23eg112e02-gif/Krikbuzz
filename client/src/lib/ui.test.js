import { describe, expect, it } from 'vitest';
import { tabLabel } from '../components/BottomNav.jsx';
import { teamColor, teamInitials } from './teams.js';

describe('tabLabel', () => {
  it('shows Account when logged in and Login otherwise', () => {
    expect(tabLabel('account', null)).toBe('Login');
    expect(tabLabel('account', { token: 't', user: { name: 'Fan' } })).toBe('Account');
    expect(tabLabel('feed', null)).toBe('Live');
  });
});

describe('team helpers', () => {
  it('derives initials and stable colors for teams', () => {
    expect(teamInitials('Hyderabad Hawks')).toBe('HH');
    expect(teamInitials('Mumbai Mariners')).toBe('MM');
    expect(teamInitials('Royals')).toBe('RO');
    expect(teamColor('Hyderabad Hawks').bg).toBe('#0f766e');
    expect(teamColor('Custom XI').bg).toBe(teamColor('Custom XI').bg);
  });
});
