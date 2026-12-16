import { useState, type FormEvent } from 'react';
import { Calendar, Check, Pencil, Trash2 } from 'lucide-react';
import type { Priority, Todo, UpdateTodoInput } from '../types/todo';

interface TodoItemProps {
  todo: Todo;
  onToggle: (todo: Todo) => void;
  onUpdate: (id: string, patch: UpdateTodoInput) => Promise<void>;
  onDelete: (todo: Todo) => void;
}

const PRIORITY_LABELS: Record<Priority, string> = {
  high: '高优先级',
  medium: '中优先级',
  low: '低优先级',
};

function getDueBadge(dueDate: string | null, completed: boolean) {
  if (!dueDate) return null;

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(today.getDate()).padStart(2, '0')}`;

  if (dueDate === todayStr) {
    return { label: '今天截止', className: completed ? 'due-normal' : 'due-today' };
  }
  if (dueDate < todayStr && !completed) {
    return { label: `已逾期 · ${dueDate.slice(5)}`, className: 'due-overdue' };
  }
  return { label: dueDate.slice(5), className: 'due-normal' };
}

export function TodoItem({ todo, onToggle, onUpdate, onDelete }: TodoItemProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(todo.title);
  const [notes, setNotes] = useState(todo.notes);
  const [priority, setPriority] = useState<Priority>(todo.priority);
  const [dueDate, setDueDate] = useState(todo.due_date ?? '');
  const [saving, setSaving] = useState(false);

  const dueBadge = getDueBadge(todo.due_date, todo.completed);

  function startEditing() {
    setTitle(todo.title);
    setNotes(todo.notes);
    setPriority(todo.priority);
    setDueDate(todo.due_date ?? '');
    setEditing(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || saving) return;

    setSaving(true);
    try {
      await onUpdate(todo.id, {
        title: trimmed,
        notes: notes.trim(),
        priority,
        due_date: dueDate || null,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <li className="todo-row">
        <form
          className="todo-edit-form"
          onSubmit={handleSave}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(false);
          }}
        >
          <input
            type="text"
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
            required
          />
          <input
            type="text"
            className="input"
            placeholder="备注（可选）"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="todo-edit-footer">
            <div className="composer-options">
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
            </div>
            <div className="todo-edit-buttons">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditing(false)}
              >
                取消
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                保存
              </button>
            </div>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className={`todo-row ${todo.completed ? 'is-completed' : ''}`}>
      <button
        type="button"
        className={`todo-checkbox ${todo.completed ? 'is-checked' : ''}`}
        onClick={() => onToggle(todo)}
        aria-label={todo.completed ? `标记“${todo.title}”为未完成` : `标记“${todo.title}”为已完成`}
        aria-pressed={todo.completed}
      >
        {todo.completed && <Check size={13} strokeWidth={3} />}
      </button>

      <div className="todo-body" onDoubleClick={startEditing}>
        <div className="todo-title-line">
          <span className="todo-title">{todo.title}</span>
        </div>
        {todo.notes && <p className="todo-notes">{todo.notes}</p>}
        <div className="todo-meta">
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
        </div>
      </div>

      <div className="todo-actions">
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={startEditing}
          aria-label={`编辑“${todo.title}”`}
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          className="btn btn-danger-ghost btn-icon"
          onClick={() => onDelete(todo)}
          aria-label={`删除“${todo.title}”`}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </li>
  );
}
