import { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  FolderKanban,
  Search,
  X,
} from 'lucide-react';
import type {
  DailyLog,
  Todo,
  TodoComment,
  TodoList,
  TodoSubtask,
} from '../types/todo';

type SearchScope = 'all' | 'todos' | 'journals' | 'lists';

interface GlobalSearchModalProps {
  isOpen: boolean;
  todos: Todo[];
  lists: TodoList[];
  dailyLogs: DailyLog[];
  subtasksByTodo: Record<string, TodoSubtask[]>;
  commentsByTodo: Record<string, TodoComment[]>;
  onClose: () => void;
  onSelectTodo: (todo: Todo) => void;
  onSelectDailyLog: (dateStr: string) => void;
  onSelectList: (listId: string) => void;
}

function buildSnippet(text: string, query: string): string {
  const clean = text
    .replace(/^#+\s*/gm, '')
    .replace(/[-*]\s*\[[ xX]\]\s*/g, '')
    .replace(/[*_`>#|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return '';
  const idx = clean.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return clean.slice(0, 90);
  const start = Math.max(0, idx - 26);
  const end = Math.min(clean.length, idx + query.length + 58);
  return `${start > 0 ? '...' : ''}${clean.slice(start, end)}${end < clean.length ? '...' : ''}`;
}

export function GlobalSearchModal({
  isOpen,
  todos,
  lists,
  dailyLogs,
  subtasksByTodo,
  commentsByTodo,
  onClose,
  onSelectTodo,
  onSelectDailyLog,
  onSelectList,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');

  const listNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lists) map.set(l.id, l.title);
    return map;
  }, [lists]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matchedTodos = todos.filter((t) => {
      if (!q) return true;
      if (
        t.title.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q) ||
        (t.assignee_name ?? '').toLowerCase().includes(q)
      ) {
        return true;
      }
      const subs = subtasksByTodo[t.id] ?? [];
      if (
        subs.some(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            (s.notes ?? '').toLowerCase().includes(q) ||
            (s.assignee_name ?? '').toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      const comms = commentsByTodo[t.id] ?? [];
      if (comms.some((c) => c.content.toLowerCase().includes(q))) return true;
      const listName = t.list_id ? (listNameById.get(t.list_id) ?? '') : '';
      return listName.toLowerCase().includes(q);
    });

    const matchedJournals = dailyLogs.filter((log) => {
      if (!q) return true;
      return (
        log.log_date.includes(q) ||
        log.title.toLowerCase().includes(q) ||
        log.content.toLowerCase().includes(q)
      );
    });

    const matchedLists = lists.filter((list) => {
      if (!q) return true;
      return (
        list.title.toLowerCase().includes(q) ||
        list.description.toLowerCase().includes(q)
      );
    });

    return {
      todos: matchedTodos.slice(0, q ? 20 : 6),
      todosTotal: matchedTodos.length,
      journals: matchedJournals.slice(0, q ? 15 : 4),
      journalsTotal: matchedJournals.length,
      lists: matchedLists.slice(0, q ? 10 : 4),
      listsTotal: matchedLists.length,
    };
  }, [query, todos, dailyLogs, lists, subtasksByTodo, commentsByTodo, listNameById]);

  if (!isOpen) return null;

  const totalCount = results.todosTotal + results.journalsTotal + results.listsTotal;
  const showTodos = scope === 'all' || scope === 'todos';
  const showJournals = scope === 'all' || scope === 'journals';
  const showLists = scope === 'all' || scope === 'lists';

  const hasVisibleResults =
    (showTodos && results.todos.length > 0) ||
    (showJournals && results.journals.length > 0) ||
    (showLists && results.lists.length > 0);

  return (
    <div
      className="modal-backdrop search-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="全局关键词搜索"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="global-search-card">
        <div className="global-search-input-row">
          <Search size={18} className="global-search-icon" />
          <input
            id="global-search-input"
            type="text"
            className="global-search-input"
            placeholder="搜索待办标题、笔记、子任务、评论、每日进展或清单..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {query && (
            <button
              type="button"
              className="btn btn-ghost btn-icon-xs"
              onClick={() => setQuery('')}
              aria-label="清空搜索词"
            >
              <X size={14} />
            </button>
          )}
          <button
            id="btn-close-global-search"
            type="button"
            className="btn btn-ghost btn-icon-xs"
            onClick={onClose}
            aria-label="关闭搜索"
          >
            <X size={16} />
          </button>
        </div>

        <div className="global-search-tabs" role="tablist" aria-label="按类型筛选搜索结果">
          {(
            [
              { id: 'all', label: '全部', count: totalCount },
              { id: 'todos', label: '待办', count: results.todosTotal },
              { id: 'journals', label: '每日进展', count: results.journalsTotal },
              { id: 'lists', label: '清单', count: results.listsTotal },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              id={`search-scope-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={scope === tab.id}
              className={`search-scope-pill ${scope === tab.id ? 'is-active' : ''}`}
              onClick={() => setScope(tab.id)}
            >
              <span>{tab.label}</span>
              <span className="filter-count">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="global-search-body">
          {!hasVisibleResults ? (
            <div className="global-search-empty">
              <p>未找到与「{query.trim()}」匹配的内容</p>
              <span>可尝试更换关键词或切换上方分类范围</span>
            </div>
          ) : (
            <>
              {showTodos && results.todos.length > 0 && (
                <section className="search-group">
                  <div className="search-group-label">
                    待办事项（{results.todosTotal}）
                  </div>
                  <div className="search-group-items">
                    {results.todos.map((todo) => {
                      const listTitle = todo.list_id
                        ? (listNameById.get(todo.list_id) ?? '默认清单')
                        : '默认清单';
                      const snippet = query.trim()
                        ? buildSnippet(todo.notes, query.trim())
                        : todo.notes.slice(0, 70);

                      return (
                        <button
                          key={todo.id}
                          type="button"
                          className="search-result-row"
                          onClick={() => {
                            onSelectTodo(todo);
                            onClose();
                          }}
                        >
                          <span
                            className={`search-result-status ${
                              todo.completed ? 'is-done' : ''
                            }`}
                          >
                            {todo.completed ? (
                              <CheckCircle2 size={16} />
                            ) : (
                              <Circle size={16} />
                            )}
                          </span>
                          <div className="search-result-main">
                            <div className="search-result-title-row">
                              <strong className={todo.completed ? 'is-strike' : ''}>
                                {todo.title}
                              </strong>
                              <span className="meta-tag list-tag">{listTitle}</span>
                              {todo.due_date && (
                                <span className="search-result-date">
                                  <Calendar size={11} />
                                  {todo.due_date}
                                </span>
                              )}
                            </div>
                            {snippet && <p className="search-result-snippet">{snippet}</p>}
                          </div>
                          <span className="search-result-pct">{todo.progress}%</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {showJournals && results.journals.length > 0 && (
                <section className="search-group">
                  <div className="search-group-label">
                    每日进展（{results.journalsTotal}）
                  </div>
                  <div className="search-group-items">
                    {results.journals.map((log) => {
                      const dateStr = log.log_date.slice(0, 10);
                      const snippet = buildSnippet(log.content, query.trim());
                      return (
                        <button
                          key={log.id}
                          type="button"
                          className="search-result-row"
                          onClick={() => {
                            onSelectDailyLog(dateStr);
                            onClose();
                          }}
                        >
                          <span className="search-result-icon">
                            <BookOpen size={15} />
                          </span>
                          <div className="search-result-main">
                            <div className="search-result-title-row">
                              <strong>{log.title || `${dateStr} 每日进展`}</strong>
                              <span className="search-result-date">{dateStr}</span>
                            </div>
                            {snippet && <p className="search-result-snippet">{snippet}</p>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {showLists && results.lists.length > 0 && (
                <section className="search-group">
                  <div className="search-group-label">清单（{results.listsTotal}）</div>
                  <div className="search-group-items">
                    {results.lists.map((list) => {
                      const count = todos.filter((t) => t.list_id === list.id).length;
                      return (
                        <button
                          key={list.id}
                          type="button"
                          className="search-result-row"
                          onClick={() => {
                            onSelectList(list.id);
                            onClose();
                          }}
                        >
                          <span className="search-result-icon">
                            <FolderKanban size={15} />
                          </span>
                          <div className="search-result-main">
                            <div className="search-result-title-row">
                              <strong>{list.title}</strong>
                              <span className="search-result-date">{count} 项任务</span>
                            </div>
                            {list.description && (
                              <p className="search-result-snippet">{list.description}</p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        <footer className="global-search-footer">
          <span>快捷键：⌘K / Ctrl+K 或 / 随时呼出搜索</span>
          <span>Esc 关闭</span>
        </footer>
      </div>
    </div>
  );
}
