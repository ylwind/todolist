import { useState, type FormEvent, type RefObject } from 'react';
import { Calendar, FolderKanban, Plus } from 'lucide-react';
import type { NewTodoInput, Priority, TodoList } from '../types/todo';

interface TodoComposerProps {
  listId: string | null;
  lists?: TodoList[];
  defaultDueDate?: string;
  placeholder?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  submitting: boolean;
  onCreate: (input: NewTodoInput) => Promise<void>;
}

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
];

export function TodoComposer({
  listId,
  lists,
  defaultDueDate = '',
  placeholder = '写下一件待办事项，按 Enter 快速添加...',
  inputRef,
  submitting,
  onCreate,
}: TodoComposerProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [chosenListId, setChosenListId] = useState<string>(listId ?? lists?.[0]?.id ?? '');
  const [expanded, setExpanded] = useState(false);

  const effectiveListId =
    lists && lists.length > 0 ? chosenListId || listId || lists[0].id : listId;
  const effectiveDueDate = dueDate || defaultDueDate;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || submitting) return;

    await onCreate({
      list_id: effectiveListId,
      title: trimmed,
      notes: notes.trim(),
      priority,
      due_date: effectiveDueDate || null,
    });

    setTitle('');
    setNotes('');
    setPriority('medium');
    setDueDate(defaultDueDate);
    setExpanded(false);
    inputRef?.current?.focus();
  }

  return (
    <form className="composer-card" onSubmit={handleSubmit}>
      <div className="composer-top">
        <input
          id="new-todo-title"
          ref={inputRef}
          type="text"
          className="composer-input"
          placeholder={placeholder}
          value={title}
          onFocus={() => setExpanded(true)}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={160}
        />
        <button
          id="btn-add-todo"
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={!title.trim() || submitting}
        >
          <Plus size={16} />
          <span>添加</span>
        </button>
      </div>

      {(expanded || title.trim().length > 0) && (
        <>
          <textarea
            id="new-todo-notes"
            className="composer-notes"
            placeholder="补充备注（可选）..."
            rows={1}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
          />

          <div className="composer-toolbar">
            <div className="composer-options">
              <div className="priority-group" role="group" aria-label="优先级">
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

              <label className="date-pill-input" aria-label="截止日期">
                <Calendar size={13} />
                <input
                  id="new-todo-due-date"
                  type="date"
                  value={effectiveDueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </label>

              {lists && lists.length > 1 && (
                <label className="date-pill-input" aria-label="所属清单">
                  <FolderKanban size={13} />
                  <select
                    className="composer-list-select"
                    value={effectiveListId ?? ''}
                    onChange={(e) => setChosenListId(e.target.value)}
                  >
                    {lists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
        </>
      )}
    </form>
  );
}
