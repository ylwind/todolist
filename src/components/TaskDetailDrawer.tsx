import { useState, type FormEvent } from 'react';
import {
  Calendar,
  Check,
  ListChecks,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppUser,
  Priority,
  Todo,
  TodoComment,
  TodoStatus,
  TodoSubtask,
  UpdateTodoInput,
} from '../types/todo';

interface TaskDetailDrawerProps {
  todo: Todo | null;
  currentUser: AppUser | null;
  isOwner: boolean;
  subtasks: TodoSubtask[];
  comments: TodoComment[];
  onClose: () => void;
  onUpdateTodo: (id: string, patch: UpdateTodoInput) => Promise<void>;
  onDeleteTodo: (todo: Todo) => void;
  onAddSubtask: (todoId: string, title: string) => Promise<void>;
  onToggleSubtask: (subtask: TodoSubtask) => Promise<void>;
  onDeleteSubtask: (subtask: TodoSubtask) => Promise<void>;
  onAddComment: (todoId: string, content: string) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
}

const STATUS_OPTIONS: { value: TodoStatus; label: string }[] = [
  { value: 'todo', label: '待开始' },
  { value: 'in_progress', label: '进行中' },
  { value: 'done', label: '已完成' },
];

const PROGRESS_PRESETS = [0, 25, 50, 75, 100];

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16);
  }
}

