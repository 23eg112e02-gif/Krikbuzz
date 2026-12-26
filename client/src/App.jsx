import { useEffect, useState } from 'react';
import { readAuth } from './lib/api.js';
import { applyTheme, getInitialTheme } from './lib/theme.js';
import { MatchPage } from './pages/MatchPage.jsx';

export default function App() {
  const [auth, setAuth] = useState(readAuth);
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'));

  return (
    <MatchPage
      matchId="demo"
      auth={auth}
      setAuth={setAuth}
      theme={theme}
      onToggleTheme={toggleTheme}
    />
  );
}
