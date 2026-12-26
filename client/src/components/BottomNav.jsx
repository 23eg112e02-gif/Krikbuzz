import { TabIcon } from './Icons.jsx';

export function tabLabel(name, auth) {
  if (name === 'account') return auth ? 'Account' : 'Login';
  if (name === 'feed') return 'Live';
  return name[0].toUpperCase() + name.slice(1);
}

function compactTabLabel(name, auth) {
  if (name === 'scorecard') return 'Card';
  return tabLabel(name, auth);
}

export function BottomNav({ tabs, activeTab, onSelect, auth }) {
  return (
    <nav className="bottom-nav" aria-label="Main sections" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map((name) => (
        <button
          key={name}
          type="button"
          className={activeTab === name ? 'active' : ''}
          aria-current={activeTab === name ? 'page' : undefined}
          aria-label={tabLabel(name, auth)}
          onClick={() => onSelect(name)}
        >
          <TabIcon name={name} />
          <span>{compactTabLabel(name, auth)}</span>
        </button>
      ))}
    </nav>
  );
}
