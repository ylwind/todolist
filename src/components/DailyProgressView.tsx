import { useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Bold,
  BookOpen,
  CheckSquare,
  Code,
  Columns2,
  Copy,
  Eye,
  Globe,
  Heading2,
  Italic,
  List,
  Lock,
  Minus,
  PenLine,
  Quote,
  Save,
  Search,
  Sparkles,
  Table,
  Trash2,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import type {
  DailyLog,
  DailyMood,
  ListVisibility,
  Todo,
  UpsertDailyLogInput,
} from '../types/todo';

interface DailyProgressViewProps {
  logs: DailyLog[];
  todos: Todo[];
  initialDate?: string | null;
  onSaveLog: (input: UpsertDailyLogInput) => Promise<void>;
  onDeleteLog: (logId: string) => Promise<void>;
  onNotify: (message: string) => void;
}

type EditorMode = 'write' | 'split' | 'preview';

const MOODS: { value: DailyMood; label: string; dotClass: string }[] = [
  { value: 'great', label: '状态极佳', dotClass: 'mood-great' },
  { value: 'focused', label: '专注高效', dotClass: 'mood-focused' },
  { value: 'normal', label: '平稳推进', dotClass: 'mood-normal' },
  { value: 'tired', label: '略感疲惫', dotClass: 'mood-tired' },
];

function formatDateHeading(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(dt);
    return `${dateStr} · ${weekday}`;
  } catch {
    return dateStr;
  }
}

