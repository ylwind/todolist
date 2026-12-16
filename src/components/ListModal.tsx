import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { NewTodoListInput, TodoList } from '../types/todo';

interface ListModalProps {
  isOpen: boolean;
  initialList?: TodoList | null;
  onClose: () => void;
  onSubmit: (input: NewTodoListInput) => Promise<void>;
}

export function ListModal({ isOpen, initialList, onClose, onSubmit }: ListModalProps) {
  const [title, setTitle] = useState(initialList?.title ?? '');
  const [description, setDescription] = useState(initialList?.description ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || saving) return;

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        title: trimmed,
        description: description.trim(),
        visibility: 'private',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存清单失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="list-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="list-modal-title" className="modal-title">
              {initialList ? '编辑清单' : '新建待办清单'}
            </h2>
            <p className="modal-desc">按项目、主题或生活场景组织你的个人待办任务。</p>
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

        {error && <div className="alert alert-error">{error}</div>}

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="list-title-input" className="field-label">
              清单名称
            </label>
            <input
              id="list-title-input"
              type="text"
              className="input"
              placeholder="例如：工作项目、学习计划、个人事务"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={60}
              autoFocus
              required
            />
          </div>

          <div className="field">
            <label htmlFor="list-desc-input" className="field-label">
              简介（可选）
            </label>
            <input
              id="list-desc-input"
              type="text"
              className="input"
              placeholder="简短说明这份清单的目标..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={160}
            />
          </div>

          <div className="modal-actions">
            <div className="modal-actions-right">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                取消
              </button>
              <button
                id="btn-save-list"
                type="submit"
                className="btn btn-primary"
                disabled={!title.trim() || saving}
              >
                {initialList ? '保存修改' : '创建清单'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
