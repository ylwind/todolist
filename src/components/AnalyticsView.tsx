import { useMemo, useState } from 'react';
import { Globe, Lock } from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import type { DailyLog, Priority, Todo, TodoActivityLog, TodoList } from '../types/todo';

interface AnalyticsViewProps {
  todos: Todo[];
  lists: TodoList[];
  activityLogs: TodoActivityLog[];
  dailyLogs: DailyLog[];
  onOpenList: (listId: string) => void;
}

interface HeatmapCell {
  dateStr: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  month: number;
  dayOfMonth: number;
}

const HEATMAP_WEEKS = 26;

function getLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 5) return 3;
  return 4;
}

export function AnalyticsView({
  todos,
  lists,
  activityLogs,
  dailyLogs,
  onOpenList,
}: AnalyticsViewProps) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [anchorDate] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });

  // Build daily activity score map combining activity logs + todo completed_at / created_at + daily reports
  const { dailyCounts, heatmapColumns, monthLabels, currentStreak, longestStreak, totalActiveDays } =
    useMemo(() => {
      const counts = new Map<string, number>();

      for (const log of activityLogs) {
        const key = log.activity_date.slice(0, 10);
        counts.set(key, (counts.get(key) ?? 0) + (log.weight || 1));
      }

      for (const daily of dailyLogs) {
        const key = daily.log_date.slice(0, 10);
        counts.set(key, (counts.get(key) ?? 0) + 2);
      }

      // Ensure completed todos without explicit logs still show up on the heatmap
      const loggedTodoIds = new Set(activityLogs.map((l) => l.todo_id).filter(Boolean));
      for (const todo of todos) {
        if (!loggedTodoIds.has(todo.id)) {
          const createdKey = todo.created_at.slice(0, 10);
          counts.set(createdKey, (counts.get(createdKey) ?? 0) + 1);
          if (todo.completed && todo.completed_at) {
            const doneKey = todo.completed_at.slice(0, 10);
            counts.set(doneKey, (counts.get(doneKey) ?? 0) + 2);
          }
        }
      }

      const today = anchorDate;

      // End of current week (Sunday) so columns align cleanly Mon -> Sun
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
          const count = isFuture ? 0 : (counts.get(dateStr) ?? 0);

          if (d === 0 && cellDate.getMonth() !== lastMonth) {
            labels.push({ colIndex: w, label: `${cellDate.getMonth() + 1}月` });
            lastMonth = cellDate.getMonth();
          }

          col.push({
            dateStr,
            count,
            level: isFuture ? 0 : getLevel(count),
            month: cellDate.getMonth() + 1,
            dayOfMonth: cellDate.getDate(),
          });
        }
        columns.push(col);
      }

      // Compute streaks across the past 180 days
      let curStreak = 0;
      let maxStreak = 0;
      let running = 0;
      let activeDays = 0;

      for (let offset = 180; offset >= 0; offset--) {
        const d = new Date(today);
        d.setDate(today.getDate() - offset);
        const key = formatDateISO(d);
        const val = counts.get(key) ?? 0;
        if (val > 0) {
          activeDays++;
          running++;
          if (running > maxStreak) maxStreak = running;
        } else {
          running = 0;
        }
      }

      // Current streak counts back from today (or yesterday if today hasn't logged yet)
      for (let offset = 0; offset <= 180; offset++) {
        const d = new Date(today);
        d.setDate(today.getDate() - offset);
        const val = counts.get(formatDateISO(d)) ?? 0;
        if (val > 0) {
          curStreak++;
        } else if (offset === 0) {
          continue;
        } else {
          break;
        }
      }

      return {
        dailyCounts: counts,
        heatmapColumns: columns,
        monthLabels: labels,
        currentStreak: curStreak,
        longestStreak: maxStreak,
        totalActiveDays: activeDays,
      };
    }, [activityLogs, dailyLogs, todos, anchorDate]);

  // Core statistics
  const metrics = useMemo(() => {
    const total = todos.length;
    const done = todos.filter((t) => t.status === 'done' || t.completed).length;
    const inProgress = todos.filter((t) => t.status === 'in_progress' && !t.completed).length;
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

    // Past 14 days trend bars
    const today = anchorDate;
    const recent14: { dateStr: string; label: string; count: number }[] = [];
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const dateStr = formatDateISO(d);
      recent14.push({
        dateStr,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        count: dailyCounts.get(dateStr) ?? 0,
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
  }, [todos, dailyCounts, anchorDate]);

  const selectedDayInfo = useMemo(() => {
    if (!selectedDay) return null;
    const count = dailyCounts.get(selectedDay) ?? 0;
    const matchedTodos = todos.filter(
      (t) =>
        t.due_date === selectedDay ||
        t.completed_at?.slice(0, 10) === selectedDay ||
        t.created_at.slice(0, 10) === selectedDay
    );
    const matchedJournal =
      dailyLogs.find((d) => d.log_date.slice(0, 10) === selectedDay) ?? null;
    return { date: selectedDay, count, matchedTodos, matchedJournal };
  }, [selectedDay, dailyCounts, todos, dailyLogs]);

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

  return (
    <div className="analytics-stack">
      <div className="section-heading-row">
        <div>
          <h1 className="view-title">效率统计与热力图</h1>
          <p className="view-subtitle">追踪连续打卡记录、任务平均进度与各清单执行情况</p>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="kpi-grid" aria-label="核心指标">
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
          <span className="kpi-label">近半年活跃天数</span>
          <strong className="kpi-value">
            {totalActiveDays}
            <span className="kpi-unit"> 天</span>
          </strong>
          <span className="kpi-sub">覆盖近 {HEATMAP_WEEKS} 周记录</span>
        </article>
      </section>

      {/* Git-style Contribution Heatmap */}
      <section className="panel-card heatmap-card" aria-label="Git 风格任务活动热力图">
        <div className="heatmap-header">
          <div>
            <h2 className="card-title">任务贡献热力图</h2>
            <p className="card-desc">
              新建、推进进度、完成任务与评论均会计入每日活跃度（点击格子查看当天详情）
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
                          selectedDay === cell.dateStr ? 'is-selected' : ''
                        }`}
                        title={`${cell.dateStr}：活跃度 ${cell.count}`}
                        aria-label={`${cell.dateStr} 活跃度 ${cell.count}`}
                        onClick={() => setSelectedDay(cell.dateStr)}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {selectedDayInfo && (
          <div className="heatmap-inspector">
            <div>
              <strong>{selectedDayInfo.date}</strong> · 当日活跃指数{' '}
              <strong>{selectedDayInfo.count}</strong>
              {selectedDayInfo.matchedJournal && (
                <span className="inspector-sub">
                  {' '}
                  · 已写日报《{selectedDayInfo.matchedJournal.title || '每日进展'}》
                </span>
              )}
              {selectedDayInfo.matchedTodos.length > 0 && (
                <span className="inspector-sub">
                  （涉及 {selectedDayInfo.matchedTodos.length} 条任务：
                  {selectedDayInfo.matchedTodos
                    .slice(0, 3)
                    .map((t) => t.title)
                    .join('、')}
                  ）
                </span>
              )}
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSelectedDay(null)}
            >
              收起
            </button>
          </div>
        )}
      </section>

      {/* Two-Column Breakdown */}
      <div className="analytics-two-col">
        {/* 14-day Trend */}
        <section className="panel-card breakdown-card">
          <h2 className="card-title">近 14 天每日活跃趋势</h2>
          <p className="card-desc">每日推进与完成任务的活跃强度变化</p>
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

        {/* Status & Priority Breakdown */}
        <section className="panel-card breakdown-card">
          <h2 className="card-title">状态与优先级分布</h2>
          <p className="card-desc">全局任务进展结构与高优先级消化率</p>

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
        <p className="card-desc">快速对比每个私有/公开清单的整体平均进度</p>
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
                  {list.visibility === 'public' ? <Globe size={14} /> : <Lock size={14} />}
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
