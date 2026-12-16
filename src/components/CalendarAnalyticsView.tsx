import { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar as CalendarIcon,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import type {
  DailyLog,
  NewTodoInput,
  Priority,
  Todo,
  TodoActivityLog,
  TodoComment,
  TodoList,
  TodoSubtask,
  UpdateTodoInput,
} from '../types/todo';
import { TodoComposer } from './TodoComposer';
import { TodoItem } from './TodoItem';

interface CalendarAnalyticsViewProps {
  todos: Todo[];
  lists: TodoList[];
  activityLogs: TodoActivityLog[];
  dailyLogs: DailyLog[];
  subtasksByTodo: Record<string, TodoSubtask[]>;
  commentsByTodo: Record<string, TodoComment[]>;
  submitting: boolean;
  onCreateTodo: (input: NewTodoInput) => Promise<void>;
  onToggleTodo: (todo: Todo) => void;
  onUpdateTodo: (id: string, patch: UpdateTodoInput) => Promise<void>;
  onDeleteTodo: (todo: Todo) => void;
  onSelectTodo: (todo: Todo) => void;
  onOpenDailyLog: (dateStr: string) => void;
  onOpenList: (listId: string) => void;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const HEATMAP_WEEKS = 26;

interface MiniCalendarCell {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

interface HeatmapCell {
  dateStr: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

function buildMonthCells(year: number, month: number, todayStr: string): MiniCalendarCell[] {
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const startDate = new Date(year, month, 1 - startOffset);

  const cells: MiniCalendarCell[] = [];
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

function getLoadLevel(todoCount: number): 0 | 1 | 2 | 3 | 4 {
  if (todoCount <= 0) return 0;
  if (todoCount === 1) return 1;
  if (todoCount === 2) return 2;
  if (todoCount <= 4) return 3;
  return 4;
}

function getHeatmapLevel(score: number): 0 | 1 | 2 | 3 | 4 {
  if (score <= 0) return 0;
  if (score === 1) return 1;
  if (score <= 3) return 2;
  if (score <= 5) return 3;
  return 4;
}

function formatDateLabel(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(dt);
    return `${dateStr} · ${weekday}`;
  } catch {
    return dateStr;
  }
}

export function CalendarAnalyticsView({
  todos,
  lists,
  activityLogs,
  dailyLogs,
  subtasksByTodo,
  commentsByTodo,
  submitting,
  onCreateTodo,
  onToggleTodo,
  onUpdateTodo,
  onDeleteTodo,
  onSelectTodo,
  onOpenDailyLog,
  onOpenList,
}: CalendarAnalyticsViewProps) {
  const [anchorDate] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const todayStr = formatDateISO(anchorDate);

  const [viewYear, setViewYear] = useState(anchorDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(anchorDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const listNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lists) map.set(l.id, l.title);
    return map;
  }, [lists]);

  const dailyLogMap = useMemo(() => {
    const map = new Map<string, DailyLog>();
    for (const log of dailyLogs) {
      map.set(log.log_date.slice(0, 10), log);
    }
    return map;
  }, [dailyLogs]);

  // Group todos by due_date for the compact mini-calendar & center day view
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

  const miniCells = useMemo(
    () => buildMonthCells(viewYear, viewMonth, todayStr),
    [viewYear, viewMonth, todayStr]
  );

  const selectedDayTodos = useMemo(() => {
    const items = [...(todosByDate.get(selectedDate) ?? [])];
    const rank = { high: 0, medium: 1, low: 2 };
    items.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return rank[a.priority] - rank[b.priority];
    });
    return items;
  }, [todosByDate, selectedDate]);

  const selectedDayJournal = dailyLogMap.get(selectedDate) ?? null;

  // Build Git-style heatmap + streaks
  const { dailyScores, heatmapColumns, monthLabels, currentStreak, longestStreak } = useMemo(() => {
    const scores = new Map<string, number>();

    for (const log of activityLogs) {
      const key = log.activity_date.slice(0, 10);
      scores.set(key, (scores.get(key) ?? 0) + (log.weight || 1));
    }

    for (const daily of dailyLogs) {
      const key = daily.log_date.slice(0, 10);
      scores.set(key, (scores.get(key) ?? 0) + 2);
    }

    const loggedTodoIds = new Set(activityLogs.map((l) => l.todo_id).filter(Boolean));
    for (const todo of todos) {
      if (!loggedTodoIds.has(todo.id)) {
        const createdKey = todo.created_at.slice(0, 10);
        scores.set(createdKey, (scores.get(createdKey) ?? 0) + 1);
        if (todo.completed && todo.completed_at) {
          const doneKey = todo.completed_at.slice(0, 10);
          scores.set(doneKey, (scores.get(doneKey) ?? 0) + 2);
        }
      }
    }

    const today = anchorDate;
    const dayOfWeekMon0 = (today.getDay() + 6) % 7;
    const startOfThisWeek = new Date(today);
    startOfThisWeek.setDate(today.getDate() - dayOfWeekMon0);

    const gridStart = new Date(startOfThisWeek);
    gridStart.setDate(startOfThisWeek.getDate() - (HEATMAP_WEEKS - 1) * 7);

    const columns: HeatmapCell[][] = [];
    const labels: { colIndex: number; label: string }[] = [];
    let lastMonth = -1;

    for (let w = 0; w < HEATMAP_WEEKS; w++) {
      const col: HeatmapCell[] = [];
      for (let d = 0; d < 7; d++) {
        const cellDate = new Date(gridStart);
        cellDate.setDate(gridStart.getDate() + w * 7 + d);
        const dateStr = formatDateISO(cellDate);
        const isFuture = cellDate.getTime() > today.getTime();
        const count = isFuture ? 0 : (scores.get(dateStr) ?? 0);

        if (d === 0 && cellDate.getMonth() !== lastMonth) {
          labels.push({ colIndex: w, label: `${cellDate.getMonth() + 1}月` });
          lastMonth = cellDate.getMonth();
        }

        col.push({
          dateStr,
          count,
          level: isFuture ? 0 : getHeatmapLevel(count),
        });
      }
      columns.push(col);
    }

    let curStreak = 0;
    let maxStreak = 0;
    let running = 0;

    for (let offset = 180; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const val = scores.get(formatDateISO(d)) ?? 0;
      if (val > 0) {
        running++;
        if (running > maxStreak) maxStreak = running;
      } else {
        running = 0;
      }
    }

    for (let offset = 0; offset <= 180; offset++) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const val = scores.get(formatDateISO(d)) ?? 0;
      if (val > 0) {
        curStreak++;
      } else if (offset === 0) {
        continue;
      } else {
        break;
      }
    }

    return {
      dailyScores: scores,
      heatmapColumns: columns,
      monthLabels: labels,
      currentStreak: curStreak,
      longestStreak: maxStreak,
    };
  }, [activityLogs, dailyLogs, todos, anchorDate]);

  // Core analytics metrics
  const metrics = useMemo(() => {
    const total = todos.length;
    const done = todos.filter((t) => t.completed || t.status === 'done').length;
    const inProgress = todos.filter((t) => !t.completed && t.status === 'in_progress').length;
    const todoCount = total - done - inProgress;
    const avgProgress =
      total === 0
        ? 0
        : Math.round(todos.reduce((acc, item) => acc + item.progress, 0) / total);

    const priorityBreakdown: {
      key: Priority;
      label: string;
      total: number;
      done: number;
      pct: number;
    }[] = (
      [
        { key: 'high', label: '高优先级' },
        { key: 'medium', label: '中优先级' },
        { key: 'low', label: '低优先级' },
      ] as const
    ).map((p) => {
      const items = todos.filter((t) => t.priority === p.key);
      const completed = items.filter((t) => t.completed).length;
      return {
        key: p.key,
        label: p.label,
        total: items.length,
        done: completed,
        pct: items.length === 0 ? 0 : Math.round((completed / items.length) * 100),
      };
    });

    const recent14: { dateStr: string; label: string; count: number }[] = [];
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(anchorDate);
      d.setDate(anchorDate.getDate() - offset);
      const dateStr = formatDateISO(d);
      recent14.push({
        dateStr,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        count: dailyScores.get(dateStr) ?? 0,
      });
    }
    const max14 = Math.max(1, ...recent14.map((r) => r.count));

    return {
      total,
      done,
      inProgress,
      todoCount,
      avgProgress,
      priorityBreakdown,
      recent14,
      max14,
    };
  }, [todos, dailyScores, anchorDate]);

  const listSummaries = useMemo(() => {
    return lists.map((list) => {
      const items = todos.filter((t) => t.list_id === list.id);
      const avg =
        items.length === 0
          ? 0
          : Math.round(items.reduce((sum, item) => sum + item.progress, 0) / items.length);
      const completed = items.filter((t) => t.completed).length;
      return { list, total: items.length, completed, avg };
    });
  }, [lists, todos]);

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  function selectDateAndSyncMonth(dateStr: string) {
    setSelectedDate(dateStr);
    const [y, m] = dateStr.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
  }

  const monthTitle = `${viewYear} 年 ${viewMonth + 1} 月`;

  return (
    <div className="cal-analytics-stack">
      {/* Top Integrated Workspace: Compact Mini Calendar (Left) + Spacious Selected Day Todos (Center/Main) */}
      <section className="cal-studio-layout" aria-label="日历与当日待办">
        {/* Left Compact Mini Calendar */}
        <aside className="panel-card mini-cal-card">
          <div className="mini-cal-header">
            <h2 className="mini-cal-title">{monthTitle}</h2>
            <div className="calendar-nav-btns">
              <button
                id="btn-cal-prev"
                type="button"
                className="btn btn-ghost btn-icon-xs"
                onClick={() => shiftMonth(-1)}
                aria-label="上个月"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                id="btn-cal-today"
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={() => selectDateAndSyncMonth(todayStr)}
              >
                今天
              </button>
              <button
                id="btn-cal-next"
                type="button"
                className="btn btn-ghost btn-icon-xs"
                onClick={() => shiftMonth(1)}
                aria-label="下个月"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div className="mini-cal-weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className="mini-cal-grid" role="grid">
            {miniCells.map((cell) => {
              const count = (todosByDate.get(cell.dateStr) ?? []).length;
              const loadLevel = getLoadLevel(count);
              const isSelected = cell.dateStr === selectedDate;
              const hasJournal = dailyLogMap.has(cell.dateStr);

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  className={[
                    'mini-cal-cell',
                    `load-${loadLevel}`,
                    !cell.inCurrentMonth ? 'is-outside' : '',
                    cell.isToday ? 'is-today' : '',
                    isSelected ? 'is-selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  title={`${cell.dateStr} · ${count} 项待办${hasJournal ? ' · 已写日报' : ''}`}
                  onClick={() => setSelectedDate(cell.dateStr)}
                >
                  <span className="mini-cal-num">{cell.dayNumber}</span>
                  {hasJournal && <span className="mini-cal-journal-dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <div className="mini-cal-footer">
            <span className="mini-cal-hint">颜色深浅代表当天待办数量</span>
            <div className="heatmap-legend" aria-hidden="true">
              <span>少</span>
              <span className="hm-cell level-0" />
              <span className="hm-cell level-1" />
              <span className="hm-cell level-2" />
              <span className="hm-cell level-3" />
              <span className="hm-cell level-4" />
              <span>多</span>
            </div>
          </div>
        </aside>

        {/* Center / Main Spacious Selected Date Todos & Inline Composer */}
        <div className="day-main-panel">
          <div className="day-main-header">
            <div className="day-main-title-group">
              <div className="day-main-date-row">
                <CalendarIcon size={18} />
                <h1 className="view-title compact">
                  {selectedDate === todayStr
                    ? `今天 · ${formatDateLabel(selectedDate)}`
                    : formatDateLabel(selectedDate)}
                </h1>
              </div>
              <p className="view-subtitle">
                当日共 {selectedDayTodos.length} 项待办
                {selectedDayJournal ? ` · 已写日报《${selectedDayJournal.title || '每日进展'}》` : ''}
              </p>
            </div>

            <button
              id="btn-cal-open-journal"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onOpenDailyLog(selectedDate)}
            >
              <BookOpen size={14} />
              <span>{selectedDayJournal ? '查看当日日报' : '写当日日报'}</span>
            </button>
          </div>

          {/* Spacious Full-Width Composer for Selected Date */}
          <TodoComposer
            key={selectedDate}
            listId={lists[0]?.id ?? null}
            lists={lists}
            defaultDueDate={selectedDate}
            placeholder={`为 ${selectedDate} 添加待办事项，按 Enter 快速创建...`}
            submitting={submitting}
            onCreate={onCreateTodo}
          />

          <div className="todo-list-panel">
            {selectedDayTodos.length === 0 ? (
              <div className="empty-state compact">
                <div className="empty-icon" aria-hidden="true">
                  <CheckCheck size={20} />
                </div>
                <h3 className="empty-title">{selectedDate} 暂无排期任务</h3>
                <p className="empty-desc">可在上方直接添加该日期的待办，或点击左侧小日历切换其它日期。</p>
              </div>
            ) : (
              <ul className="todo-list">
                {selectedDayTodos.map((todo) => {
                  const subs = subtasksByTodo[todo.id] ?? [];
                  const comms = commentsByTodo[todo.id] ?? [];
                  return (
                    <TodoItem
                      key={todo.id}
                      todo={todo}
                      isOwner
                      listLabel={todo.list_id ? listNameById.get(todo.list_id) : undefined}
                      subtaskCount={subs.length}
                      completedSubtaskCount={subs.filter((s) => s.completed).length}
                      commentCount={comms.length}
                      onToggle={onToggleTodo}
                      onUpdate={onUpdateTodo}
                      onDelete={onDeleteTodo}
                      onOpenDetail={onSelectTodo}
                    />
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Integrated Git-style Contribution Heatmap */}
      <section className="panel-card heatmap-card" aria-label="Git 风格任务活动热力图">
        <div className="heatmap-header">
          <div>
            <h2 className="card-title">贡献热力图</h2>
            <p className="card-desc">
              新建、推进进度、完成任务与撰写日报均会计入每日活跃度（点击格子可联动上方日历查看该日）
            </p>
          </div>
          <div className="heatmap-legend" aria-hidden="true">
            <span>少</span>
            <span className="hm-cell level-0" />
            <span className="hm-cell level-1" />
            <span className="hm-cell level-2" />
            <span className="hm-cell level-3" />
            <span className="hm-cell level-4" />
            <span>多</span>
          </div>
        </div>

        <div className="heatmap-scroll">
          <div className="heatmap-inner">
            <div className="heatmap-months" aria-hidden="true">
              <span className="heatmap-weekday-spacer" />
              <div className="heatmap-month-track">
                {heatmapColumns.map((_col, colIdx) => {
                  const found = monthLabels.find((m) => m.colIndex === colIdx);
                  return (
                    <span key={colIdx} className="heatmap-month-cell">
                      {found ? found.label : ''}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="heatmap-body">
              <div className="heatmap-weekdays" aria-hidden="true">
                <span>一</span>
                <span />
                <span>三</span>
                <span />
                <span>五</span>
                <span />
                <span>日</span>
              </div>

              <div className="heatmap-grid">
                {heatmapColumns.map((col, colIdx) => (
                  <div key={colIdx} className="heatmap-col">
                    {col.map((cell) => (
                      <button
                        key={cell.dateStr}
                        type="button"
                        className={`hm-cell level-${cell.level} ${
                          selectedDate === cell.dateStr ? 'is-selected' : ''
                        }`}
                        title={`${cell.dateStr}：活跃度 ${cell.count}`}
                        aria-label={`${cell.dateStr} 活跃度 ${cell.count}`}
                        onClick={() => selectDateAndSyncMonth(cell.dateStr)}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="kpi-grid" aria-label="核心统计指标">
        <article className="panel-card kpi-card">
          <span className="kpi-label">总完成任务</span>
          <strong className="kpi-value">
            {metrics.done}
            <span className="kpi-unit"> / {metrics.total}</span>
          </strong>
          <span className="kpi-sub">
            完成率 {metrics.total === 0 ? 0 : Math.round((metrics.done / metrics.total) * 100)}%
          </span>
        </article>

        <article className="panel-card kpi-card">
          <span className="kpi-label">当前连续打卡</span>
          <strong className="kpi-value">
            {currentStreak}
            <span className="kpi-unit"> 天</span>
          </strong>
          <span className="kpi-sub">最长连续 {longestStreak} 天</span>
        </article>

        <article className="panel-card kpi-card">
          <span className="kpi-label">任务平均进度</span>
          <strong className="kpi-value">
            {metrics.avgProgress}
            <span className="kpi-unit">%</span>
          </strong>
          <span className="kpi-sub">进行中 {metrics.inProgress} 项</span>
        </article>

        <article className="panel-card kpi-card">
          <span className="kpi-label">累计每日进展</span>
          <strong className="kpi-value">
            {dailyLogs.length}
            <span className="kpi-unit"> 篇</span>
          </strong>
          <span className="kpi-sub">覆盖近 {HEATMAP_WEEKS} 周趋势</span>
        </article>
      </section>

      {/* Trend & Breakdown */}
      <div className="analytics-two-col">
        <section className="panel-card breakdown-card">
          <h2 className="card-title">近 14 天每日活跃趋势</h2>
          <p className="card-desc">每日推进、完成任务与写日报的活跃强度</p>
          <div className="trend-bars" role="img" aria-label="近14天活跃柱状图">
            {metrics.recent14.map((day) => {
              const heightPct = Math.max(8, Math.round((day.count / metrics.max14) * 100));
              return (
                <div key={day.dateStr} className="trend-col" title={`${day.dateStr}: ${day.count}`}>
                  <div className="trend-bar-track">
                    <div
                      className={`trend-bar-fill ${day.count === 0 ? 'is-empty' : ''}`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="trend-label">{day.label.split('/')[1]}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel-card breakdown-card">
          <h2 className="card-title">状态与优先级分布</h2>
          <p className="card-desc">全局任务进展结构与各优先级完成率</p>

          <div className="stacked-status-bar" aria-label="状态比例">
            {metrics.total > 0 ? (
              <>
                <div
                  className="stacked-seg seg-done"
                  style={{ width: `${(metrics.done / metrics.total) * 100}%` }}
                  title={`已完成 ${metrics.done}`}
                />
                <div
                  className="stacked-seg seg-progress"
                  style={{ width: `${(metrics.inProgress / metrics.total) * 100}%` }}
                  title={`进行中 ${metrics.inProgress}`}
                />
                <div
                  className="stacked-seg seg-todo"
                  style={{ width: `${(metrics.todoCount / metrics.total) * 100}%` }}
                  title={`待开始 ${metrics.todoCount}`}
                />
              </>
            ) : (
              <div className="stacked-seg seg-todo" style={{ width: '100%' }} />
            )}
          </div>

          <div className="stacked-legend">
            <span>
              <i className="dot-done" /> 已完成 {metrics.done}
            </span>
            <span>
              <i className="dot-progress" /> 进行中 {metrics.inProgress}
            </span>
            <span>
              <i className="dot-todo" /> 待开始 {metrics.todoCount}
            </span>
          </div>

          <div className="priority-bars">
            {metrics.priorityBreakdown.map((item) => (
              <div key={item.key} className="priority-stat-row">
                <div className="priority-stat-top">
                  <span>
                    <span className={`priority-dot ${item.key}`} /> {item.label}
                  </span>
                  <span>
                    {item.done}/{item.total} ({item.pct}%)
                  </span>
                </div>
                <div className="todo-mini-track">
                  <div
                    className={`todo-mini-fill fill-${item.key}`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Per-list Progress */}
      <section className="panel-card breakdown-card">
        <h2 className="card-title">各清单完成进度</h2>
        <p className="card-desc">点击任意清单直接进入管理任务</p>
        <div className="list-progress-grid">
          {listSummaries.map(({ list, total, completed, avg }) => (
            <button
              key={list.id}
              type="button"
              className="list-progress-row"
              onClick={() => onOpenList(list.id)}
            >
              <div className="list-progress-info">
                <span className="list-progress-name">
                  <strong>{list.title}</strong>
                </span>
                <span className="list-progress-meta">
                  已完成 {completed}/{total} · 平均进度 {avg}%
                </span>
              </div>
              <div className="todo-mini-track wide">
                <div className="todo-mini-fill" style={{ width: `${avg}%` }} />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