export function TaskDetailDrawer({
  todo,
  currentUser,
  isOwner,
  subtasks,
  comments,
  onClose,
  onUpdateTodo,
  onDeleteTodo,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onAddComment,
  onDeleteComment,
}: TaskDetailDrawerProps) {
  const [title, setTitle] = useState(todo?.title ?? '');
  const [notes, setNotes] = useState(todo?.notes ?? '');
  const [priority, setPriority] = useState<Priority>(todo?.priority ?? 'medium');
  const [dueDate, setDueDate] = useState(todo?.due_date ?? '');
  const [progressDraft, setProgressDraft] = useState(todo?.progress ?? 0);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [commentText, setCommentText] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [addingSubtask, setAddingSubtask] = useState(false);

  if (!todo) return null;
  const activeTodo = todo;

  const dirtyMeta =
    title.trim() !== activeTodo.title ||
    notes.trim() !== activeTodo.notes ||
    priority !== activeTodo.priority ||
    (dueDate || null) !== activeTodo.due_date;

  const completedSubtasks = subtasks.filter((s) => s.completed).length;

  async function handleSaveMeta(e: FormEvent) {
    e.preventDefault();
    if (!isOwner || !title.trim() || savingMeta) return;
    setSavingMeta(true);
    try {
      await onUpdateTodo(activeTodo.id, {
        title: title.trim(),
        notes: notes.trim(),
        priority,
        due_date: dueDate || null,
      });
    } finally {
      setSavingMeta(false);
    }
  }

  async function handleProgressCommit(nextProgress: number) {
    setProgressDraft(nextProgress);
    if (!isOwner) return;
    await onUpdateTodo(activeTodo.id, { progress: nextProgress });
  }

  async function handleStatusChange(nextStatus: TodoStatus) {
    if (!isOwner) return;
    const nextProgress =
      nextStatus === 'done'
        ? 100
        : nextStatus === 'todo'
          ? 0
          : progressDraft === 0 || progressDraft === 100
            ? 40
            : progressDraft;
    setProgressDraft(nextProgress);
    await onUpdateTodo(activeTodo.id, { status: nextStatus, progress: nextProgress });
  }

  async function handleSubtaskSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = newSubtaskTitle.trim();
    if (!isOwner || !trimmed || addingSubtask) return;
    setAddingSubtask(true);
    try {
      await onAddSubtask(activeTodo.id, trimmed);
      setNewSubtaskTitle('');
    } finally {
      setAddingSubtask(false);
    }
  }

  async function handleCommentSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!currentUser || !trimmed || postingComment) return;
    setPostingComment(true);
    try {
      await onAddComment(activeTodo.id, trimmed);
      setCommentText('');
    } finally {
      setPostingComment(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="任务详情与评论"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer-panel">
        <header className="drawer-header">
          <div className="drawer-header-meta">
            <span className={`status-badge status-${activeTodo.status}`}>
              {activeTodo.status === 'done'
                ? '已完成'
                : activeTodo.status === 'in_progress'
                  ? '进行中'
                  : '待开始'}
            </span>
            {!isOwner && <span className="readonly-badge">公开只读 · 可评论</span>}
          </div>

          <div className="drawer-header-actions">
            {isOwner && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-icon"
                onClick={() => {
                  onDeleteTodo(activeTodo);
                  onClose();
                }}
                aria-label="删除任务"
                title="删除任务"
              >
                <Trash2 size={16} />
              </button>
            )}
            <button
              id="btn-close-drawer"
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onClose}
              aria-label="关闭详情面板"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="drawer-body">
          {/* Task Core Metadata */}
          <form className="drawer-section" onSubmit={handleSaveMeta}>
            {isOwner ? (
              <>
                <input
                  id="drawer-todo-title"
                  type="text"
                  className="drawer-title-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={160}
                  required
                />
                <textarea
                  id="drawer-todo-notes"
                  className="drawer-notes-input"
                  placeholder="添加任务详情、目标或执行笔记..."
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <div className="drawer-meta-controls">
                  <div className="priority-group">
                    {(['low', 'medium', 'high'] as Priority[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={`priority-btn ${priority === p ? 'is-active' : ''}`}
                        onClick={() => setPriority(p)}
                      >
                        <span className={`priority-dot ${p}`} aria-hidden="true" />
                        <span>{p === 'high' ? '高' : p === 'medium' ? '中' : '低'}</span>
                      </button>
                    ))}
                  </div>
                  <label className="date-pill-input">
                    <Calendar size={13} />
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                  </label>
                  {dirtyMeta && (
                    <button
                      id="btn-save-drawer-meta"
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={savingMeta}
                    >
                      保存详情
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <h2 className="drawer-readonly-title">{activeTodo.title}</h2>
                {activeTodo.notes && <p className="drawer-readonly-notes">{activeTodo.notes}</p>}
                <div className="todo-meta">
                  <span className={`meta-tag priority-${activeTodo.priority}`}>
                    <span className={`priority-dot ${activeTodo.priority}`} />
                    {activeTodo.priority === 'high'
                      ? '高优先级'
                      : activeTodo.priority === 'medium'
                        ? '中优先级'
                        : '低优先级'}
                  </span>
                  {activeTodo.due_date && (
                    <span className="meta-tag due-normal">
                      <Calendar size={11} />
                      截止 {activeTodo.due_date}
                    </span>
                  )}
                </div>
              </>
            )}
          </form>

          {/* Progress Tracking */}
          <section className="drawer-section">
            <div className="drawer-section-header">
              <h3 className="drawer-section-title">进度追踪</h3>
              <strong className="progress-pct-label">{progressDraft}%</strong>
            </div>

            {isOwner && (
              <div className="status-segmented" role="group" aria-label="任务状态">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`status-seg-btn ${activeTodo.status === opt.value ? 'is-active' : ''}`}
                    onClick={() => void handleStatusChange(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="progress-slider-wrap">
              <input
                id="drawer-progress-slider"
                type="range"
                min={0}
                max={100}
                step={5}
                className="progress-slider"
                value={progressDraft}
                disabled={!isOwner}
                onChange={(e) => setProgressDraft(Number(e.target.value))}
                onMouseUp={() => void handleProgressCommit(progressDraft)}
                onTouchEnd={() => void handleProgressCommit(progressDraft)}
                onKeyUp={() => void handleProgressCommit(progressDraft)}
              />
            </div>

            {isOwner && (
              <div className="progress-presets">
                {PROGRESS_PRESETS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    className={`preset-btn ${progressDraft === val ? 'is-active' : ''}`}
                    onClick={() => void handleProgressCommit(val)}
                  >
                    {val}%
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Subtasks / Milestones */}
          <section className="drawer-section">
            <div className="drawer-section-header">
              <h3 className="drawer-section-title">
                <ListChecks size={15} />
                <span>子任务里程碑</span>
              </h3>
              <span className="drawer-section-count">
                {completedSubtasks} / {subtasks.length}
              </span>
            </div>

            {subtasks.length > 0 && (
              <ul className="subtask-list">
                {subtasks.map((sub) => (
                  <li key={sub.id} className={`subtask-row ${sub.completed ? 'is-done' : ''}`}>
                    <button
                      type="button"
                      className={`todo-checkbox sm ${sub.completed ? 'is-checked' : ''}`}
                      disabled={!isOwner}
                      onClick={() => void onToggleSubtask(sub)}
                      aria-label={sub.title}
                    >
                      {sub.completed && <Check size={11} strokeWidth={3} />}
                    </button>
                    <span className="subtask-title">{sub.title}</span>
                    {isOwner && (
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-icon-xs"
                        onClick={() => void onDeleteSubtask(sub)}
                        aria-label="删除子任务"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {isOwner && (
              <form className="subtask-add-form" onSubmit={handleSubtaskSubmit}>
                <input
                  id="new-subtask-input"
                  type="text"
                  className="input input-sm"
                  placeholder="添加子任务（勾选后自动计算主任务进度）..."
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  maxLength={120}
                />
                <button
                  id="btn-add-subtask"
                  type="submit"
                  className="btn btn-secondary btn-sm"
                  disabled={!newSubtaskTitle.trim() || addingSubtask}
                >
                  <Plus size={14} />
                  添加
                </button>
              </form>
            )}
          </section>

          {/* Comments Thread */}
          <section className="drawer-section">
            <div className="drawer-section-header">
              <h3 className="drawer-section-title">
                <MessageSquare size={15} />
                <span>评论与进展讨论</span>
              </h3>
              <span className="drawer-section-count">{comments.length} 条</span>
            </div>

            {comments.length === 0 ? (
              <p className="comments-empty">暂无评论，记录一条进展说明或发起讨论吧。</p>
            ) : (
              <ul className="comment-list">
                {comments.map((comment) => {
                  const canDelete =
                    currentUser &&
                    (comment.user_id === currentUser.id || isOwner);
                  const isTaskAuthor = comment.user_id === activeTodo.user_id;
                  return (
                    <li key={comment.id} className="comment-card">
                      <div className="comment-top">
                        <div className="comment-author">
                          <span className="comment-avatar">
                            {(comment.author_name[0] ?? 'U').toUpperCase()}
                          </span>
                          <strong>{comment.author_name || '成员'}</strong>
                          {isTaskAuthor && <span className="author-pill">作者</span>}
                          <span className="comment-time">
                            {formatDateTime(comment.created_at)}
                          </span>
                        </div>
                        {canDelete && (
                          <button
                            type="button"
                            className="btn btn-danger-ghost btn-icon-xs"
                            onClick={() => void onDeleteComment(comment.id)}
                            aria-label="删除评论"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                      <p className="comment-content">{comment.content}</p>
                    </li>
                  );
                })}
              </ul>
            )}

            {currentUser ? (
              <form className="comment-form" onSubmit={handleCommentSubmit}>
                <textarea
                  id="new-comment-input"
                  className="comment-textarea"
                  placeholder="写下评论或进度记录...（Ctrl/⌘ + Enter 发送）"
                  rows={2}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleCommentSubmit(e);
                    }
                  }}
                />
                <div className="comment-form-footer">
                  <span className="comment-as">以 {currentUser.displayName} 身份发表</span>
                  <button
                    id="btn-post-comment"
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={!commentText.trim() || postingComment}
                  >
                    <Send size={13} />
                    发表评论
                  </button>
                </div>
              </form>
            ) : (
              <p className="comments-empty">登录后即可在此公开任务下发表评论。</p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
