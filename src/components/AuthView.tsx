import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Moon,
  Settings2,
  Sparkles,
  Sun,
} from 'lucide-react';
import { signInWithEmail } from '../lib/todoService';
import type { AppMode, AppUser, SupabaseConfig } from '../types/todo';

interface AuthViewProps {
  mode: AppMode;
  supabaseConfig: SupabaseConfig | null;
  theme: 'light' | 'dark';
  allowDemo: boolean;
  onToggleTheme: () => void;
  onOpenConfig: () => void;
  onAuthenticated: (user: AppUser, mode: AppMode) => void;
  onQuickDemo: () => void;
}

export function AuthView({
  mode,
  supabaseConfig,
  theme,
  allowDemo,
  onToggleTheme,
  onOpenConfig,
  onAuthenticated,
  onQuickDemo,
}: AuthViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBackendReady = Boolean(supabaseConfig);
  const effectiveMode: AppMode = isBackendReady && mode === 'supabase' ? 'supabase' : 'demo';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isBackendReady) {
      setError('尚未配置云端服务，请先完成服务配置。');
      return;
    }

    if (password.length < 6) {
      setError('密码长度至少为 6 位');
      return;
    }

    setLoading(true);
    try {
      const user = await signInWithEmail(effectiveMode, email, password);
      onAuthenticated(user, effectiveMode);
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请重试');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-topbar">
        <div className="brand-mark">
          <span className="brand-mark-icon" aria-hidden="true">
            <Check size={17} strokeWidth={2.8} />
          </span>
          <span>Clearlist</span>
        </div>

        <div className="auth-topbar-actions">
          {!isBackendReady && (
            <button
              id="btn-open-supabase-config"
              type="button"
              className="status-pill"
              onClick={onOpenConfig}
            >
              <Settings2 size={13} />
              <span>配置服务</span>
            </button>
          )}

          <button
            id="btn-toggle-theme-auth"
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? '切换深色模式' : '切换浅色模式'}
          >
            {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
          </button>
        </div>
      </header>

      <main className="auth-main">
        <section className="auth-card" aria-labelledby="auth-heading">
          <div className="auth-header">
            <h1 id="auth-heading" className="auth-title">
              欢迎回来
            </h1>
            <p className="auth-subtitle">
              登录你的账号，同步今日待办、进度与每日进展
            </p>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form className="form-stack" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="auth-email" className="field-label">
                邮箱地址
              </label>
              <div className="input-wrap">
                <span className="input-icon" aria-hidden="true">
                  <Mail size={16} />
                </span>
                <input
                  id="auth-email"
                  type="email"
                  className="input has-left-icon"
                  placeholder="name@example.com"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="auth-password" className="field-label">
                密码
              </label>
              <div className="input-wrap">
                <span className="input-icon" aria-hidden="true">
                  <Lock size={16} />
                </span>
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  className="input has-left-icon has-right-btn"
                  placeholder="输入登录密码"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="input-right-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              id="btn-auth-submit"
              type="submit"
              className="btn btn-primary btn-full"
              disabled={loading}
            >
              {loading && <Loader2 size={16} className="spin" />}
              <span>登录</span>
            </button>
          </form>

          {allowDemo && (
            <>
              <div className="auth-divider">或者</div>

              <div className="auth-footer-actions">
                <button
                  id="btn-quick-demo"
                  type="button"
                  className="btn btn-secondary btn-full"
                  onClick={onQuickDemo}
                >
                  <Sparkles size={15} />
                  <span>本地演示体验</span>
                </button>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
