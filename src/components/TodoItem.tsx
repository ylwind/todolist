import { useState } from 'react';
import {
  Calendar,
  Check,
  FolderKanban,
  ListChecks,
  MessageSquare,
  Pencil,
  Trash2,
  UserRound,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import { formatDateRangeBadge } from '../lib/taskSchedule';
import type { Priority, Todo } from '../types/todo';

interface TodoItemProps {
  todo: Todo;
  isOwner: boolean;
  listLabel?: string;
  subtaskCount: number;
  completedSubtaskCount: number;
  commentCount: number;
  onToggle: (todo: Todo) => void;
  onEdit: (todo: Todo) => void;
  onDelete: (todo: Todo) => void;
  onOpenDetail: (todo: Todo) => void;
}

const PRIORITY_LABELS: Record<Priority, string> = {
  high: '高优先级',
  medium: '中优先级',
  low: '低优先级',
};

export function TodoItem({
  todo,
  isOwner,
  listLabel,
  subtaskCount,
  completedSubtaskCount,
  commentCount,
  onToggle,
  onEdit,
  onDelete,
  onOpenDetail,
}: TodoItemProps) {
  const [todayStr] = useState(() => formatDateISO(new Date()));
  const dueBadge = formatDateRangeBadge(
    todo.start_date,
    todo.due_date,
    todo.completed,
    todayStr
  );

  return (
    <li className={`todo-row ${todo.completed ? 'is-completed' : ''}`}>
      <button
        type="button"
        className={`todo-checkbox ${todo.completed ? 'is-checked' : ''}`}
        disabled={!isOwner}
        onClick={() => onToggle(todo)}
        aria-label={todo.completed ? `标记“${todo.title}”为未完成` : `标记“${todo.title}”为已完成`}
        aria-pressed={todo.completed}
      >
        {todo.completed && <Check size={13} strokeWidth={3} />}
      </button>

      <div className="todo-body" onClick={() => onOpenDetail(todo)}>
        <div className="todo-title-line">
          <span className="todo-title">{todo.title}</span>
          {todo.status === 'in_progress' && (
            <span className="inline-status-pill">进行中</span>
          )}
          {!todo.is_mine && (
            <span className="inline-assignee-pill">
              <UserRound size={11} />
              <span>指派: {todo.assignee_name || '他人'}</span>
            </span>
          )}
        </div>

        {todo.notes && <p className="todo-notes">{todo.notes}</p>}

        {/* Inline Progress Bar */}
        <div className="todo-progress-row">
          <div className="todo-mini-track" aria-hidden="true">
            <div
              className="todo-mini-fill"
              style={{ width: `${todo.progress}%` }}
            />
          </div>
          <span className="todo-mini-pct">{todo.progress}%</span>
        </div>

        <div className="todo-meta">
          {listLabel && (
            <span className="meta-tag list-tag">
              <FolderKanban size={11} />
              {listLabel}
            </span>
          )}
          <span className={`meta-tag priority-${todo.priority}`}>
            <span className={`priority-dot ${todo.priority}`} aria-hidden="true" />
            {PRIORITY_LABELS[todo.priority]}
          </span>
          {dueBadge && (
            <span className={`meta-tag ${dueBadge.className}`}>
              <Calendar size={11} />
              {dueBadge.label}
            </span>
          )}
          {subtaskCount > 0 && (
            <span className="meta-tag due-normal">
              <ListChecks size={11} />
              {completedSubtaskCount}/{subtaskCount}
            </span>
          )}
          <span className="meta-tag due-normal">
            <MessageSquare size={11} />
            {commentCount}
          </span>
        </div>
      </div>

      <div className="todo-actions">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => onOpenDetail(todo)}
          aria-label={`查看“${todo.title}”详情与评论`}
        >
          详情
        </button>
        {isOwner && (
          <>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => onEdit(todo)}
              aria-label={`修改“${todo.title}”`}
              title="修改待办"
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="btn btn-danger-ghost btn-icon"
              onClick={() => onDelete(todo)}
              aria-label={`删除“${todo.title}”`}
              title="删除待办"
            >
              <Trash2 size={15} />
            </button>
          </>
        )}
      </div>
    </li>
  );
}
