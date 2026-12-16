import { useState, type FormEvent } from 'react';
import { Calendar, FolderKanban, ListChecks, Plus, X } from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import type { NewTodoInput, Priority, TodoList } from '../types/todo';

export interface CreateTodoModalPayload {
  todo: NewTodoInput;
  initialSubtasks: string[];
}

interface NewTodoModalProps {
  isOpen: boolean;
  lists: TodoList[];
  defaultListId: string | null;
  defaultDueDate?: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateTodoModalPayload) => Promise<void>;
}

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
];

const PROGRESS_PRESETS = [0, 25, 50, 75, 100];

function getDateOffsetStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatDateISO(d);
}

export function NewTodoModal({
  isOpen,
  lists,
  defaultListId,
  defaultDueDate = '',
  submitting,
  onClose,
  onSubmit,
}: NewTodoModalProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [listId, setListId] = useState<string>(defaultListId ?? lists[0]?.id ?? '');
  const [progress, setProgress] = useState<number>(0);
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [subtasks, setSubtasks] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const todayStr = getDateOffsetStr(0);
  const tomorrowStr = getDateOffsetStr(1);
  const nextWeekStr = getDateOffsetStr(7);

  function addDraftSubtask() {
    const trimmed = subtaskDraft.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [...prev, trimmed]);
    setSubtaskDraft('');
  }

  function removeDraftSubtask(index: number) {
    setSubtasks((prev) => prev.filter((_item, idx) => idx !== index));
  }

  async function submitTodo() {
    const trimmedTitle = title.trim();
    if (!trimmedTitle || submitting) return;

    setError(null);
    try {
      const pendingSubtask = subtaskDraft.trim();
      const allSubtasks = pendingSubtask ? [...subtasks, pendingSubtask] : subtasks;

      await onSubmit({
        todo: {
          list_id: listId || defaultListId || lists[0]?.id || null,
          title: trimmedTitle,
          notes: notes.trim(),
          priority,
          due_date: dueDate || null,
          progress,
        },
        initialSubtasks: allSubtasks,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建待办失败，请重试');
    }
  }

  function handleFormSubmit(e: FormEvent) {
    // Prevent accidental submission when pressing Enter inside text inputs (e.g. subtask builder)
    e.preventDefault();
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-todo-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="modal-card modal-composer-wide">
        <div className="modal-composer-header">
          <div>
            <h2 id="new-todo-modal-title" className="modal-title">
              新建待办
            </h2>
            <p className="modal-desc">左侧编写任务详情与子任务拆解，右侧设置清单、日期与进度</p>
          </div>
          <button
            id="btn-close-new-todo-modal"
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="关闭新建待办弹窗"
          >
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="modal-composer-alert">
            <div className="alert alert-error" style={{ marginBottom: 0 }}>
              {error}
            </div>
          </div>
        )}

        <form
          className="modal-composer-form"
          onSubmit={handleFormSubmit}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void submitTodo();
            }
          }}
        >
          <div className="modal-split-body">
            {/* Left Writing & Subtasks Canvas */}
            <div className="modal-left-canvas">
              <div className="field">
                <label htmlFor="modal-todo-title" className="field-label">
                  任务标题
                </label>
                <input
                  id="modal-todo-title"
                  type="text"
                  className="input modal-title-input"
                  placeholder="准备完成什么事情？"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={160}
                  autoFocus
                  required
                />
              </div>

              <div className="field modal-notes-field">
                <label htmlFor="modal-todo-notes" className="field-label">
                  详细说明 / 笔记
                </label>
                <textarea
                  id="modal-todo-notes"
                  className="modal-notes-textarea tall"
                  placeholder="写下完整背景、执行步骤、关键要点或验收标准（支持多行长文本）..."
                  rows={8}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="field">
                <span className="field-label inline-icon-label">
                  <ListChecks size={14} />
                  <span>子任务拆解（{subtasks.length}）</span>
                </span>

                {subtasks.length > 0 && (
                  <ul className="modal-subtasks-list">
                    {subtasks.map((item, idx) => (
                      <li key={`${item}-${idx}`} className="modal-subtask-chip">
                        <span>{item}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon-xs"
                          onClick={() => removeDraftSubtask(idx)}
                          aria-label={`移除子任务 ${item}`}
                        >
                          <X size={13} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="subtask-add-form">
                  <input
                    id="modal-subtask-input"
                    type="text"
                    className="input input-sm"
                    placeholder="输入子任务后按回车或点击添加..."
                    value={subtaskDraft}
                    onChange={(e) => setSubtaskDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Enter' &&
                        !e.metaKey &&
                        !e.ctrlKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        e.stopPropagation();
                        addDraftSubtask();
                      }
                    }}
                    maxLength={120}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={addDraftSubtask}
                    disabled={!subtaskDraft.trim()}
                  >
                    <Plus size={14} />
                    添加
                  </button>
                </div>
              </div>
            </div>

            {/* Right Properties Sidebar */}
            <aside className="modal-right-props">
              <div className="field">
                <label htmlFor="modal-todo-list" className="field-label">
                  所属清单
                </label>
                <div className="input-wrap">
                  <span className="input-icon" aria-hidden="true">
                    <FolderKanban size={15} />
                  </span>
                  <select
                    id="modal-todo-list"
                    className="input has-left-icon"
                    value={listId || lists[0]?.id || ''}
                    onChange={(e) => setListId(e.target.value)}
                  >
                    {lists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="modal-todo-due" className="field-label">
                  截止日期
                </label>
                <div className="input-wrap">
                  <span className="input-icon" aria-hidden="true">
                    <Calendar size={15} />
                  </span>
                  <input
                    id="modal-todo-due"
                    type="date"
                    className="input has-left-icon"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
                <div className="quick-date-row">
                  <button
                    type="button"
                    className={`preset-btn ${dueDate === todayStr ? 'is-active' : ''}`}
                    onClick={() => setDueDate(todayStr)}
                  >
                    今天
                  </button>
                  <button
                    type="button"
                    className={`preset-btn ${dueDate === tomorrowStr ? 'is-active' : ''}`}
                    onClick={() => setDueDate(tomorrowStr)}
                  >
                    明天
                  </button>
                  <button
                    type="button"
                    className={`preset-btn ${dueDate === nextWeekStr ? 'is-active' : ''}`}
                    onClick={() => setDueDate(nextWeekStr)}
                  >
                    下周
                  </button>
                  {dueDate && (
                    <button
                      type="button"
                      className="preset-btn"
                      onClick={() => setDueDate('')}
                    >
                      清除
                    </button>
                  )}
                </div>
              </div>

              <div className="field">
                <span className="field-label">优先级</span>
                <div className="priority-group full" role="group" aria-label="优先级">
                  {PRIORITIES.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={`priority-btn ${priority === item.value ? 'is-active' : ''}`}
                      onClick={() => setPriority(item.value)}
                    >
                      <span className={`priority-dot ${item.value}`} aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="modal-todo-progress" className="field-label">
                    初始进度
                  </label>
                  <strong className="modal-progress-val">{progress}%</strong>
                </div>
                <input
                  id="modal-todo-progress"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="progress-slider"
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                />
                <div className="progress-presets">
                  {PROGRESS_PRESETS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      className={`preset-btn ${progress === val ? 'is-active' : ''}`}
                      onClick={() => setProgress(val)}
                    >
                      {val}%
                    </button>
                  ))}
                </div>
              </div>
            </aside>
          </div>

          <footer className="modal-composer-footer">
            <span className="modal-shortcut-hint">Ctrl/⌘ + Enter 快速保存</span>
            <div className="modal-actions-right">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                取消
              </button>
              <button
                id="btn-submit-new-todo"
                type="button"
                className="btn btn-primary"
                onClick={() => void submitTodo()}
                disabled={!title.trim() || submitting}
              >
                {submitting ? '创建中...' : '创建待办'}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}
