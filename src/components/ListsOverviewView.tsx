import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FolderKanban,
  Pencil,
  Plus,
  Sunrise,
  Trash2,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import type { Todo, TodoList } from '../types/todo';

interface ListsOverviewViewProps {
  lists: TodoList[];
  todos: Todo[];
  onCreateList: () => void;
  onEditList: (list: TodoList) => void;
  onDeleteList: (list: TodoList) => void;
  onInspectInToday: (listId: string) => void;
  onInspectInStats: (listId: string) => void;
}

export function ListsOverviewView({
  lists,
  todos,
  onCreateList,
  onEditList,
  onDeleteList,
  onInspectInToday,
  onInspectInStats,
}: ListsOverviewViewProps) {
  const [todayStr] = useState(() => formatDateISO(new Date()));

  const summaries = useMemo(() => {
    return lists.map((list) => {
      const items = todos.filter((t) => t.list_id === list.id);
      const total = items.length;
      const done = items.filter((t) => t.completed || t.status === 'done').length;
      const inProgress = items.filter(
        (t) => !t.completed && t.status === 'in_progress'
      ).length;
      const todoCount = total - done - inProgress;
      const overdue = items.filter(
        (t) => !t.completed && t.due_date && t.due_date < todayStr
      ).length;
      const highPriorityPending = items.filter(
        (t) => !t.completed && t.priority === 'high'
      ).length;
      const completionRate = total === 0 ? 0 : Math.round((done / total) * 100);
      const avgProgress =
        total === 0
          ? 0
          : Math.round(items.reduce((sum, item) => sum + item.progress, 0) / total);

      return {
        list,
        total,
        done,
        inProgress,
        todoCount,
        overdue,
        highPriorityPending,
        completionRate,
        avgProgress,
      };
    });
  }, [lists, todos, todayStr]);

  const globalSummary = useMemo(() => {
    const totalTodos = todos.length;
    const totalDone = todos.filter((t) => t.completed || t.status === 'done').length;
    const overallRate = totalTodos === 0 ? 0 : Math.round((totalDone / totalTodos) * 100);
    return { totalTodos, totalDone, overallRate };
  }, [todos]);

  return (
    <div className="lists-overview-page">
      <header className="lists-overview-header">
        <div>
          <h1 className="view-title">我的清单</h1>
          <p className="view-subtitle">
            共 {lists.length} 个清单 · 总计 {globalSummary.totalTodos} 项任务 · 总体完成率{' '}
            {globalSummary.overallRate}%
          </p>
        </div>

        <button
          id="btn-new-list"
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onCreateList}
        >
          <Plus size={15} />
          <span>新建清单</span>
        </button>
      </header>

      {summaries.length === 0 ? (
        <div className="panel-card empty-state">
          <div className="empty-icon">
            <FolderKanban size={22} />
          </div>
          <h2 className="empty-title">还没有创建任何清单</h2>
          <p className="empty-desc">点击右上角「新建清单」，按工作、学习或生活主题分类管理任务。</p>
        </div>
      ) : (
        <div className="lists-card-grid">
          {summaries.map((item) => (
            <article key={item.list.id} className="panel-card list-overview-card">
              <div className="list-card-top">
                <div className="list-card-title-group">
                  <span className="list-card-icon" aria-hidden="true">
                    <FolderKanban size={16} />
                  </span>
                  <h2 className="list-card-title">{item.list.title}</h2>
                </div>

                <div className="list-card-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon-xs"
                    onClick={() => onEditList(item.list)}
                    aria-label={`编辑清单 ${item.list.title}`}
                    title="编辑清单名称与描述"
                  >
                    <Pencil size={14} />
                  </button>
                  {lists.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-icon-xs"
                      onClick={() => onDeleteList(item.list)}
                      aria-label={`删除清单 ${item.list.title}`}
                      title="删除清单"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              <p className={`list-card-desc ${!item.list.description ? 'is-placeholder' : ''}`}>
                {item.list.description || '暂无描述，点击右上角编辑按钮可添加目标说明'}
              </p>

              {/* Completion Rate + Progress Bar */}
              <div className="list-card-rate-block">
                <div className="list-card-rate-row">
                  <span className="list-card-rate-label">完成率</span>
                  <strong className="list-card-rate-num">{item.completionRate}%</strong>
                </div>
                <div
                  className="progress-track wide"
                  role="progressbar"
                  aria-valuenow={item.completionRate}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="progress-fill"
                    style={{ width: `${item.completionRate}%` }}
                  />
                </div>
                <div className="list-card-subrate">
                  <span>平均执行进度 {item.avgProgress}%</span>
                  <span>
                    已完成 {item.done} / {item.total}
                  </span>
                </div>
              </div>

              {/* Compact Stats Grid */}
              <div className="list-card-stats">
                <div className="list-stat-cell">
                  <span>待开始</span>
                  <strong>{item.todoCount}</strong>
                </div>
                <div className="list-stat-cell">
                  <span>进行中</span>
                  <strong>{item.inProgress}</strong>
                </div>
                <div className="list-stat-cell">
                  <span>已完成</span>
                  <strong className="is-accent">{item.done}</strong>
                </div>
                <div className="list-stat-cell">
                  <span>已逾期</span>
                  <strong className={item.overdue > 0 ? 'is-danger' : ''}>{item.overdue}</strong>
                </div>
              </div>

              {(item.overdue > 0 || item.highPriorityPending > 0) && (
                <div className="list-card-alerts">
                  {item.overdue > 0 && (
                    <span className="meta-tag due-overdue">
                      <AlertTriangle size={11} />
                      {item.overdue} 项已逾期
                    </span>
                  )}
                  {item.highPriorityPending > 0 && (
                    <span className="meta-tag priority-high">
                      {item.highPriorityPending} 项高优待处理
                    </span>
                  )}
                </div>
              )}

              {item.total > 0 && item.done === item.total && (
                <div className="list-card-alerts">
                  <span className="meta-tag list-tag">
                    <CheckCircle2 size={11} />
                    全部任务已完成
                  </span>
                </div>
              )}

              <footer className="list-card-footer">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onInspectInToday(item.list.id)}
                >
                  <Sunrise size={13} />
                  <span>筛选今日</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onInspectInStats(item.list.id)}
                >
                  <BarChart3 size={13} />
                  <span>查看统计</span>
                  <ArrowRight size={13} />
                </button>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
