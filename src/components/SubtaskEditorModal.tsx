import { useState, type FormEvent } from 'react';
import {
  Calendar,
  Check,
  GitBranch,
  Layers,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import { wouldCreateDependencyCycle } from '../lib/taskSchedule';
import type {
  NewSubtaskInput,
  Priority,
  TodoSubtask,
  UpdateSubtaskInput,
} from '../types/todo';

export interface SubtaskDraftItem {
  id: string;
  title: string;
  notes: string;
  priority: Priority;
  start_date: string | null;
  due_date: string | null;
  progress: number;
  is_mine: boolean;
  assignee_name: string;
  depends_on_ids: string[];
  completed?: boolean;
}

export interface SubtaskEditorSubmitPayload {
  input: NewSubtaskInput & UpdateSubtaskInput;
}

interface SubtaskEditorModalProps {
  isOpen: boolean;
  parentTitle: string;
  /** Existing subtask or draft when editing; null when creating */
  initialSubtask: Pick<
    TodoSubtask,
    | 'id'
    | 'title'
    | 'notes'
    | 'priority'
    | 'start_date'
    | 'due_date'
    | 'progress'
    | 'is_mine'
    | 'assignee_name'
    | 'depends_on_ids'
  > | null;
  /** Sibling subtasks under the same parent todo (for dependency selection) */
  siblingSubtasks: Pick<
    TodoSubtask,
    'id' | 'title' | 'completed' | 'is_mine' | 'assignee_name' | 'depends_on_ids'
  >[];
  defaultStartDate?: string | null;
  defaultDueDate?: string | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: SubtaskEditorSubmitPayload) => Promise<void> | void;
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

export function SubtaskEditorModal({
  isOpen,
  parentTitle,
  initialSubtask,
  siblingSubtasks,
  defaultStartDate = '',
  defaultDueDate = '',
  submitting = false,
  onClose,
  onSubmit,
}: SubtaskEditorModalProps) {
  const [title, setTitle] = useState(initialSubtask?.title ?? '');
  const [notes, setNotes] = useState(initialSubtask?.notes ?? '');
  const [priority, setPriority] = useState<Priority>(initialSubtask?.priority ?? 'medium');
  const [startDate, setStartDate] = useState(
    initialSubtask?.start_date ?? defaultStartDate ?? ''
  );
  const [dueDate, setDueDate] = useState(initialSubtask?.due_date ?? defaultDueDate ?? '');
  const [progress, setProgress] = useState<number>(initialSubtask?.progress ?? 0);
  const [isMine, setIsMine] = useState<boolean>(initialSubtask?.is_mine ?? true);
  const [assigneeName, setAssigneeName] = useState<string>(initialSubtask?.assignee_name ?? '');
  const [dependsOnIds, setDependsOnIds] = useState<string[]>(
    initialSubtask?.depends_on_ids ?? []
  );
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isEditing = Boolean(initialSubtask);
  const todayStr = getDateOffsetStr(0);
  const tomorrowStr = getDateOffsetStr(1);
  const nextWeekStr = getDateOffsetStr(7);

  const candidateSiblings = siblingSubtasks.filter((s) => s.id !== initialSubtask?.id);

  function toggleDependency(depId: string) {
    setDependsOnIds((prev) =>
      prev.includes(depId) ? prev.filter((id) => id !== depId) : [...prev, depId]
    );
  }

  async function submitSubtask() {
    const trimmedTitle = title.trim();
    if (!trimmedTitle || submitting) return;
    if (!isMine && !assigneeName.trim()) {
      setError('指派给他人时请填写对接人姓名');
      return;
    }

    setError(null);
    try {
      await onSubmit({
        input: {
          title: trimmedTitle,
          notes: notes.trim(),
          priority,
          start_date: startDate || null,
          due_date: dueDate || null,
          progress,
          completed: progress === 100,
          is_mine: isMine,
          assignee_name: isMine ? '' : assigneeName.trim(),
          depends_on_ids: dependsOnIds,
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存子任务失败，请重试');
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
  }

  return (
    <div
      className="modal-backdrop modal-backdrop-nested"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subtask-modal-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="modal-card modal-composer-wide">
        <div className="modal-composer-header">
          <div>
            <h2 id="subtask-modal-heading" className="modal-title">
              {isEditing ? '修改子任务' : '新建子任务'}
            </h2>
            <p className="modal-desc">
              与父任务字段完全对齐（最多拆分一级），可指定对接人与前置子任务依赖
            </p>
          </div>
          <button
            id="btn-close-subtask-modal"
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="关闭子任务弹窗"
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
              e.stopPropagation();
              void submitSubtask();
            }
          }}
        >
          <div className="modal-split-body">
            {/* Left Canvas: Title, Notes, Dependencies */}
            <div className="modal-left-canvas">
              <div className="field">
                <label htmlFor="subtask-modal-title" className="field-label">
                  子任务标题
                </label>
                <input
                  id="subtask-modal-title"
                  type="text"
                  className="input modal-title-input"
                  placeholder="需要推进的具体子事项..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={160}
                  autoFocus
                  required
                />
              </div>

              <div className="field modal-notes-field">
                <label htmlFor="subtask-modal-notes" className="field-label">
                  详细说明 / 笔记
                </label>
                <textarea
                  id="subtask-modal-notes"
                  className="modal-notes-textarea"
                  placeholder="补充执行标准、交付物或对接上下文..."
                  rows={5}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="field">
                <span className="field-label inline-icon-label">
                  <GitBranch size={14} />
                  <span>前置依赖（{dependsOnIds.length}）</span>
                </span>

                {candidateSiblings.length === 0 ? (
                  <p className="dep-empty-hint">
                    当前父任务下暂无其它同级子任务，创建更多子任务后可在此建立先后依赖关系。
                  </p>
                ) : (
                  <div className="dep-picker-list" role="group" aria-label="选择前置依赖子任务">
                    {candidateSiblings.map((sibling) => {
                      const checked = dependsOnIds.includes(sibling.id);
                      const createsCycle =
                        !checked &&
                        wouldCreateDependencyCycle(
                          siblingSubtasks,
                          initialSubtask?.id ?? null,
                          sibling.id
                        );
                      return (
                        <button
                          key={sibling.id}
                          type="button"
                          className={`dep-picker-item ${checked ? 'is-selected' : ''} ${
                            createsCycle ? 'is-disabled' : ''
                          }`}
                          disabled={createsCycle}
                          onClick={() => toggleDependency(sibling.id)}
                          title={
                            createsCycle
                              ? '选择该项会形成循环依赖'
                              : checked
                                ? '点击取消依赖'
                                : '点击设为前置依赖'
                          }
                        >
                          <span className={`dep-check-box ${checked ? 'is-checked' : ''}`}>
                            {checked && <Check size={11} strokeWidth={3} />}
                          </span>
                          <span className="dep-picker-title">{sibling.title}</span>
                          <span className="dep-picker-meta">
                            {createsCycle
                              ? '循环依赖'
                              : sibling.completed
                                ? '已完成'
                                : !sibling.is_mine && sibling.assignee_name
                                  ? `对接: ${sibling.assignee_name}`
                                  : '未完成'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Sidebar: Parent Info, Ownership/Assignee, Dates, Priority, Progress */}
            <aside className="modal-right-props">
              <div className="field">
                <span className="field-label inline-icon-label">
                  <Layers size={14} />
                  <span>所属父任务（最多一级拆分）</span>
                </span>
                <div className="parent-readonly-pill" title={parentTitle}>
                  {parentTitle || '当前父任务'}
                </div>
              </div>

              <div className="field">
                <span className="field-label">负责方式</span>
                <div className="ownership-segmented" role="group" aria-label="是否自己完成">
                  <button
                    id="subtask-owner-mine"
                    type="button"
                    className={`ownership-btn ${isMine ? 'is-active' : ''}`}
                    onClick={() => setIsMine(true)}
                  >
                    <UserCheck size={13} />
                    <span>自己完成</span>
                  </button>
                  <button
                    id="subtask-owner-other"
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
                      id="subtask-modal-assignee"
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

              <div className="field">
                <span className="field-label">起止日期</span>
                <div className="date-range-inputs">
                  <div className="date-range-col">
                    <label htmlFor="subtask-modal-start" className="date-sub-label">
                      开始日期
                    </label>
                    <div className="input-wrap">
                      <span className="input-icon" aria-hidden="true">
                        <Calendar size={14} />
                      </span>
                      <input
                        id="subtask-modal-start"
                        type="date"
                        className="input input-sm has-left-icon"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="date-range-col">
                    <label htmlFor="subtask-modal-due" className="date-sub-label">
                      截止日期
                    </label>
                    <div className="input-wrap">
                      <span className="input-icon" aria-hidden="true">
                        <Calendar size={14} />
                      </span>
                      <input
                        id="subtask-modal-due"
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
                <div className="priority-group full" role="group" aria-label="子任务优先级">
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
                  <label htmlFor="subtask-modal-progress" className="field-label">
                    当前进度
                  </label>
                  <strong className="modal-progress-val">{progress}%</strong>
                </div>
                <input
                  id="subtask-modal-progress"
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
                id="btn-submit-subtask-modal"
                type="button"
                className="btn btn-primary"
                onClick={() => void submitSubtask()}
                disabled={!title.trim() || submitting}
              >
                {submitting ? '保存中...' : isEditing ? '保存子任务' : '添加子任务'}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}
