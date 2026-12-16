import { useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import type { DailyLog, NewTodoInput, Priority, Todo, TodoList } from '../types/todo';

interface CalendarViewProps {
  todos: Todo[];
  lists: TodoList[];
  dailyLogs: DailyLog[];
  defaultListId: string | null;
  onSelectTodo: (todo: Todo) => void;
  onToggleTodo: (todo: Todo) => void;
  onCreateTodo: (input: NewTodoInput) => Promise<void>;
  onOpenDailyLog: (dateStr: string) => void;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

interface CalendarCell {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

function buildMonthCells(year: number, month: number, todayStr: string): CalendarCell[] {
  const firstDay = new Date(year, month, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const startDate = new Date(year, month, 1 - startOffset);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const dateStr = formatDateISO(d);
    cells.push({
      dateStr,
      dayNumber: d.getDate(),
      inCurrentMonth: d.getMonth() === month,
      isToday: dateStr === todayStr,
    });
  }
  return cells;
}

export function CalendarView({
  todos,
  lists,
  dailyLogs,
  defaultListId,
  onSelectTodo,
  onToggleTodo,
  onCreateTodo,
  onOpenDailyLog,
}: CalendarViewProps) {
  const [today] = useState(() => new Date());
  const todayStr = formatDateISO(today);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState<Priority>('medium');
  const [quickListId, setQuickListId] = useState<string>(defaultListId ?? lists[0]?.id ?? '');
  const [adding, setAdding] = useState(false);

  const cells = useMemo(
    () => buildMonthCells(viewYear, viewMonth, todayStr),
    [viewYear, viewMonth, todayStr]
  );

  const dailyLogDates = useMemo(
    () => new Set(dailyLogs.map((l) => l.log_date.slice(0, 10))),
    [dailyLogs]
  );

  const todosByDate = useMemo(() => {
    const map = new Map<string, Todo[]>();
    for (const todo of todos) {
      if (!todo.due_date) continue;
      const bucket = map.get(todo.due_date) ?? [];
      bucket.push(todo);
      map.set(todo.due_date, bucket);
    }
    return map;
  }, [todos]);

  const unscheduledTodos = useMemo(
    () => todos.filter((t) => !t.due_date && !t.completed),
    [todos]
  );

  const selectedDayTodos = todosByDate.get(selectedDate) ?? [];

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  function jumpToToday() {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDate(todayStr);
  }

  async function handleQuickAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed || adding) return;
    setAdding(true);
    try {
      await onCreateTodo({
        list_id: quickListId || defaultListId || lists[0]?.id || null,
        title: trimmed,
        priority: quickPriority,
        due_date: selectedDate,
      });
      setQuickTitle('');
    } finally {
      setAdding(false);
    }
  }

  const monthTitle = `${viewYear} 年 ${viewMonth + 1} 月`;

  return (
    <div className="calendar-layout">
      <section className="panel-card calendar-board" aria-label="任务日历">
        <div className="calendar-toolbar">
          <div>
            <h1 className="view-title">{monthTitle}</h1>
            <p className="view-subtitle">按截止日期查看排期，点击任意日期管理当天任务</p>
          </div>

          <div className="calendar-nav-btns">
            <button
              id="btn-cal-prev"
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={() => shiftMonth(-1)}
              aria-label="上个月"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              id="btn-cal-today"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={jumpToToday}
            >
              今天
            </button>
            <button
              id="btn-cal-next"
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={() => shiftMonth(1)}
              aria-label="下个月"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="calendar-weekdays" aria-hidden="true">
          {WEEKDAYS.map((day) => (
            <div key={day} className="calendar-weekday">
              周{day}
            </div>
          ))}
        </div>

        <div className="calendar-grid" role="grid">
          {cells.map((cell) => {
            const dayTodos = todosByDate.get(cell.dateStr) ?? [];
            const isSelected = cell.dateStr === selectedDate;
            const doneCount = dayTodos.filter((t) => t.completed).length;
            const hasJournal = dailyLogDates.has(cell.dateStr);

            return (
              <button
                key={cell.dateStr}
                type="button"
                className={[
                  'calendar-cell',
                  !cell.inCurrentMonth ? 'is-outside' : '',
                  cell.isToday ? 'is-today' : '',
                  isSelected ? 'is-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setSelectedDate(cell.dateStr)}
              >
                <div className="calendar-cell-top">
                  <span className="calendar-day-num">{cell.dayNumber}</span>
                  <span className="calendar-cell-indicators">
                    {hasJournal && (
                      <span className="calendar-journal-dot" title="已写当日日报" />
                    )}
                    {dayTodos.length > 0 && (
                      <span className="calendar-day-count">
                        {doneCount}/{dayTodos.length}
                      </span>
                    )}
                  </span>
                </div>

                {dayTodos.length > 0 && (
                  <div className="calendar-cell-items">
                    {dayTodos.slice(0, 2).map((item) => (
                      <span
                        key={item.id}
                        className={`calendar-pill priority-${item.priority} ${
                          item.completed ? 'is-done' : ''
                        }`}
                      >
                        {item.title}
                      </span>
                    ))}
                    {dayTodos.length > 2 && (
                      <span className="calendar-more">+{dayTodos.length - 2} 项</span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <aside className="calendar-sidebar">
        <section className="panel-card day-agenda-card">
          <div className="day-agenda-header">
            <div className="day-agenda-title">
              <CalendarIcon size={16} />
              <h2>{selectedDate === todayStr ? `今天 · ${selectedDate}` : selectedDate}</h2>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onOpenDailyLog(selectedDate)}
            >
              <BookOpen size={13} />
              <span>{dailyLogDates.has(selectedDate) ? '查看日报' : '写日报'}</span>
            </button>
          </div>

          <form className="day-quick-form" onSubmit={handleQuickAdd}>
            <input
              id="calendar-quick-todo"
              type="text"
              className="input input-sm"
              placeholder={`为 ${selectedDate.slice(5)} 添加任务...`}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
            />
            <div className="day-quick-controls">
              <select
                className="select-compact"
                value={quickPriority}
                onChange={(e) => setQuickPriority(e.target.value as Priority)}
                aria-label="优先级"
              >
                <option value="high">高优先级</option>
                <option value="medium">中优先级</option>
                <option value="low">低优先级</option>
              </select>
              {lists.length > 1 && (
                <select
                  className="select-compact"
                  value={quickListId || lists[0]?.id || ''}
                  onChange={(e) => setQuickListId(e.target.value)}
                  aria-label="所属清单"
                >
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={!quickTitle.trim() || adding}
              >
                <Plus size={14} />
                添加
              </button>
            </div>
          </form>

          {selectedDayTodos.length === 0 ? (
            <p className="comments-empty">这一天暂无截止任务，可在上方快速安排一项。</p>
          ) : (
            <ul className="agenda-list">
              {selectedDayTodos.map((todo) => (
                <li
                  key={todo.id}
                  className={`agenda-item ${todo.completed ? 'is-done' : ''}`}
                >
                  <button
                    type="button"
                    className={`todo-checkbox sm ${todo.completed ? 'is-checked' : ''}`}
                    onClick={() => onToggleTodo(todo)}
                    aria-label={todo.title}
                  >
                    {todo.completed && <Check size={11} strokeWidth={3} />}
                  </button>
                  <button
                    type="button"
                    className="agenda-item-body"
                    onClick={() => onSelectTodo(todo)}
                  >
                    <span className="agenda-item-title">{todo.title}</span>
                    <span className="agenda-item-sub">
                      进度 {todo.progress}% ·{' '}
                      {todo.priority === 'high'
                        ? '高优先级'
                        : todo.priority === 'medium'
                          ? '中优先级'
                          : '低优先级'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {unscheduledTodos.length > 0 && (
          <section className="panel-card day-agenda-card">
            <div className="day-agenda-header">
              <h3 className="drawer-section-title">待排期任务（无截止日）</h3>
              <span className="drawer-section-count">{unscheduledTodos.length}</span>
            </div>
            <ul className="agenda-list">
              {unscheduledTodos.slice(0, 6).map((todo) => (
                <li key={todo.id} className="agenda-item">
                  <span className={`priority-dot ${todo.priority}`} />
                  <button
                    type="button"
                    className="agenda-item-body"
                    onClick={() => onSelectTodo(todo)}
                  >
                    <span className="agenda-item-title">{todo.title}</span>
                    <span className="agenda-item-sub">进度 {todo.progress}% · 点击设置日期</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
