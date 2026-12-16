import { useState, type FormEvent } from 'react';
import { Database, X } from 'lucide-react';
import {
  clearLocalSupabaseConfig,
  getSupabaseConfig,
  saveLocalSupabaseConfig,
} from '../lib/supabase';
import type { SupabaseConfig } from '../types/todo';

interface SupabaseConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (config: SupabaseConfig | null) => void;
}

export function SupabaseConfigModal({
  isOpen,
  onClose,
  onSaved,
}: SupabaseConfigModalProps) {
  const existing = getSupabaseConfig();
  const [url, setUrl] = useState(existing?.url ?? '');
  const [anonKey, setAnonKey] = useState(existing?.anonKey ?? '');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isFromEnv = existing?.source === 'env';

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const saved = saveLocalSupabaseConfig(url, anonKey);
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存配置失败');
    }
  }

  function handleClear() {
    clearLocalSupabaseConfig();
    setUrl('');
    setAnonKey('');
    setError(null);
    onSaved(getSupabaseConfig());
    onClose();
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supabase-config-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="supabase-config-title" className="modal-title">
              连接 Supabase 项目
            </h2>
            <p className="modal-desc">
              填入项目 URL 与 Anon Public Key 即可启用真实登录与云端同步。
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="关闭窗口"
          >
            <X size={18} />
          </button>
        </div>

        {isFromEnv && (
          <div className="alert alert-success">
            <Database size={16} />
            <span>当前已通过环境变量（.env）自动加载 Supabase 配置。</span>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="supabase-url-input" className="field-label">
              Project URL
            </label>
            <input
              id="supabase-url-input"
              type="url"
              className="input"
              placeholder="https://xxxxx.supabase.co"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={isFromEnv}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="supabase-key-input" className="field-label">
              Anon Public Key
            </label>
            <input
              id="supabase-key-input"
              type="password"
              className="input"
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
              disabled={isFromEnv}
              required
            />
          </div>

          <div className="code-hint">
            首次使用请在 Supabase Dashboard 的 <strong>SQL Editor</strong> 中运行仓库里的{' '}
            <code>supabase/schema.sql</code>，以创建 <code>todos</code> 表与 RLS 权限策略。
          </div>

          <div className="modal-actions">
            {existing?.source === 'local' && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-sm"
                onClick={handleClear}
              >
                清除本地配置
              </button>
            )}
            <div className="modal-actions-right">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                取消
              </button>
              {!isFromEnv && (
                <button type="submit" className="btn btn-primary">
                  保存并连接
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
