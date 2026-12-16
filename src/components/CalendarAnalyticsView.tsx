import { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar as CalendarIcon,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Flame,
  UserCheck,
  X,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import { isTaskInDateScope } from '../lib/taskSchedule';
import type {
  DailyLog,
  Priority,
  Todo,
  TodoActivityLog,
  TodoComment,
  TodoList,
  TodoSubtask,
} from '../types/todo';
import { TodoItem } from './TodoItem';

type OwnershipFilter = 'all' | 'mine' | 'delegated';

interface CalendarAnalyticsViewProps {
  todos: Todo[];
  lists: TodoList[];
  activityLogs: TodoActivityLog[];
  dailyLogs: DailyLog[];
  selectedListId: string;
  onSelectListId: (listId: string) => void;
  subtasksByTodo: Record<string, TodoSubtask[]>;
  commentsByTodo: Record<string, TodoComment[]>;
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  onToggleTodo: (todo: Todo) => void;
  onEditTodo: (todo: Todo) => void;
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
  selectedListId,
  onSelectListId,
  subtasksByTodo,
  commentsByTodo,
  selectedDate,
  onSelectDate,
  onToggleTodo,
  onEditTodo,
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
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('all');
  const [statsModalOpen, setStatsModalOpen] = useState(false);

  const listNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lists) map.set(l.id, l.title);
    return map;
  }, [lists]);

  const scopedTodos = useMemo(() => {
    return todos.filter((t) => {
      if (selectedListId !== '__all__' && t.list_id !== selectedListId) return false;
      if (ownershipFilter === 'mine' && !t.is_mine) return false;
      if (ownershipFilter === 'delegated' && t.is_mine) return false;
      return true;
    });
  }, [todos, selectedListId, ownershipFilter]);

  const scopedTodoIds = useMemo(() => new Set(scopedTodos.map((t) => t.id)), [scopedTodos]);

  const scopedActivityLogs = useMemo(() => {
    if (selectedListId === '__all__' && ownershipFilter === 'all') return activityLogs;
    return activityLogs.filter((l) => l.todo_id && scopedTodoIds.has(l.todo_id));
  }, [activityLogs, selectedListId, ownershipFilter, scopedTodoIds]);

  const dailyLogMap = useMemo(() => {
    const map = new Map<string, DailyLog>();
    for (const log of dailyLogs) {
      map.set(log.log_date.slice(0, 10), log);
    }
    return map;
  }, [dailyLogs]);

  const miniCells = useMemo(
    () => buildMonthCells(viewYear, viewMonth, todayStr),
    [viewYear, viewMonth, todayStr]
  );

  // Unified coverage map for every cell in the visible mini-calendar:
  // Incomplete tasks whose time span covers the date (+ overdue on today) + tasks completed on that date
  const todosByCellDate = useMemo(() => {
    const map = new Map<string, Todo[]>();
    for (const cell of miniCells) {
      const matched = scopedTodos.filter((todo) =>
        isTaskInDateScope(todo, cell.dateStr, todayStr)
      );
      if (matched.length > 0) {
        map.set(cell.dateStr, matched);
      }
    }
    return map;
  }, [miniCells, scopedTodos, todayStr]);

  const selectedDayTodos = useMemo(() => {
    const items = scopedTodos.filter((todo) =>
      isTaskInDateScope(todo, selectedDate, todayStr)
    );
    const rank = { high: 0, medium: 1, low: 2 };
    items.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return rank[a.priority] - rank[b.priority];
    });
    return items;
  }, [scopedTodos, selectedDate, todayStr]);

  const selectedDayJournal = dailyLogMap.get(selectedDate) ?? null;

  // Build Git-style heatmap + streaks (filtered by selected list)
  const { dailyScores, heatmapColumns, monthLabels, currentStreak, longestStreak } = useMemo(() => {
    const scores = new Map<string, number>();

    for (const log of scopedActivityLogs) {
      const key = log.activity_date.slice(0, 10);
      scores.set(key, (scores.get(key) ?? 0) + (log.weight || 1));
    }

    if (selectedListId === '__all__') {
      for (const daily of dailyLogs) {
        const key = daily.log_date.slice(0, 10);
        scores.set(key, (scores.get(key) ?? 0) + 2);
      }
    }

    const loggedTodoIds = new Set(scopedActivityLogs.map((l) => l.todo_id).filter(Boolean));
    for (const todo of scopedTodos) {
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
  }, [scopedActivityLogs, dailyLogs, scopedTodos, selectedListId, anchorDate]);

  // Core analytics metrics (rendered inside the Stats Modal on click)
  const metrics = useMemo(() => {
    const total = scopedTodos.length;
    const done = scopedTodos.filter((t) => t.completed || t.status === 'done').length;
    const inProgress = scopedTodos.filter((t) => !t.completed && t.status === 'in_progress').length;
    const todoCount = total - done - inProgress;
    const avgProgress =
      total === 0
        ? 0
        : Math.round(scopedTodos.reduce((acc, item) => acc + item.progress, 0) / total);
    const completionRate = total === 0 ? 0 : Math.round((done / total) * 100);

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
      const items = scopedTodos.filter((t) => t.priority === p.key);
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
      completionRate,
      priorityBreakdown,
      recent14,
      max14,
    };
  }, [scopedTodos, dailyScores, anchorDate]);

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
    onSelectDate(dateStr);
    const [y, m] = dateStr.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
  }

  const monthTitle = `${viewYear} 年 ${viewMonth + 1} 月`;

  return (
    <div className="stats-studio">
      {/* List & Ownership Filter Bar for Stats & Calendar */}
      <div className="stats-filter-row">
        <div className="stats-filter-bar" role="tablist" aria-label="按清单筛选统计">
          <button
            id="stats-list-pill-all"
            type="button"
            role="tab"
            aria-selected={selectedListId === '__all__'}
            className={`list-pill ${selectedListId === '__all__' ? 'is-active' : ''}`}
            onClick={() => onSelectListId('__all__')}
          >
            <span>全部清单</span>
            <span className="list-pill-count">{todos.length}</span>
          </button>

          {lists.map((list) => {
            const active = selectedListId === list.id;
            const count = todos.filter((t) => t.list_id === list.id).length;
            return (
              <button
                key={list.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`list-pill ${active ? 'is-active' : ''}`}
                onClick={() => onSelectListId(list.id)}
              >
                <span>{list.title}</span>
                <span className="list-pill-count">{count}</span>
              </button>
            );
          })}
        </div>

        <label className="list-filter-select-wrap" aria-label="按负责方式筛选统计">
          <UserCheck size={14} />
          <select
            id="stats-ownership-filter"
            className="list-filter-select"
            value={ownershipFilter}
            onChange={(e) => setOwnershipFilter(e.target.value as OwnershipFilter)}
          >
            <option value="all">全部负责方式</option>
            <option value="mine">仅看自己完成</option>
            <option value="delegated">仅看指派他人</option>
          </select>
        </label>
      </div>

      <section className="cal-studio-layout" aria-label="统计与日历工作台">
        {/* Left Column: Compact Mini-Calendar + Clickable Stats Modal Trigger */}
        <aside className="stats-left-rail">
          <div className="panel-card mini-cal-card">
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
                const count = (todosByCellDate.get(cell.dateStr) ?? []).length;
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
                    onClick={() => onSelectDate(cell.dateStr)}
                  >
                    <span className="mini-cal-num">{cell.dayNumber}</span>
                    {hasJournal && <span className="mini-cal-journal-dot" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <div className="mini-cal-footer">
              <span className="mini-cal-hint">颜色深浅代表覆盖待办数</span>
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
          </div>

          {/* Clickable Summary Card -> Opens Detailed Stats Modal */}
          <button
            id="btn-open-stats-modal"
            type="button"
            className="panel-card stats-summary-trigger"
            onClick={() => setStatsModalOpen(true)}
          >
            <div className="stats-summary-top">
              <span className="stats-summary-label">
                <BarChart3 size={15} />
                <strong>效率统计总览</strong>
              </span>
              <span className="stats-summary-link">查看详情 →</span>
            </div>

            <div className="stats-summary-grid">
              <div className="stats-mini-metric">
                <span>已完成</span>
                <strong>
                  {metrics.done}/{metrics.total}
                </strong>
              </div>
              <div className="stats-mini-metric">
                <span>连续打卡</span>
                <strong>{currentStreak} 天</strong>
              </div>
              <div className="stats-mini-metric">
                <span>平均进度</span>
                <strong>{metrics.avgProgress}%</strong>
              </div>
              <div className="stats-mini-metric">
                <span>每日进展</span>
                <strong>{dailyLogs.length} 篇</strong>
              </div>
            </div>
          </button>
        </aside>

        {/* Right Column: Adaptive-Width Heatmap ON TOP + Selected Date & Todos BELOW */}
        <div className="stats-right-main">
          {/* Top: Full Adaptive-Width Git Contribution Heatmap */}
          <section className="panel-card heatmap-card adaptive" aria-label="贡献热力图">
            <div className="heatmap-header compact">
              <div className="heatmap-title-inline">
                <h2 className="card-title">活跃热力图</h2>
                <button
                  type="button"
                  className="streak-chip"
                  onClick={() => setStatsModalOpen(true)}
                  title="点击查看完整统计详情"
                >
                  <Flame size={13} />
                  <span>连续 {currentStreak} 天 · 完成率 {metrics.completionRate}%</span>
                </button>
              </div>

              <div className="heatmap-header-right">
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
            </div>

            <div className="heatmap-adaptive-wrap">
              <div className="heatmap-adaptive-months" aria-hidden="true">
                <span className="heatmap-weekday-spacer" />
                <div className="heatmap-adaptive-month-track">
                  {heatmapColumns.map((_col, colIdx) => {
                    const found = monthLabels.find((m) => m.colIndex === colIdx);
                    return (
                      <span key={colIdx} className="heatmap-adaptive-month-cell">
                        {found ? found.label : ''}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="heatmap-adaptive-body">
                <div className="heatmap-adaptive-weekdays" aria-hidden="true">
                  <span>一</span>
                  <span />
                  <span>三</span>
                  <span />
                  <span>五</span>
                  <span />
                  <span>日</span>
                </div>

                <div className="heatmap-adaptive-grid">
                  {heatmapColumns.map((col, colIdx) => (
                    <div key={colIdx} className="heatmap-adaptive-col">
                      {col.map((cell) => (
                        <button
                          key={cell.dateStr}
                          type="button"
                          className={`hm-cell fluid level-${cell.level} ${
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
          </section>

          {/* Below Heatmap: Selected Date Header + Todos */}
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
                  当日共 {selectedDayTodos.length} 项（待完成{' '}
                  {selectedDayTodos.filter((t) => !t.completed).length} · 当日完成{' '}
                  {selectedDayTodos.filter((t) => t.completed).length}）
                  {selectedDayJournal
                    ? ` · 已写日报《${selectedDayJournal.title || '每日进展'}》`
                    : ''}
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

            <div className="todo-list-panel">
              {selectedDayTodos.length === 0 ? (
                <div className="empty-state compact">
                  <div className="empty-icon" aria-hidden="true">
                    <CheckCheck size={20} />
                  </div>
                  <h3 className="empty-title">{selectedDate} 暂无覆盖待办</h3>
                  <p className="empty-desc">
                    点击右下角圆形 + 按钮即可为 {selectedDate} 添加新任务，或点击左侧小日历 / 上方热力图切换日期。
                  </p>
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
                        listLabel={
                          todo.list_id ? (listNameById.get(todo.list_id) ?? '默认清单') : '默认清单'
                        }
                        subtaskCount={subs.length}
                        completedSubtaskCount={subs.filter((s) => s.completed).length}
                        commentCount={comms.length}
                        onToggle={onToggleTodo}
                        onEdit={onEditTodo}
                        onDelete={onDeleteTodo}
                        onOpenDetail={onSelectTodo}
                      />
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Detailed Statistics Modal (弹层) */}
      {statsModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stats-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setStatsModalOpen(false);
          }}
        >
          <div className="modal-card modal-wide">
            <div className="modal-header">
              <div>
                <h2 id="stats-modal-title" className="modal-title">
                  效率统计详情
                </h2>
                <p className="modal-desc">全局任务完成趋势、优先级消化率与各清单进展</p>
              </div>
              <button
                id="btn-close-stats-modal"
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setStatsModalOpen(false)}
                aria-label="关闭统计弹层"
              >
                <X size={18} />
              </button>
            </div>

            <div className="stats-modal-body">
              <section className="kpi-grid" aria-label="核心统计指标">
                <article className="kpi-subcard">
                  <span className="kpi-label">总完成任务</span>
                  <strong className="kpi-value">
                    {metrics.done}
                    <span className="kpi-unit"> / {metrics.total}</span>
                  </strong>
                  <span className="kpi-sub">完成率 {metrics.completionRate}%</span>
                </article>

                <article className="kpi-subcard">
                  <span className="kpi-label">当前连续打卡</span>
                  <strong className="kpi-value">
                    {currentStreak}
                    <span className="kpi-unit"> 天</span>
                  </strong>
                  <span className="kpi-sub">最长连续 {longestStreak} 天</span>
                </article>

                <article className="kpi-subcard">
                  <span className="kpi-label">任务平均进度</span>
                  <strong className="kpi-value">
                    {metrics.avgProgress}
                    <span className="kpi-unit">%</span>
                  </strong>
                  <span className="kpi-sub">进行中 {metrics.inProgress} 项</span>
                </article>

                <article className="kpi-subcard">
                  <span className="kpi-label">累计每日进展</span>
                  <strong className="kpi-value">
                    {dailyLogs.length}
                    <span className="kpi-unit"> 篇</span>
                  </strong>
                  <span className="kpi-sub">覆盖近 {HEATMAP_WEEKS} 周</span>
                </article>
              </section>

              <div className="analytics-two-col">
                <section className="kpi-subcard">
                  <h3 className="card-title">近 14 天每日活跃趋势</h3>
                  <div className="trend-bars" role="img" aria-label="近14天活跃柱状图">
                    {metrics.recent14.map((day) => {
                      const heightPct = Math.max(8, Math.round((day.count / metrics.max14) * 100));
                      return (
                        <div
                          key={day.dateStr}
                          className="trend-col"
                          title={`${day.dateStr}: ${day.count}`}
                        >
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

                <section className="kpi-subcard">
                  <h3 className="card-title">状态与优先级分布</h3>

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

              <section className="kpi-subcard">
                <h3 className="card-title">各清单完成进度</h3>
                <div className="list-progress-grid">
                  {listSummaries.map(({ list, total, completed, avg }) => (
                    <button
                      key={list.id}
                      type="button"
                      className="list-progress-row"
                      onClick={() => {
                        setStatsModalOpen(false);
                        onOpenList(list.id);
                      }}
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
          </div>
        </div>
      )}
    </div>
  );
}
