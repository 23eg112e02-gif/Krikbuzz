import { useEffect, useState } from 'react';
import { readAuth } from './lib/api.js';
import { applyTheme, getInitialTheme } from './lib/theme.js';
import { parseHashRoute } from './lib/router.js';
import { HomePage } from './pages/HomePage.jsx';
import { MatchPage } from './pages/MatchPage.jsx';

export default function App() {
  const [auth, setAuth] = useState(readAuth);
  const [theme, setTheme] = useState(getInitialTheme);
  const [route, setRoute] = useState(() => parseHashRoute(typeof window !== 'undefined' ? window.location.hash : ''));

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  const goHome = () => {
    window.location.hash = '#/matches';
  };

  if (route.page === 'match') {
    return (
      <MatchPage
        matchId={route.matchId}
        auth={auth}
        setAuth={setAuth}
        theme={theme}
        onToggleTheme={toggleTheme}
        onBack={goHome}
      />
    );
  }

  return <HomePage theme={theme} onToggleTheme={toggleTheme} />;
}
