import { useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Archive,
  Bold,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Code,
  Columns2,
  Copy,
  Eye,
  Heading2,
  Italic,
  List,
  Minus,
  PenLine,
  Quote,
  Save,
  Search,
  Sparkles,
  Table,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import type {
  DailyLog,
  DailyMood,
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
    return `${y} 年 ${m} 月 ${d} 日 · ${weekday}`;
  } catch {
    return dateStr;
  }
}

function shiftDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateISO(dt);
}

function extractExcerpt(content: string): string {
  const cleaned = content
    .replace(/^#+\s*/gm, '')
    .replace(/[-*]\s*\[[ xX]\]\s*/g, '')
    .replace(/[*_`>#|]/g, '')
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean);
  return cleaned ? cleaned.slice(0, 72) : '空白日报';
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
  const [archiveOpen, setArchiveOpen] = useState(false);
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

  const [editorMode, setEditorMode] = useState<EditorMode>(() =>
    logs.some((l) => l.log_date.slice(0, 10) === (initialDate || todayStr)) ? 'preview' : 'split'
  );
  const [draftDate, setDraftDate] = useState(selectedDate);
  const [title, setTitle] = useState(savedLog?.title ?? '');
  const [content, setContent] = useState(savedLog?.content ?? '');
  const [mood, setMood] = useState<DailyMood>(savedLog?.mood ?? 'focused');

  function selectDate(nextDate: string) {
    setSelectedDate(nextDate);
    setDraftDate(nextDate);
    const target = logsByDate.get(nextDate) ?? null;
    setTitle(target?.title ?? '');
    setContent(target?.content ?? '');
    setMood(target?.mood ?? 'focused');
    setEditorMode(target ? 'preview' : 'split');
  }

  const isDirty =
    draftDate === selectedDate &&
    (title !== (savedLog?.title ?? '') ||
      content !== (savedLog?.content ?? '') ||
      mood !== (savedLog?.mood ?? 'focused'));

  // Recent date strip on top: today + recent saved dates (up to 7 pills, newest first)
  const topDatePills = useMemo(() => {
    const dateSet = new Set<string>([todayStr, selectedDate]);
    for (const item of logs.slice(0, 7)) {
      dateSet.add(item.log_date.slice(0, 10));
    }
    return Array.from(dateSet)
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 7);
  }, [logs, todayStr, selectedDate]);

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
        visibility: 'private',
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
    <div className="journal-page">
      {/* Top Horizontal Date Navigation Bar */}
      <section className="journal-top-bar" aria-label="日报日期选择">
        <div className="journal-date-nav">
          <button
            id="btn-journal-prev-day"
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={() => selectDate(shiftDateString(selectedDate, -1))}
            aria-label="前一天"
            title="前一天"
          >
            <ChevronLeft size={16} />
          </button>

          <label className="journal-date-input-pill" aria-label="选择日报日期">
            <Calendar size={14} />
            <input
              id="journal-date-picker"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) selectDate(e.target.value);
              }}
            />
          </label>

          <button
            id="btn-journal-next-day"
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={() => selectDate(shiftDateString(selectedDate, 1))}
            aria-label="后一天"
            title="后一天"
          >
            <ChevronRight size={16} />
          </button>

          {selectedDate !== todayStr && (
            <button
              id="btn-journal-today"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => selectDate(todayStr)}
            >
              回到今天
            </button>
          )}
        </div>

        {/* Horizontal Recent Saved Date Pills */}
        <div className="journal-date-pills" role="tablist" aria-label="最近日期">
          {topDatePills.map((dStr) => {
            const log = logsByDate.get(dStr);
            const active = dStr === selectedDate;
            const label = dStr === todayStr ? `今天 ${dStr.slice(5)}` : dStr.slice(5);
            return (
              <button
                key={dStr}
                type="button"
                role="tab"
                aria-selected={active}
                className={`journal-date-pill ${active ? 'is-active' : ''}`}
                onClick={() => selectDate(dStr)}
              >
                {log && <span className={`mood-dot mood-${log.mood}`} aria-hidden="true" />}
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <button
          id="btn-open-journal-archive"
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setArchiveOpen(true)}
        >
          <Archive size={14} />
          <span>全部归档 ({logs.length})</span>
        </button>
      </section>

      {/* Full-Width Clean Editorial Markdown Studio */}
      <section className="panel-card journal-studio" aria-label="Markdown 日报编辑器">
        <header className="journal-studio-header">
          <div className="journal-studio-heading">
            <h1 className="journal-date-heading">{formatDateHeading(selectedDate)}</h1>
            <span className="journal-save-state">
              {savedLog
                ? isDirty
                  ? '有未保存修改 · Ctrl/⌘ + S 保存'
                  : `已保存 · ${charCount} 字`
                : '空白草稿 · 尚未保存'}
            </span>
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

        {/* Clean Title + Mood Inline Strip */}
        <div className="journal-meta-bar inline">
          <input
            id="journal-title-input"
            type="text"
            className="journal-title-input"
            placeholder="输入今日主题或一句话总结（可选）..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
          />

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
            <span className="md-tool-hint">Markdown · 支持表格 / 任务框 / 代码块</span>
          </div>
        )}

        {/* Wide Split Editor & Live Preview */}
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
                  '## 💡 复盘与思考',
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
                  这里将实时渲染 Markdown 预览。切换到编辑或分屏模式开始记录，或点击上方「从待办生成」。
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Stats-Style Mini-Calendar Archive Modal (No Heatmap) */}
      {archiveOpen && (
        <JournalArchiveModal
          logs={logs}
          logsByDate={logsByDate}
          todayStr={todayStr}
          initialDate={selectedDate}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onClose={() => setArchiveOpen(false)}
          onEditDate={(dateStr) => {
            selectDate(dateStr);
            setArchiveOpen(false);
          }}
        />
      )}
    </div>
  );
}

const ARCHIVE_WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

function buildArchiveMonthCells(year: number, month: number, todayStr: string) {
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const startDate = new Date(year, month, 1 - startOffset);

  const cells: {
    dateStr: string;
    dayNumber: number;
    inCurrentMonth: boolean;
    isToday: boolean;
  }[] = [];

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

interface JournalArchiveModalProps {
  logs: DailyLog[];
  logsByDate: Map<string, DailyLog>;
  todayStr: string;
  initialDate: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onClose: () => void;
  onEditDate: (dateStr: string) => void;
}

function JournalArchiveModal({
  logs,
  logsByDate,
  todayStr,
  initialDate,
  searchQuery,
  onSearchChange,
  onClose,
  onEditDate,
}: JournalArchiveModalProps) {
  const [initY, initM] = initialDate.split('-').map(Number);
  const [viewYear, setViewYear] = useState(() => initY || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => (initM || new Date().getMonth() + 1) - 1);
  const [pickedDate, setPickedDate] = useState(initialDate);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const cells = useMemo(
    () => buildArchiveMonthCells(viewYear, viewMonth, todayStr),
    [viewYear, viewMonth, todayStr]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return logs.filter(
      (item) =>
        item.log_date.includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q)
    );
  }, [logs, searchQuery]);

  const pickedLog = logsByDate.get(pickedDate) ?? null;
  const pickedMood = MOODS.find((m) => m.value === pickedLog?.mood);

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  function jumpDate(dateStr: string) {
    setPickedDate(dateStr);
    const [y, m] = dateStr.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
    setCalendarOpen(false);
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (calendarOpen) setCalendarOpen(false);
          else onClose();
        }
      }}
    >
      <div className="modal-card modal-wide archive-modal-shell">
        <div className="modal-header archive-modal-header">
          <div>
            <h2 id="archive-modal-title" className="modal-title">
              每日进展归档
            </h2>
            <p className="modal-desc">累计记录 {logs.length} 篇日报 · 点击右上角日历切换日期</p>
          </div>

          <div className="archive-header-actions">
            {/* Top-Right Expandable Calendar Trigger + Popover */}
            <div className="archive-cal-anchor">
              <button
                id="btn-toggle-archive-calendar"
                type="button"
                className={`btn btn-secondary btn-sm archive-cal-trigger ${
                  calendarOpen ? 'is-open' : ''
                }`}
                aria-expanded={calendarOpen}
                onClick={() => setCalendarOpen((prev) => !prev)}
              >
                <Calendar size={14} />
                <span>{pickedDate}</span>
              </button>

              {calendarOpen && (
                <div
                  id="archive-calendar-popover"
                  className="archive-cal-popover"
                  role="dialog"
                  aria-label="选择归档日期"
                >
                  <div className="mini-cal-header">
                    <h3 className="mini-cal-title">
                      {viewYear} 年 {viewMonth + 1} 月
                    </h3>
                    <div className="calendar-nav-btns">
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon-xs"
                        onClick={() => shiftMonth(-1)}
                        aria-label="上个月"
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => jumpDate(todayStr)}
                      >
                        今天
                      </button>
                      <button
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
                    {ARCHIVE_WEEKDAYS.map((day) => (
                      <span key={day}>{day}</span>
                    ))}
                  </div>

                  <div className="mini-cal-grid" role="grid">
                    {cells.map((cell) => {
                      const log = logsByDate.get(cell.dateStr);
                      const charLen = log ? log.content.replace(/\s+/g, '').length : 0;
                      const level =
                        !log ? 0 : charLen > 240 ? 4 : charLen > 120 ? 3 : charLen > 40 ? 2 : 1;
                      const isSelected = cell.dateStr === pickedDate;

                      return (
                        <button
                          key={cell.dateStr}
                          type="button"
                          className={[
                            'mini-cal-cell',
                            `load-${level}`,
                            !cell.inCurrentMonth ? 'is-outside' : '',
                            cell.isToday ? 'is-today' : '',
                            isSelected ? 'is-selected' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          title={log ? `${cell.dateStr} · ${log.title || '每日进展'}` : cell.dateStr}
                          onClick={() => jumpDate(cell.dateStr)}
                        >
                          <span className="mini-cal-num">{cell.dayNumber}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mini-cal-footer">
                    <span className="mini-cal-hint">颜色深浅代表当日日报篇幅</span>
                  </div>
                </div>
              )}
            </div>

            <button
              id="btn-close-archive-modal"
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onClose}
              aria-label="关闭归档弹层"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Full-Width Archive Search + Reading Body */}
        <div className="archive-full-body">
          <div className="search-box archive-search">
            <Search size={14} />
            <input
              id="journal-search-input"
              type="text"
              className="search-input"
              placeholder="搜索历史日报日期、标题或正文关键词..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>

          {searchQuery.trim() ? (
            <div className="archive-preview-card full">
              <div className="archive-preview-header">
                <strong className="archive-preview-title">
                  搜索结果（{filteredLogs.length} 篇）
                </strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onSearchChange('')}
                >
                  清空搜索
                </button>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="archive-empty-day">
                  <span>没有找到包含「{searchQuery}」的日报</span>
                </div>
              ) : (
                <div className="archive-list">
                  {filteredLogs.map((item) => {
                    const dKey = item.log_date.slice(0, 10);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`journal-history-item ${
                          dKey === pickedDate ? 'is-active' : ''
                        }`}
                        onClick={() => {
                          jumpDate(dKey);
                          onSearchChange('');
                        }}
                      >
                        <div className="journal-history-top">
                          <span className="journal-history-date">
                            <span className={`mood-dot mood-${item.mood}`} />
                            {dKey}
                          </span>
                        </div>
                        <strong className="journal-history-title">
                          {item.title || `${dKey} 日报`}
                        </strong>
                        <span className="journal-history-excerpt">
                          {extractExcerpt(item.content)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="archive-preview-card full">
              <div className="archive-preview-header">
                <div>
                  <div className="archive-preview-meta">
                    <span>{formatDateHeading(pickedDate)}</span>
                    {pickedMood && (
                      <>
                        <span>·</span>
                        <span className={`mood-dot ${pickedMood.dotClass}`} />
                        <span>{pickedMood.label}</span>
                      </>
                    )}
                  </div>
                  <h3 className="archive-preview-title">
                    {pickedLog ? pickedLog.title || `${pickedDate} 每日进展` : '当日未记录日报'}
                  </h3>
                </div>

                <button
                  id="btn-archive-edit-selected"
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onEditDate(pickedDate)}
                >
                  <PenLine size={13} />
                  <span>{pickedLog ? '编辑此日报' : '去写这一天'}</span>
                </button>
              </div>

              {pickedLog ? (
                <div className="md-prose">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: ({ ...props }) => (
                        <a {...props} target="_blank" rel="noopener noreferrer" />
                      ),
                    }}
                  >
                    {pickedLog.content}
                  </ReactMarkdown>
                </div>
              ) : (
                <div className="archive-empty-day">
                  <span>{pickedDate} 还没有写日报。点击右上角按钮即可开始补记。</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

