import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthView } from './components/AuthView';
import { SupabaseConfigModal } from './components/SupabaseConfigModal';
import { TodoWorkspace } from './components/TodoWorkspace';
import { demoStore } from './lib/demoStore';
import { getSupabaseClient, getSupabaseConfig } from './lib/supabase';
import { mapSupabaseUser, signOutUser } from './lib/todoService';
import type { AppMode, AppUser, SupabaseConfig } from './types/todo';

const THEME_STORAGE_KEY = 'clearlist_theme';
const ALLOW_DEMO = import.meta.env.DEV;

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage read errors
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function App() {
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig | null>(() =>
    getSupabaseConfig()
  );
  const [mode, setMode] = useState<AppMode>(() =>
    !ALLOW_DEMO || getSupabaseConfig() ? 'supabase' : 'demo'
  );
  const [user, setUser] = useState<AppUser | null>(() =>
    ALLOW_DEMO && !getSupabaseConfig() ? demoStore.getSession() : null
  );
  const [bootstrapping, setBootstrapping] = useState<boolean>(() =>
    Boolean(getSupabaseConfig())
  );
  const [configOpen, setConfigOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    if (mode !== 'supabase') return;

    const client = getSupabaseClient();
    if (!client) return;

    let active = true;
    void client.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(mapSupabaseUser(data.session?.user ?? null));
      setBootstrapping(false);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(mapSupabaseUser(session?.user ?? null));
      setBootstrapping(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [mode, supabaseConfig]);

  function handleToggleTheme() {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }

  function handleQuickDemo() {
    if (!ALLOW_DEMO) return;
    const demoUser = demoStore.signInQuickDemo();
    setMode('demo');
    setUser(demoUser);
    setBootstrapping(false);
  }

  async function handleSignOut() {
    await signOutUser(mode);
    setUser(null);
    if (supabaseConfig || !ALLOW_DEMO) {
      setMode('supabase');
    }
  }

  function handleConfigSaved(nextConfig: SupabaseConfig | null) {
    setSupabaseConfig(nextConfig);
    if (nextConfig) {
      if (mode === 'demo') {
        demoStore.signOut();
        setUser(null);
      }
      setBootstrapping(true);
      setMode('supabase');
    } else {
      setUser(null);
      setBootstrapping(false);
      setMode(ALLOW_DEMO ? 'demo' : 'supabase');
    }
  }

  if (bootstrapping) {
    return (
      <div className="loading-screen">
        <Loader2 size={24} className="spin" />
        <span>正在加载...</span>
      </div>
    );
  }

  return (
    <>
      {user ? (
        <TodoWorkspace
          key={`${mode}:${user.id}`}
          user={user}
          mode={mode}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onOpenConfig={() => setConfigOpen(true)}
          onSignOut={() => void handleSignOut()}
        />
      ) : (
        <AuthView
          mode={mode}
          supabaseConfig={supabaseConfig}
          theme={theme}
          allowDemo={ALLOW_DEMO}
          onToggleTheme={handleToggleTheme}
          onOpenConfig={() => setConfigOpen(true)}
          onAuthenticated={(authedUser, authedMode) => {
            setMode(authedMode);
            setUser(authedUser);
          }}
          onQuickDemo={handleQuickDemo}
        />
      )}

      <SupabaseConfigModal
        isOpen={configOpen}
        onClose={() => setConfigOpen(false)}
        onSaved={handleConfigSaved}
      />
    </>
  );
}

export default App;
