import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  GitBranch,
  ListChecks,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  Trash2,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import { formatDateRangeBadge, getUnmetDependencies } from '../lib/taskSchedule';
import type {
  AppUser,
  NewSubtaskInput,
  Priority,
  Todo,
  TodoComment,
  TodoStatus,
  TodoSubtask,
  UpdateSubtaskInput,
  UpdateTodoInput,
} from '../types/todo';
import { SubtaskEditorModal } from './SubtaskEditorModal';

interface TaskDetailDrawerProps {
  todo: Todo | null;
  currentUser: AppUser | null;
  isOwner: boolean;
  subtasks: TodoSubtask[];
  comments: TodoComment[];
  onClose: () => void;
  onEditTodoModal: (todo: Todo) => void;
  onUpdateTodo: (id: string, patch: UpdateTodoInput) => Promise<void>;
  onDeleteTodo: (todo: Todo) => void;
  onAddSubtask: (todoId: string, input: NewSubtaskInput) => Promise<void>;
  onUpdateSubtask: (subtask: TodoSubtask, patch: UpdateSubtaskInput) => Promise<void>;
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
  onEditTodoModal,
  onUpdateTodo,
  onDeleteTodo,
  onAddSubtask,
  onUpdateSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onAddComment,
  onDeleteComment,
}: TaskDetailDrawerProps) {
  const [todayStr] = useState(() => formatDateISO(new Date()));
  const [title, setTitle] = useState(todo?.title ?? '');
  const [notes, setNotes] = useState(todo?.notes ?? '');
  const [priority, setPriority] = useState<Priority>(todo?.priority ?? 'medium');
  const [startDate, setStartDate] = useState(todo?.start_date ?? '');
  const [dueDate, setDueDate] = useState(todo?.due_date ?? '');
  const [isMine, setIsMine] = useState(todo?.is_mine ?? true);
  const [assigneeName, setAssigneeName] = useState(todo?.assignee_name ?? '');
  const [progressDraft, setProgressDraft] = useState(todo?.progress ?? 0);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [commentText, setCommentText] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [addingSubtask, setAddingSubtask] = useState(false);

  // Subtask wide modal state
  const [subtaskModalOpen, setSubtaskModalOpen] = useState(false);
  const [editingSubtask, setEditingSubtask] = useState<TodoSubtask | null>(null);
  const [savingSubtaskModal, setSavingSubtaskModal] = useState(false);

  if (!todo) return null;
  const activeTodo = todo;

  const dirtyMeta =
    title.trim() !== activeTodo.title ||
    notes.trim() !== activeTodo.notes ||
    priority !== activeTodo.priority ||
    (startDate || null) !== activeTodo.start_date ||
    (dueDate || null) !== activeTodo.due_date ||
    isMine !== activeTodo.is_mine ||
    (isMine ? '' : assigneeName.trim()) !== activeTodo.assignee_name;

  const completedSubtasks = subtasks.filter((s) => s.completed).length;
  const subtaskMap = new Map(subtasks.map((s) => [s.id, s]));

  async function handleSaveMeta(e: FormEvent) {
    e.preventDefault();
    if (!isOwner || !title.trim() || savingMeta) return;
    setSavingMeta(true);
    try {
      await onUpdateTodo(activeTodo.id, {
        title: title.trim(),
        notes: notes.trim(),
        priority,
        start_date: startDate || null,
        due_date: dueDate || null,
        is_mine: isMine,
        assignee_name: isMine ? '' : assigneeName.trim(),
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
      await onAddSubtask(activeTodo.id, {
        title: trimmed,
        priority: 'medium',
        start_date: activeTodo.start_date,
        due_date: activeTodo.due_date,
        is_mine: true,
        assignee_name: '',
        depends_on_ids: [],
      });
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
    <>
      <div
        className="drawer-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="任务详情与评论"
        onClick={(e) => {
          if (e.target === e.currentTarget && !subtaskModalOpen) onClose();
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
              {!activeTodo.is_mine && (
                <span className="inline-assignee-pill">
                  <UserRound size={11} />
                  <span>指派: {activeTodo.assignee_name || '他人'}</span>
                </span>
              )}
            </div>

            <div className="drawer-header-actions">
              {isOwner && (
                <>
                  <button
                    id="btn-drawer-open-edit-modal"
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => onEditTodoModal(activeTodo)}
                    title="在宽版弹窗中完整编辑"
                  >
                    <Pencil size={13} />
                    <span>弹窗编辑</span>
                  </button>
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
                </>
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

                  <div className="drawer-ownership-row">
                    <div className="ownership-segmented compact" role="group" aria-label="负责方式">
                      <button
                        type="button"
                        className={`ownership-btn ${isMine ? 'is-active' : ''}`}
                        onClick={() => setIsMine(true)}
                      >
                        <UserCheck size={12} />
                        <span>自己完成</span>
                      </button>
                      <button
                        type="button"
                        className={`ownership-btn ${!isMine ? 'is-active' : ''}`}
                        onClick={() => setIsMine(false)}
                      >
                        <UserRound size={12} />
                        <span>指派他人</span>
                      </button>
                    </div>
                    {!isMine && (
                      <input
                        type="text"
                        className="input input-sm drawer-assignee-input"
                        placeholder="对接人姓名"
                        value={assigneeName}
                        onChange={(e) => setAssigneeName(e.target.value)}
                        maxLength={40}
                      />
                    )}
                  </div>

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
                    <label className="date-pill-input" title="开始日期">
                      <Calendar size={12} />
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                      />
                    </label>
                    <span className="drawer-date-sep">~</span>
                    <label className="date-pill-input" title="截止日期">
                      <Calendar size={12} />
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

            {/* Subtasks / Milestones (Aligned fields, max 1 level, editable + dependencies) */}
            <section className="drawer-section">
              <div className="drawer-section-header">
                <h3 className="drawer-section-title">
                  <ListChecks size={15} />
                  <span>子任务（最多一级）</span>
                </h3>
                <div className="drawer-subtask-header-right">
                  <span className="drawer-section-count">
                    {completedSubtasks} / {subtasks.length}
                  </span>
                  {isOwner && (
                    <button
                      id="btn-drawer-new-subtask-modal"
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => {
                        setEditingSubtask(null);
                        setSubtaskModalOpen(true);
                      }}
                    >
                      <Plus size={12} />
                      完整添加
                    </button>
                  )}
                </div>
              </div>

              {subtasks.length > 0 && (
                <ul className="subtask-list">
                  {subtasks.map((sub) => {
                    const unmetDeps = getUnmetDependencies(sub, subtasks);
                    const depNames = (sub.depends_on_ids ?? [])
                      .map((id) => subtaskMap.get(id)?.title)
                      .filter(Boolean) as string[];
                    const dateBadge = formatDateRangeBadge(
                      sub.start_date,
                      sub.due_date,
                      sub.completed,
                      todayStr
                    );

                    return (
                      <li
                        key={sub.id}
                        className={`subtask-card-row ${sub.completed ? 'is-done' : ''}`}
                      >
                        <div className="subtask-card-top">
                          <button
                            type="button"
                            className={`todo-checkbox sm ${sub.completed ? 'is-checked' : ''}`}
                            disabled={!isOwner}
                            onClick={() => void onToggleSubtask(sub)}
                            aria-label={sub.title}
                          >
                            {sub.completed && <Check size={11} strokeWidth={3} />}
                          </button>
                          <div
                            className="subtask-card-title-wrap"
                            onClick={() => {
                              if (!isOwner) return;
                              setEditingSubtask(sub);
                              setSubtaskModalOpen(true);
                            }}
                          >
                            <span className="subtask-title">{sub.title}</span>
                            {sub.notes && <p className="subtask-notes-preview">{sub.notes}</p>}
                          </div>
                          {isOwner && (
                            <div className="subtask-row-actions">
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon-xs"
                                onClick={() => {
                                  setEditingSubtask(sub);
                                  setSubtaskModalOpen(true);
                                }}
                                aria-label={`修改子任务 ${sub.title}`}
                                title="修改子任务"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger-ghost btn-icon-xs"
                                onClick={() => void onDeleteSubtask(sub)}
                                aria-label={`删除子任务 ${sub.title}`}
                                title="删除子任务"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="subtask-card-meta">
                          <span className={`meta-tag priority-${sub.priority}`}>
                            <span className={`priority-dot ${sub.priority}`} />
                            {sub.progress}%
                          </span>
                          {!sub.is_mine && (
                            <span className="meta-tag assignee-tag">
                              <UserRound size={11} />
                              对接: {sub.assignee_name || '他人'}
                            </span>
                          )}
                          {dateBadge && (
                            <span className={`meta-tag ${dateBadge.className}`}>
                              <Calendar size={11} />
                              {dateBadge.label}
                            </span>
                          )}
                          {depNames.length > 0 && (
                            <span
                              className={`meta-tag ${
                                unmetDeps.length > 0 ? 'dep-blocked-tag' : 'due-normal'
                              }`}
                            >
                              {unmetDeps.length > 0 ? (
                                <AlertCircle size={11} />
                              ) : (
                                <GitBranch size={11} />
                              )}
                              {unmetDeps.length > 0 ? '待前置: ' : '依赖: '}
                              {depNames.join('、')}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {isOwner && (
                <form className="subtask-add-form" onSubmit={handleSubtaskSubmit}>
                  <input
                    id="new-subtask-input"
                    type="text"
                    className="input input-sm"
                    placeholder="快速添加子任务（点击子任务可修改详情与依赖）..."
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

            {/* Comments Discussion */}
            <section className="drawer-section">
              <div className="drawer-section-header">
                <h3 className="drawer-section-title">
                  <MessageSquare size={15} />
                  <span>评论与进展记录</span>
                </h3>
                <span className="drawer-section-count">{comments.length} 条</span>
              </div>

              {comments.length === 0 ? (
                <p className="comments-empty">暂无评论，写下进展同步、风险提醒或协作留言吧。</p>
              ) : (
                <ul className="comment-list">
                  {comments.map((comment) => {
                    const canDelete =
                      Boolean(currentUser) &&
                      (currentUser?.id === comment.user_id || isOwner);
                    return (
                      <li key={comment.id} className="comment-item">
                        <div className="comment-top">
                          <div className="comment-author">
                            <span className="comment-avatar" aria-hidden="true">
                              {(comment.author_name[0] ?? 'U').toUpperCase()}
                            </span>
                            <strong>{comment.author_name || '成员'}</strong>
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
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                        <p className="comment-body">{comment.content}</p>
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
                    placeholder="添加评论或阶段进展..."
                    rows={2}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    maxLength={800}
                  />
                  <div className="comment-form-footer">
                    <span className="comment-author-hint">
                      以 <strong>{currentUser.displayName}</strong> 身份发布
                    </span>
                    <button
                      id="btn-post-comment"
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={!commentText.trim() || postingComment}
                    >
                      <Send size={13} />
                      <span>{postingComment ? '发送中...' : '发送评论'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <p className="comments-empty">登录后即可在此发表评论。</p>
              )}
            </section>
          </div>
        </aside>
      </div>

      {/* Wide Two-Column Subtask Editor Modal */}
      {subtaskModalOpen && (
        <SubtaskEditorModal
          key={editingSubtask ? editingSubtask.id : `drawer-new-sub-${subtasks.length}`}
          isOpen={subtaskModalOpen}
          parentTitle={activeTodo.title}
          initialSubtask={editingSubtask}
          siblingSubtasks={subtasks}
          defaultStartDate={activeTodo.start_date}
          defaultDueDate={activeTodo.due_date}
          submitting={savingSubtaskModal}
          onClose={() => {
            setSubtaskModalOpen(false);
            setEditingSubtask(null);
          }}
          onSubmit={async ({ input }) => {
            setSavingSubtaskModal(true);
            try {
              if (editingSubtask) {
                await onUpdateSubtask(editingSubtask, input);
              } else {
                await onAddSubtask(activeTodo.id, {
                  title: input.title ?? '',
                  notes: input.notes,
                  priority: input.priority,
                  start_date: input.start_date,
                  due_date: input.due_date,
                  progress: input.progress,
                  is_mine: input.is_mine,
                  assignee_name: input.assignee_name,
                  depends_on_ids: input.depends_on_ids,
                });
              }
            } finally {
              setSavingSubtaskModal(false);
            }
          }}
        />
      )}
    </>
  );
}
