import { teamColor, teamInitials } from '../lib/teams.js';

export function TeamBadge({ name, size = 'md' }) {
  const color = teamColor(name);
  const initials = teamInitials(name);
  return (
    <span
      className={`team-badge team-badge-${size}`}
      style={{ backgroundColor: color.bg, color: color.fg }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