function extractExcerpt(content: string): string {
  const cleaned = content
    .replace(/^#+\s*/gm, '')
    .replace(/[-*]\s*\[[ xX]\]\s*/g, '')
    .replace(/[*_`>#|]/g, '')
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean);
  return cleaned ? cleaned.slice(0, 56) : '空白日报';
}

function buildDraftFromTodos(dateStr: string, todos: Todo[]): string {
  const doneToday = todos.filter(
    (t) =>
      t.completed &&
      (t.completed_at?.slice(0, 10) === dateStr || t.due_date === dateStr)
  );
  const inProgress = todos.filter((t) => !t.completed && t.status === 'in_progress');
  const upcoming = todos
    .filter((t) => !t.completed && t.status === 'todo')
    .slice(0, 5);

  const lines: string[] = [];
  lines.push('## ✅ 今日已完成');
  if (doneToday.length > 0) {
    for (const item of doneToday) {
      lines.push(`- [x] ${item.title}${item.notes ? ` — ${item.notes}` : ''}`);
    }
  } else {
    lines.push('- [x] （补充今日完成的事项）');
  }

  lines.push('');
  lines.push('## 🔄 进行中与阶段进展');
  if (inProgress.length > 0) {
    for (const item of inProgress) {
      lines.push(
        `- [ ] **${item.title}**（当前进度 ${item.progress}%）${
          item.due_date ? ` · 截止 ${item.due_date}` : ''
        }`
      );
    }
  } else {
    lines.push('- [ ] （记录正在推进的工作与当前阻塞点）');
  }

  lines.push('');
  lines.push('## 📌 明日计划');
  if (upcoming.length > 0) {
    for (const item of upcoming) {
      lines.push(
        `- [ ] ${item.title}${item.due_date ? `（截止 ${item.due_date}）` : ''}`
      );
    }
  } else {
    lines.push('- [ ] 规划明日重点任务');
  }

  lines.push('');
  lines.push('## 💡 复盘与思考');
  lines.push('> 记录今天的收获、踩坑或改进点...');

  return lines.join('\n');
}

export function DailyProgressView({
  logs,
  todos,
  initialDate,
  onSaveLog,
  onDeleteLog,
  onNotify,
}: DailyProgressViewProps) {
  const [todayStr] = useState(() => formatDateISO(new Date()));
  const [selectedDate, setSelectedDate] = useState<string>(initialDate || todayStr);
  const [editorMode, setEditorMode] = useState<EditorMode>('split');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const logsByDate = useMemo(() => {
    const map = new Map<string, DailyLog>();
    for (const log of logs) {
      map.set(log.log_date.slice(0, 10), log);
    }
    return map;
  }, [logs]);

  const savedLog = logsByDate.get(selectedDate) ?? null;

  // Draft state tracks edits for the currently selected date
  const [draftDate, setDraftDate] = useState(selectedDate);
  const [title, setTitle] = useState(savedLog?.title ?? '');
  const [content, setContent] = useState(savedLog?.content ?? '');
  const [mood, setMood] = useState<DailyMood>(savedLog?.mood ?? 'focused');
  const [visibility, setVisibility] = useState<ListVisibility>(
    savedLog?.visibility ?? 'private'
  );

  // Sync local draft when switching to another date
  function selectDate(nextDate: string) {
    setSelectedDate(nextDate);
    setDraftDate(nextDate);
    const target = logsByDate.get(nextDate) ?? null;
    setTitle(target?.title ?? '');
    setContent(target?.content ?? '');
    setMood(target?.mood ?? 'focused');
    setVisibility(target?.visibility ?? 'private');
  }

  // If savedLog arrives asynchronously on initial mount for the same date when user hasn't typed yet
  const isDirty =
    draftDate === selectedDate &&
    (title !== (savedLog?.title ?? '') ||
      content !== (savedLog?.content ?? '') ||
      mood !== (savedLog?.mood ?? 'focused') ||
      visibility !== (savedLog?.visibility ?? 'private'));

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (item) =>
        item.log_date.includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q)
    );
  }, [logs, searchQuery]);

  async function handleSave() {
    if (saving) return;
    if (!title.trim() && !content.trim()) {
      onNotify('请先输入日报标题或 Markdown 正文后再保存');
      return;
    }

    setSaving(true);
    try {
      await onSaveLog({
        log_date: selectedDate,
        title: title.trim() || `${selectedDate} 每日进展`,
        content,
        mood,
        visibility,
      });
      onNotify(`已保存 ${selectedDate} 日报`);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!savedLog) return;
    if (!window.confirm(`确定删除 ${savedLog.log_date} 的日报记录吗？`)) return;
    await onDeleteLog(savedLog.id);
    setTitle('');
    setContent('');
    setMood('focused');
    setVisibility('private');
    onNotify(`已删除 ${savedLog.log_date} 日报`);
  }

  function handleGenerateDraft() {
    const generated = buildDraftFromTodos(selectedDate, todos);
    if (content.trim() && !window.confirm('当前编辑器已有内容，要将待办汇总追加到末尾吗？')) {
      return;
    }
    setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${generated}` : generated));
    if (!title.trim()) {
      setTitle(`${selectedDate} 工作进展与复盘`);
    }
    onNotify('已根据待办数据生成 Markdown 日报草稿');
  }

  function handleCopyMarkdown() {
    const output = title.trim() ? `# ${title.trim()}\n\n${content}` : content;
    if (!output.trim()) {
      onNotify('当前日报内容为空');
      return;
    }
    void navigator.clipboard?.writeText(output);
    onNotify('Markdown 日报已复制到剪贴板');
  }

  function insertSnippet(before: string, after = '', placeholder = '') {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => `${prev}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || placeholder;
    const next = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(next);

    window.requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      el.setSelectionRange(cursorStart, cursorStart + selected.length);
    });
  }

  const charCount = content.replace(/\s+/g, '').length;

  return (
    <div className="journal-layout">
      {/* Left History Rail */}
      <aside className="panel-card journal-rail" aria-label="历史日报列表">
        <div className="journal-rail-header">
          <div>
            <h2 className="card-title">每日进展</h2>
            <p className="card-desc">累计记录 {logs.length} 篇日报</p>
          </div>
          <button
            id="btn-journal-today"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => selectDate(todayStr)}
          >
            写今天
          </button>
        </div>

        <div className="journal-rail-controls">
          <label className="field">
            <span className="field-label">按日期跳转</span>
            <input
              id="journal-date-picker"
              type="date"
              className="input input-sm"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) selectDate(e.target.value);
              }}
            />
          </label>

          <div className="search-box journal-search">
            <Search size={14} />
            <input
              id="journal-search-input"
              type="text"
              className="search-input"
              placeholder="搜索历史日报..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="journal-history-list">
          {filteredLogs.length === 0 ? (
            <p className="comments-empty">暂无匹配的日报记录，点击右侧开始写下今天的第一篇吧。</p>
          ) : (
            filteredLogs.map((item) => {
              const isSelected = item.log_date.slice(0, 10) === selectedDate;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`journal-history-item ${isSelected ? 'is-active' : ''}`}
                  onClick={() => selectDate(item.log_date.slice(0, 10))}
                >
                  <div className="journal-history-top">
                    <span className="journal-history-date">
                      <span className={`mood-dot mood-${item.mood}`} aria-hidden="true" />
                      {item.log_date.slice(0, 10)}
                    </span>
                    <span className="journal-history-vis">
                      {item.visibility === 'public' ? <Globe size={12} /> : <Lock size={12} />}
                    </span>
                  </div>
                  <strong className="journal-history-title">
                    {item.title || `${item.log_date} 日报`}
                  </strong>
                  <span className="journal-history-excerpt">
                    {extractExcerpt(item.content)}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Markdown Editor + Live Preview Studio */}
      <section className="panel-card journal-studio" aria-label="Markdown 日报编辑器">
        <header className="journal-studio-header">
          <div className="journal-studio-date">
            <BookOpen size={17} />
            <div>
              <h1 className="journal-date-heading">{formatDateHeading(selectedDate)}</h1>
              <span className="journal-save-state">
                {savedLog
                  ? isDirty
                    ? '有未保存的修改（Ctrl/⌘ + S 保存）'
                    : `已同步 · ${charCount} 字`
                  : '新日报草稿 · 尚未保存'}
              </span>
            </div>
          </div>

          <div className="journal-studio-actions">
            <div className="mode-switch" role="tablist" aria-label="编辑器视图模式">
              <button
                id="btn-md-mode-write"
                type="button"
                role="tab"
                aria-selected={editorMode === 'write'}
                className={`mode-switch-btn ${editorMode === 'write' ? 'is-active' : ''}`}
                onClick={() => setEditorMode('write')}
              >
                <PenLine size={13} />
                <span>编辑</span>
              </button>
              <button
                id="btn-md-mode-split"
                type="button"
                role="tab"
                aria-selected={editorMode === 'split'}
                className={`mode-switch-btn ${editorMode === 'split' ? 'is-active' : ''}`}
                onClick={() => setEditorMode('split')}
              >
                <Columns2 size={13} />
                <span>分屏</span>
              </button>
              <button
                id="btn-md-mode-preview"
                type="button"
                role="tab"
                aria-selected={editorMode === 'preview'}
                className={`mode-switch-btn ${editorMode === 'preview' ? 'is-active' : ''}`}
                onClick={() => setEditorMode('preview')}
              >
                <Eye size={13} />
                <span>预览</span>
              </button>
            </div>

            <button
              id="btn-generate-daily-draft"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleGenerateDraft}
              title="根据待办状态自动汇总今日已完成、进行中与明日计划"
            >
              <Sparkles size={14} />
              <span>从待办生成</span>
            </button>

            <button
              id="btn-copy-daily-md"
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={handleCopyMarkdown}
              title="复制 Markdown 原文"
              aria-label="复制 Markdown 原文"
            >
              <Copy size={15} />
            </button>

            {savedLog && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-icon"
                onClick={() => void handleDelete()}
                title="删除当日日报"
                aria-label="删除当日日报"
              >
                <Trash2 size={15} />
              </button>
            )}

            <button
              id="btn-save-daily-log"
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleSave()}
              disabled={saving}
            >
              <Save size={14} />
              <span>{saving ? '保存中...' : '保存日报'}</span>
            </button>
          </div>
        </header>

        {/* Title, Mood & Visibility Bar */}
        <div className="journal-meta-bar">
          <input
            id="journal-title-input"
            type="text"
            className="journal-title-input"
            placeholder="输入今日主题或一句话总结（可选）..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
          />

          <div className="journal-meta-controls">
            <div className="mood-group" role="group" aria-label="今日状态">
              {MOODS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  className={`mood-btn ${mood === m.value ? 'is-active' : ''}`}
                  onClick={() => setMood(m.value)}
                >
                  <span className={`mood-dot ${m.dotClass}`} aria-hidden="true" />
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`visibility-badge ${
                visibility === 'public' ? 'is-public' : 'is-private'
              }`}
              onClick={() =>
                setVisibility((prev) => (prev === 'public' ? 'private' : 'public'))
              }
              title="点击切换日报可见性"
            >
              {visibility === 'public' ? (
                <>
                  <Globe size={12} /> 公开日报
                </>
              ) : (
                <>
                  <Lock size={12} /> 私有日报
                </>
              )}
            </button>
          </div>
        </div>

        {/* Markdown Formatting Toolbar */}
        {editorMode !== 'preview' && (
          <div className="md-toolbar" role="toolbar" aria-label="Markdown 格式工具栏">
            <button
              type="button"
              className="md-tool-btn"
              title="二级标题"
              onClick={() => insertSnippet('\n## ', '', '小节标题')}
            >
              <Heading2 size={14} />
            </button>
            <button
              type="button"
              className="md-tool-btn"
              title="加粗"
              onClick={() => insertSnippet('**', '**', '重点内容')}
            >
              <Bold size={14} />
            </button>
            <button
              type="button"
              className="md-tool-btn"
              title="斜体"
              onClick={() => insertSnippet('*', '*', '补充说明')}
            >
              <Italic size={14} />
            </button>
            <span className="md-tool-sep" />
            <button
              type="button"
              className="md-tool-btn"
              title="无序列表"
              onClick={() => insertSnippet('\n- ', '', '列表项')}
            >
              <List size={14} />
            </button>
            <button
              type="button"
              className="md-tool-btn"
              title="任务复选框"
              onClick={() => insertSnippet('\n- [ ] ', '', '待办事项')}
            >
              <CheckSquare size={14} />
            </button>
            <button
              type="button"
              className="md-tool-btn"
              title="引用块"
              onClick={() => insertSnippet('\n> ', '', '今日复盘或心得')}
            >
              <Quote size={14} />
            </button>
            <span className="md-tool-sep" />
            <button
              type="button"
              className="md-tool-btn"
              title="代码块"
              onClick={() => insertSnippet('\n```ts\n', '\n```\n', '// 代码或命令片段')}
            >
              <Code size={14} />
            </button>
            <button
              type="button"
              className="md-tool-btn"
              title="Markdown 表格"
              onClick={() =>
                insertSnippet(
                  '\n| 事项 | 状态 | 备注 |\n| --- | --- | --- |\n| ',
                  ' | 进行中 | - |\n',
                  '核心任务'
                )
              }
            >
              <Table size={14} />
            </button>
            <button
              type="button"
              className="md-tool-btn"
              title="分割线"
              onClick={() => insertSnippet('\n---\n')}
            >
              <Minus size={14} />
            </button>
            <span className="md-tool-hint">支持 GFM Markdown（表格 / 任务列表 / 代码块）</span>
          </div>
        )}

        {/* Editor & Live Preview Split Body */}
        <div className={`journal-editor-grid mode-${editorMode}`}>
          {editorMode !== 'preview' && (
            <div className="journal-pane journal-write-pane">
              <textarea
                id="journal-markdown-textarea"
                ref={textareaRef}
                className="journal-textarea"
                placeholder={[
                  '使用 Markdown 记录今日进展...',
                  '',
                  '## ✅ 今日已完成',
                  '- [x] 完成核心功能开发',
                  '',
                  '## 🔄 遇到的问题与思考',
                  '> 支持 **加粗**、`代码`、表格与任务复选框，或点击上方「从待办生成」一键导入。',
                ].join('\n')}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault();
                    void handleSave();
                  }
                }}
              />
            </div>
          )}

          {editorMode !== 'write' && (
            <div className="journal-pane journal-preview-pane" aria-label="Markdown 实时预览">
              {title.trim() && <h1 className="md-doc-title">{title.trim()}</h1>}
              {content.trim() ? (
                <div className="md-prose">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: ({ ...props }) => (
                        <a {...props} target="_blank" rel="noopener noreferrer" />
                      ),
                    }}
                  >
                    {content}
                  </ReactMarkdown>
                </div>
              ) : (
                <p className="md-empty-preview">
                  右侧实时渲染 Markdown 预览。开始输入或点击上方「从待办生成」快速起草日报。
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
