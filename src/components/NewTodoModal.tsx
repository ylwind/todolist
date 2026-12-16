import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  FolderKanban,
  GitBranch,
  ListChecks,
  Pencil,
  Plus,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import { formatDateRangeBadge, getUnmetDependencies } from '../lib/taskSchedule';
import type {
  NewSubtaskInput,
  NewTodoInput,
  Priority,
  Todo,
  TodoList,
  TodoSubtask,
  UpdateSubtaskInput,
  UpdateTodoInput,
} from '../types/todo';
import { SubtaskEditorModal, type SubtaskDraftItem } from './SubtaskEditorModal';

export interface CreateTodoModalPayload {
  todo: NewTodoInput;
  initialSubtasks: SubtaskDraftItem[];
}

interface NewTodoModalProps {
  isOpen: boolean;
  /** When provided, modal runs in Edit mode with the same wide two-column layout */
  editingTodo?: Todo | null;
  /** Existing subtasks when editingTodo is set */
  existingSubtasks?: TodoSubtask[];
  lists: TodoList[];
  defaultListId: string | null;
  defaultDueDate?: string;
  submitting: boolean;
  onClose: () => void;
  onSubmitCreate: (payload: CreateTodoModalPayload) => Promise<void>;
  onSubmitUpdate?: (todoId: string, patch: UpdateTodoInput) => Promise<void>;
  onAddSubtask?: (todoId: string, input: NewSubtaskInput) => Promise<void>;
  onUpdateSubtask?: (subtask: TodoSubtask, patch: UpdateSubtaskInput) => Promise<void>;
  onToggleSubtask?: (subtask: TodoSubtask) => Promise<void>;
  onDeleteSubtask?: (subtask: TodoSubtask) => Promise<void>;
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

function makeTempId(): string {
  return `draft-sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function NewTodoModal({
  isOpen,
  editingTodo = null,
  existingSubtasks = [],
  lists,
  defaultListId,
  defaultDueDate = '',
  submitting,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
  onAddSubtask,
  onUpdateSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}: NewTodoModalProps) {
  const isEditing = Boolean(editingTodo);
  const [todayStr] = useState(() => getDateOffsetStr(0));
  const [tomorrowStr] = useState(() => getDateOffsetStr(1));
  const [nextWeekStr] = useState(() => getDateOffsetStr(7));

  const [title, setTitle] = useState(editingTodo?.title ?? '');
  const [notes, setNotes] = useState(editingTodo?.notes ?? '');
  const [priority, setPriority] = useState<Priority>(editingTodo?.priority ?? 'medium');
  const [startDate, setStartDate] = useState(
    editingTodo ? (editingTodo.start_date ?? '') : (defaultDueDate || todayStr)
  );
  const [dueDate, setDueDate] = useState(
    editingTodo ? (editingTodo.due_date ?? '') : defaultDueDate
  );
  const [listId, setListId] = useState<string>(
    editingTodo?.list_id ?? defaultListId ?? lists[0]?.id ?? ''
  );
  const [progress, setProgress] = useState<number>(editingTodo?.progress ?? 0);
  const [isMine, setIsMine] = useState<boolean>(editingTodo?.is_mine ?? true);
  const [assigneeName, setAssigneeName] = useState<string>(editingTodo?.assignee_name ?? '');

  // Draft subtasks used in Create mode
  const [subtaskDraftTitle, setSubtaskDraftTitle] = useState('');
  const [draftSubtasks, setDraftSubtasks] = useState<SubtaskDraftItem[]>([]);

  // Nested SubtaskEditorModal state (works in both Create & Edit mode!)
  const [subtaskModalOpen, setSubtaskModalOpen] = useState(false);
  const [editingDraftSubtask, setEditingDraftSubtask] = useState<SubtaskDraftItem | null>(null);
  const [editingLiveSubtask, setEditingLiveSubtask] = useState<TodoSubtask | null>(null);
  const [savingSubtask, setSavingSubtask] = useState(false);

  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleQuickAddSubtask() {
    const trimmed = subtaskDraftTitle.trim();
    if (!trimmed) return;

    if (isEditing && editingTodo && onAddSubtask) {
      setSavingSubtask(true);
      try {
        await onAddSubtask(editingTodo.id, {
          title: trimmed,
          priority: 'medium',
          start_date: startDate || null,
          due_date: dueDate || null,
          is_mine: true,
          assignee_name: '',
          depends_on_ids: [],
        });
        setSubtaskDraftTitle('');
      } finally {
        setSavingSubtask(false);
      }
      return;
    }

    const newItem: SubtaskDraftItem = {
      id: makeTempId(),
      title: trimmed,
      notes: '',
      priority: 'medium',
      start_date: startDate || null,
      due_date: dueDate || null,
      progress: 0,
      is_mine: true,
      assignee_name: '',
      depends_on_ids: [],
    };
    setDraftSubtasks((prev) => [...prev, newItem]);
    setSubtaskDraftTitle('');
  }

  function removeDraftSubtask(draftId: string) {
    setDraftSubtasks((prev) =>
      prev
        .filter((item) => item.id !== draftId)
        .map((item) =>
          item.depends_on_ids.includes(draftId)
            ? {
                ...item,
                depends_on_ids: item.depends_on_ids.filter((id) => id !== draftId),
              }
            : item
        )
    );
  }

  async function submitTodo() {
    const trimmedTitle = title.trim();
    if (!trimmedTitle || submitting) return;
    if (!isMine && !assigneeName.trim()) {
      setError('指派给他人时请填写对接人姓名');
      return;
    }

    setError(null);
    try {
      if (isEditing && editingTodo && onSubmitUpdate) {
        await onSubmitUpdate(editingTodo.id, {
          list_id: listId || defaultListId || lists[0]?.id || null,
          title: trimmedTitle,
          notes: notes.trim(),
          priority,
          start_date: startDate || null,
          due_date: dueDate || null,
          progress,
          is_mine: isMine,
          assignee_name: isMine ? '' : assigneeName.trim(),
        });
        onClose();
        return;
      }

      const pendingTitle = subtaskDraftTitle.trim();
      const allSubtasks: SubtaskDraftItem[] = pendingTitle
        ? [
            ...draftSubtasks,
            {
              id: makeTempId(),
              title: pendingTitle,
              notes: '',
              priority: 'medium',
              start_date: startDate || null,
              due_date: dueDate || null,
              progress: 0,
              is_mine: true,
              assignee_name: '',
              depends_on_ids: [],
            },
          ]
        : draftSubtasks;

      await onSubmitCreate({
        todo: {
          list_id: listId || defaultListId || lists[0]?.id || null,
          title: trimmedTitle,
          notes: notes.trim(),
          priority,
          start_date: startDate || null,
          due_date: dueDate || null,
          progress,
          is_mine: isMine,
          assignee_name: isMine ? '' : assigneeName.trim(),
        },
        initialSubtasks: allSubtasks,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : isEditing ? '更新待办失败，请重试' : '创建待办失败，请重试');
    }
  }

  function handleFormSubmit(e: FormEvent) {
    // Prevent accidental submission when pressing Enter inside text inputs (e.g. subtask builder)
    e.preventDefault();
  }

  const liveSubtaskMap = new Map(existingSubtasks.map((s) => [s.id, s]));
  const draftSubtaskMap = new Map(draftSubtasks.map((s) => [s.id, s]));
  const totalSubtasks = isEditing ? existingSubtasks.length : draftSubtasks.length;

  return (
    <>
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-todo-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && !subtaskModalOpen) onClose();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !subtaskModalOpen) onClose();
        }}
      >
        <div className="modal-card modal-composer-wide">
          <div className="modal-composer-header">
            <div>
              <h2 id="new-todo-modal-title" className="modal-title">
                {isEditing ? '修改待办' : '新建待办'}
              </h2>
              <p className="modal-desc">
                左侧编写任务详情与一级子任务（支持编辑、指派对接人及依赖关系），右侧设置清单、起止时间与进度
              </p>
            </div>
            <button
              id="btn-close-new-todo-modal"
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onClose}
              aria-label="关闭待办弹窗"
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
              if (!subtaskModalOpen && (e.metaKey || e.ctrlKey) && e.key === 'Enter') {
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
                    className="modal-notes-textarea"
                    placeholder="写下完整背景、执行步骤、关键要点或验收标准（支持多行长文本）..."
                    rows={5}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                <div className="field">
                  <div className="field-label-row">
                    <span className="field-label inline-icon-label">
                      <ListChecks size={14} />
                      <span>子任务拆解（{totalSubtasks} · 最多一层）</span>
                    </span>
                    <button
                      id="btn-open-new-subtask-modal"
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => {
                        setEditingDraftSubtask(null);
                        setEditingLiveSubtask(null);
                        setSubtaskModalOpen(true);
                      }}
                    >
                      <Plus size={13} />
                      完整配置子任务
                    </button>
                  </div>

                  {/* Live subtasks in Edit mode */}
                  {isEditing && existingSubtasks.length > 0 && (
                    <ul className="modal-subtasks-list">
                      {existingSubtasks.map((sub) => {
                        const unmetDeps = getUnmetDependencies(sub, existingSubtasks);
                        const depNames = (sub.depends_on_ids ?? [])
                          .map((id) => liveSubtaskMap.get(id)?.title)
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
                            className={`modal-subtask-card ${sub.completed ? 'is-done' : ''}`}
                          >
                            <div className="modal-subtask-top">
                              <button
                                type="button"
                                className={`todo-checkbox sm ${sub.completed ? 'is-checked' : ''}`}
                                onClick={() => onToggleSubtask && void onToggleSubtask(sub)}
                                aria-label={sub.title}
                              >
                                {sub.completed && <Check size={11} strokeWidth={3} />}
                              </button>
                              <span className="modal-subtask-name">{sub.title}</span>
                              <div className="modal-subtask-actions">
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-icon-xs"
                                  onClick={() => {
                                    setEditingLiveSubtask(sub);
                                    setEditingDraftSubtask(null);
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
                                  onClick={() => onDeleteSubtask && void onDeleteSubtask(sub)}
                                  aria-label={`删除子任务 ${sub.title}`}
                                  title="删除子任务"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            </div>

                            <div className="modal-subtask-meta">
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
                                  依赖: {depNames.join('、')}
                                </span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {/* Draft subtasks in Create mode */}
                  {!isEditing && draftSubtasks.length > 0 && (
                    <ul className="modal-subtasks-list">
                      {draftSubtasks.map((item) => {
                        const depNames = item.depends_on_ids
                          .map((id) => draftSubtaskMap.get(id)?.title)
                          .filter(Boolean) as string[];
                        const dateBadge = formatDateRangeBadge(
                          item.start_date,
                          item.due_date,
                          item.progress === 100,
                          todayStr
                        );
                        return (
                          <li key={item.id} className="modal-subtask-card">
                            <div className="modal-subtask-top">
                              <span className={`priority-dot ${item.priority}`} />
                              <span className="modal-subtask-name">{item.title}</span>
                              <div className="modal-subtask-actions">
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-icon-xs"
                                  onClick={() => {
                                    setEditingDraftSubtask(item);
                                    setEditingLiveSubtask(null);
                                    setSubtaskModalOpen(true);
                                  }}
                                  aria-label={`编辑子任务 ${item.title}`}
                                  title="编辑子任务详细属性"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger-ghost btn-icon-xs"
                                  onClick={() => removeDraftSubtask(item.id)}
                                  aria-label={`移除子任务 ${item.title}`}
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            </div>
                            <div className="modal-subtask-meta">
                              <span className="meta-tag due-normal">{item.progress}%</span>
                              {!item.is_mine && (
                                <span className="meta-tag assignee-tag">
                                  <UserRound size={11} />
                                  对接: {item.assignee_name || '他人'}
                                </span>
                              )}
                              {dateBadge && (
                                <span className={`meta-tag ${dateBadge.className}`}>
                                  <Calendar size={11} />
                                  {dateBadge.label}
                                </span>
                              )}
                              {depNames.length > 0 && (
                                <span className="meta-tag due-normal">
                                  <GitBranch size={11} />
                                  依赖: {depNames.join('、')}
                                </span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="subtask-add-form">
                    <input
                      id="modal-subtask-input"
                      type="text"
                      className="input input-sm"
                      placeholder="快速输入子任务后按回车，或点上方完整配置..."
                      value={subtaskDraftTitle}
                      onChange={(e) => setSubtaskDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          e.key === 'Enter' &&
                          !e.metaKey &&
                          !e.ctrlKey &&
                          !e.nativeEvent.isComposing
                        ) {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleQuickAddSubtask();
                        }
                      }}
                      maxLength={120}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void handleQuickAddSubtask()}
                      disabled={!subtaskDraftTitle.trim() || savingSubtask}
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

                {/* Ownership / Delegation */}
                <div className="field">
                  <span className="field-label">负责方式</span>
                  <div className="ownership-segmented" role="group" aria-label="是否自己完成">
                    <button
                      id="modal-owner-mine"
                      type="button"
                      className={`ownership-btn ${isMine ? 'is-active' : ''}`}
                      onClick={() => setIsMine(true)}
                    >
                      <UserCheck size={13} />
                      <span>自己完成</span>
                    </button>
                    <button
                      id="modal-owner-other"
                      type="button"
                      className={`ownership-btn ${!isMine ? 'is-active' : ''}`}
                      onClick={() => setIsMine(false)}
                    >
                      <UserRound size={13} />
                      <span>指派他人</span>
                    </button>
                  </div>

                  {!isMine && (
                    <div className="assignee-input-wrap">
                      <input
                        id="modal-todo-assignee"
                        type="text"
                        className="input input-sm"
                        placeholder="输入对接人姓名（如 张三 / 后端-李明）"
                        value={assigneeName}
                        onChange={(e) => setAssigneeName(e.target.value)}
                        maxLength={40}
                      />
                    </div>
                  )}
                </div>

                {/* Start & Due Date Range */}
                <div className="field">
                  <span className="field-label">起止日期（时间覆盖内均计入待办）</span>
                  <div className="date-range-inputs">
                    <div className="date-range-col">
                      <label htmlFor="modal-todo-start" className="date-sub-label">
                        开始日期
                      </label>
                      <div className="input-wrap">
                        <span className="input-icon" aria-hidden="true">
                          <Calendar size={14} />
                        </span>
                        <input
                          id="modal-todo-start"
                          type="date"
                          className="input input-sm has-left-icon"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="date-range-col">
                      <label htmlFor="modal-todo-due" className="date-sub-label">
                        截止日期
                      </label>
                      <div className="input-wrap">
                        <span className="input-icon" aria-hidden="true">
                          <Calendar size={14} />
                        </span>
                        <input
                          id="modal-todo-due"
                          type="date"
                          className="input input-sm has-left-icon"
                          value={dueDate}
                          onChange={(e) => setDueDate(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="quick-date-row">
                    <button
                      type="button"
                      className={`preset-btn ${dueDate === todayStr ? 'is-active' : ''}`}
                      onClick={() => {
                        if (!startDate) setStartDate(todayStr);
                        setDueDate(todayStr);
                      }}
                    >
                      今天
                    </button>
                    <button
                      type="button"
                      className={`preset-btn ${dueDate === tomorrowStr ? 'is-active' : ''}`}
                      onClick={() => {
                        if (!startDate) setStartDate(todayStr);
                        setDueDate(tomorrowStr);
                      }}
                    >
                      明天
                    </button>
                    <button
                      type="button"
                      className={`preset-btn ${dueDate === nextWeekStr ? 'is-active' : ''}`}
                      onClick={() => {
                        if (!startDate) setStartDate(todayStr);
                        setDueDate(nextWeekStr);
                      }}
                    >
                      下周
                    </button>
                    {(startDate || dueDate) && (
                      <button
                        type="button"
                        className="preset-btn"
                        onClick={() => {
                          setStartDate('');
                          setDueDate('');
                        }}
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
                      {isEditing ? '当前进度' : '初始进度'}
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
                  {submitting ? '保存中...' : isEditing ? '保存修改' : '创建待办'}
                </button>
              </div>
            </footer>
          </form>
        </div>
      </div>

      {/* Nested Wide Subtask Editor Modal */}
      {subtaskModalOpen && (
        <SubtaskEditorModal
          key={
            editingLiveSubtask?.id ??
            editingDraftSubtask?.id ??
            `new-subtask-${totalSubtasks}`
          }
          isOpen={subtaskModalOpen}
          parentTitle={title.trim() || editingTodo?.title || '新建父任务'}
          initialSubtask={
            isEditing
              ? editingLiveSubtask
              : editingDraftSubtask
          }
          siblingSubtasks={
            isEditing
              ? existingSubtasks
              : draftSubtasks.map((d) => ({
                  id: d.id,
                  title: d.title,
                  completed: d.progress === 100,
                  is_mine: d.is_mine,
                  assignee_name: d.assignee_name,
                  depends_on_ids: d.depends_on_ids,
                }))
          }
          defaultStartDate={startDate || null}
          defaultDueDate={dueDate || null}
          submitting={savingSubtask}
          onClose={() => {
            setSubtaskModalOpen(false);
            setEditingDraftSubtask(null);
            setEditingLiveSubtask(null);
          }}
          onSubmit={async ({ input }) => {
            if (isEditing && editingTodo) {
              setSavingSubtask(true);
              try {
                if (editingLiveSubtask && onUpdateSubtask) {
                  await onUpdateSubtask(editingLiveSubtask, input);
                } else if (onAddSubtask) {
                  await onAddSubtask(editingTodo.id, {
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
                setSavingSubtask(false);
              }
              return;
            }

            // Create mode draft state update
            if (editingDraftSubtask) {
              setDraftSubtasks((prev) =>
                prev.map((d) =>
                  d.id === editingDraftSubtask.id
                    ? {
                        ...d,
                        title: input.title ?? d.title,
                        notes: input.notes ?? d.notes,
                        priority: input.priority ?? d.priority,
                        start_date: input.start_date ?? null,
                        due_date: input.due_date ?? null,
                        progress: input.progress ?? d.progress,
                        is_mine: input.is_mine ?? true,
                        assignee_name: input.assignee_name ?? '',
                        depends_on_ids: input.depends_on_ids ?? [],
                      }
                    : d
                )
              );
            } else {
              setDraftSubtasks((prev) => [
                ...prev,
                {
                  id: makeTempId(),
                  title: input.title ?? '',
                  notes: input.notes ?? '',
                  priority: input.priority ?? 'medium',
                  start_date: input.start_date ?? null,
                  due_date: input.due_date ?? null,
                  progress: input.progress ?? 0,
                  is_mine: input.is_mine ?? true,
                  assignee_name: input.assignee_name ?? '',
                  depends_on_ids: input.depends_on_ids ?? [],
                },
              ]);
            }
          }}
        />
      )}
    </>
  );
}
