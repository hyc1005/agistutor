import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import './styles/programming-notebook.css';
import {
  PreviewTimeout,
  PythonKernel,
  type KernelStatus,
  type LineEvent,
  type PreviewLine,
  type PreviewResult,
  type RunResult,
  type VarInfo,
} from './python-kernel';
import { GUIDE_STEPS, STATIONS_SETUP, evaluateStaticChecks, type CheckOutcome } from './programming-notebook-steps';

type CellOutput = {
  count: number | null;
  stdout: string;
  stderr: string;
  result: string | null;
  error: string | null;
};

type Cell = { id: string; source: string; output: CellOutput | null; running: boolean };

type Mode = 'guide' | 'free';

type Feedback = { stepId: string; passed: boolean; outcomes: CheckOutcome[]; error: string | null };

type LiveStatus = 'idle' | 'pending' | 'ok' | 'incomplete' | 'syntax' | 'error' | 'loop' | 'timeout' | 'unavailable';

type LiveState = {
  status: LiveStatus;
  vars: VarInfo[];
  /** 当前显示的逐行结果（代码没写完或写法有错时，保留上一次能读懂的结果） */
  lines: PreviewLine[];
  message: string | null;
  stop: PreviewResult['stop'];
  /** 出错位置所在单元的 id */
  stopCellId: string | null;
  hasStations: boolean;
  blockPending: boolean;
  /** 当前步骤各条 expr 检查的结果 */
  checks: boolean[];
  /** 当前步骤单元产生的输出 */
  stepStdout: string;
  /** 本次结果对应的预览输入签名 */
  sig: string;
  seq: number;
};

const EMPTY_LIVE: LiveState = { status: 'idle', vars: [], lines: [], message: null, stop: null, stopCellId: null, hasStations: false, blockPending: false, checks: [], stepStdout: '', sig: '', seq: 0 };

type LineNote = { text: string; kind: 'error' | 'hint' };

let uid = 0;
const newId = () => 'c' + (++uid) + '-' + Math.random().toString(36).slice(2, 7);

const FREE_KEY = 'agistutor-prog-notebook-free-v1';
const GUIDE_KEY = 'agistutor-prog-notebook-guide-v1';

function readStore<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStore(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 隐私模式等情况下忽略 */
  }
}

function makeGuideCells(saved: Record<string, string[]> | null): Cell[][] {
  return GUIDE_STEPS.map(step => {
    const sources = saved?.[step.id];
    const list = sources && sources.length ? sources : [step.starter];
    return list.map(source => ({ id: newId(), source, output: null, running: false }));
  });
}

function makeFreeCells(): Cell[] {
  const saved = readStore<string[]>(FREE_KEY);
  const list = saved && saved.length ? saved : ['# 自由练习：写下 Python，右边同一行会实时显示这一行的结果\nstation_name = "南湖桥涵洞"\nwater_cm = 68\n'];
  return list.map(source => ({ id: newId(), source, output: null, running: false }));
}

function useKernelStatus(kernel: PythonKernel) {
  const [, force] = useState(0);
  useEffect(() => kernel.subscribe(() => force(n => n + 1)), [kernel]);
  return { status: kernel.status, source: kernel.source };
}

function CodeEditor({
  value,
  onChange,
  onRun,
  label,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  onRun: () => void;
  label: string;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const lines = Math.max(2, value.split('\n').length);
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      onRun();
      return;
    }
    const el = e.currentTarget;
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const { selectionStart: s, selectionEnd: t } = el;
      const next = value.slice(0, s) + '    ' + value.slice(t);
      onChange(next);
      requestAnimationFrame(() => el.setSelectionRange(s + 4, s + 4));
      return;
    }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const { selectionStart: s, selectionEnd: t } = el;
      const lineStart = value.lastIndexOf('\n', s - 1) + 1;
      const line = value.slice(lineStart, s);
      const indent = (line.match(/^\s*/) ?? [''])[0] + (line.trimEnd().endsWith(':') ? '    ' : '');
      if (!indent) return;
      e.preventDefault();
      const next = value.slice(0, s) + '\n' + indent + value.slice(t);
      onChange(next);
      const pos = s + 1 + indent.length;
      requestAnimationFrame(() => el.setSelectionRange(pos, pos));
    }
  };
  return (
    <div className="nb-editor">
      <pre className="nb-gutter" aria-hidden="true">{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre>
      <textarea
        ref={ref}
        className="nb-code"
        aria-label={label}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        rows={lines}
        value={value}
        disabled={disabled}
        onChange={e => onChange(e.target.value)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}

function OutputView({ output, running }: { output: CellOutput | null; running: boolean }) {
  if (running) return <div className="nb-output is-running" aria-live="polite">运行中…</div>;
  if (!output) return null;
  const empty = !output.stdout && !output.stderr && !output.result && !output.error;
  if (empty) return null;
  return (
    <div className={'nb-output' + (output.error ? ' has-error' : '')} aria-live="polite">
      {output.stdout && <pre className="nb-stdout">{output.stdout.replace(/\n$/, '')}</pre>}
      {output.stderr && <pre className="nb-stderr">{output.stderr.replace(/\n$/, '')}</pre>}
      {output.result && (
        <div className="nb-result">
          <span className="nb-out-label">Out[{output.count ?? ' '}]</span>
          <pre>{output.result}</pre>
        </div>
      )}
      {output.error && <pre className="nb-error">{output.error}</pre>}
    </div>
  );
}

const ERROR_ZH: Record<string, string> = {
  NameError: '用到了一个还不存在的名字，检查是否拼写不同，或者前面没有先给它赋值',
  TypeError: '数据类型对不上，例如把文字和数字直接相加',
  ZeroDivisionError: '除数是 0，不能除以 0',
  IndexError: '位置编号超出了范围',
  KeyError: '字典里没有这个键',
  ValueError: '值的内容不符合要求',
  AttributeError: '这个对象没有这样的属性或方法',
  IndentationError: '缩进不对',
  SyntaxError: '写法有问题',
  ModuleNotFoundError: '找不到这个模块',
  ImportError: '导入失败',
  RecursionError: '函数反复调用自己，停不下来',
};

function friendlyError(stop: PreviewResult['stop'], message: string | null): string {
  const type = stop?.type ?? (message ?? '').split(':')[0];
  if (type === 'RuntimeError' && (stop?.detail ?? '').includes('循环次数太多')) return '循环次数太多，可能停不下来，实时结果先停在这里。';
  const zh = ERROR_ZH[type];
  const detail = stop?.detail ? '（' + type + ': ' + stop.detail + '）' : message ? '（' + message + '）' : '';
  return '✗ 这里出错了：' + (zh ?? 'Python 无法执行这一行') + detail;
}

function liveNote(live: LiveState): string | null {
  switch (live.status) {
    case 'pending':
      return '正在检测…';
    case 'incomplete':
      return '代码还没写完，右边先保留上一次的结果。';
    case 'syntax':
      return '有一处写法 Python 暂时看不懂' + (live.stop?.line ? '（第 ' + live.stop.line + ' 行附近）' : '') + '，右边先保留上一次的结果。常见原因：中文标点、括号不配对。';
    case 'error':
      return '执行到' + (live.stop?.line ? '第 ' + live.stop.line + ' 行' : '某处') + '时出错停下，这一行右侧有说明；后面的行没有执行。';
    case 'loop':
      return '循环次数太多，可能是停不下来的循环，实时结果只显示到停下的地方。页面不会卡住。';
    case 'timeout':
      return '这段代码运行时间较长（可能有停不下来的循环），实时结果先暂停更新，保留上一次的结果。页面不会卡住。';
    case 'unavailable':
      return 'Python 还没准备好，暂时无法实时显示每一行的结果。';
    default:
      return null;
  }
}

type Piece = { text: string; cls: string };

function eventPiece(e: LineEvent): Piece {
  switch (e.kind) {
    case 'cond':
    case 'while':
      return { text: e.text, cls: e.value ? 'is-true' : 'is-false' };
    case 'skip':
      return { text: e.text, cls: 'is-skip' };
    case 'assign':
      return { text: e.text, cls: 'is-assign' };
    case 'print':
      return { text: e.text, cls: 'is-print' };
    case 'error':
      return { text: e.text, cls: 'is-error' };
    default:
      return { text: e.text, cls: 'is-other' };
  }
}

/** 把一行的多次执行（循环）压缩成一行文字 */
function describeLine(events: LineEvent[]): { pieces: Piece[]; title: string; skippedAll: boolean } {
  const errs = events.filter(e => e.kind !== 'error');
  if (errs.length === 0) return { pieces: [], title: '', skippedAll: false };
  const inLoop = errs.some(e => e.loop);
  const more = events.some(e => (e as LineEvent & { more?: boolean }).more);
  if (!inLoop || errs.length === 1) {
    const pieces = errs.map(eventPiece);
    return { pieces, title: pieces.map(p => p.text).join('；'), skippedAll: errs.every(e => e.skipped) };
  }
  const title = errs.map((e, i) => '第' + (e.iter ?? i + 1) + '次 ' + e.text).join('；');
  const executed = errs.filter(e => !e.skipped);
  if (executed.length === 0) {
    return { pieces: [{ text: '未执行（共判断 ' + errs.length + ' 次）', cls: 'is-skip' }], title, skippedAll: true };
  }
  const kinds = new Set(executed.map(e => e.kind));
  // 条件：列出每次的 True / False
  if ((kinds.size === 1 && (kinds.has('cond') || kinds.has('while'))) || errs.every(e => e.kind === 'while' || e.kind === 'cond')) {
    const vals = errs.filter(e => !e.skipped);
    const shown = vals.slice(0, 6);
    const pieces: Piece[] = [];
    shown.forEach((e, i) => {
      if (i) pieces.push({ text: ' · ', cls: 'is-sep' });
      pieces.push({ text: e.text, cls: e.value ? 'is-true' : 'is-false' });
    });
    if (vals.length > shown.length || more) pieces.push({ text: more ? ' … 很多次' : ' … 共 ' + vals.length + ' 次', cls: 'is-sep' });
    else pieces.push({ text: '（' + vals.length + ' 次）', cls: 'is-sep' });
    return { pieces, title, skippedAll: false };
  }
  // for 行：循环变量依次取到的值
  if (kinds.size === 1 && kinds.has('for')) {
    const vals = executed.map(e => e.text.replace(/^([A-Za-z_]\w*) = /, ''));
    const target = executed[0].text.match(/^([A-Za-z_]\w*) = /)?.[1];
    const shown = vals.slice(0, 6);
    let text = (target ? target + ' 依次为 ' : '依次为 ') + shown.join(' → ');
    if (vals.length > shown.length || more) text += ' → …';
    text += more ? '（很多次）' : '（共 ' + vals.length + ' 次）';
    return { pieces: [{ text, cls: 'is-loop' }], title, skippedAll: false };
  }
  // 其他：逐次列出
  const pieces: Piece[] = [];
  const shown = errs.slice(0, 4);
  shown.forEach((e, i) => {
    if (i) pieces.push({ text: ' · ', cls: 'is-sep' });
    pieces.push({ text: '第' + (i + 1) + '次 ', cls: 'is-sep' });
    pieces.push(eventPiece(e));
  });
  if (errs.length > shown.length || more) pieces.push({ text: more ? ' … 很多次' : ' … 共 ' + errs.length + ' 次', cls: 'is-sep' });
  return { pieces, title, skippedAll: false };
}

function LineResults({
  cellId,
  source,
  live,
  index,
}: {
  cellId: string;
  source: string;
  live: LiveState;
  index: number;
}) {
  const count = Math.max(2, source.split('\n').length);
  const byLine = new Map<number, LineEvent[]>();
  for (const rec of live.lines) if (rec.cellId === cellId) byLine.set(rec.line, rec.events);
  const note: LineNote | null = live.stopCellId === cellId && live.stop?.line
    ? live.status === 'error' || live.status === 'loop'
      ? { text: friendlyError(live.stop, live.message), kind: 'error' }
      : live.status === 'syntax'
        ? { text: '✗ 这一行附近的写法 Python 看不懂，检查中文标点、括号或冒号', kind: 'error' }
        : null
    : null;
  const rows = [];
  for (let i = 0; i < count; i++) {
    const ln = i + 1;
    const events = byLine.get(ln) ?? [];
    const desc = describeLine(events);
    const showNote = note && live.stop?.line === ln;
    rows.push(
      <div
        key={ln}
        className={'nb-lr-row' + (desc.skippedAll ? ' is-skipped' : '') + (showNote ? ' is-' + note!.kind : '')}
        data-line={ln}
        title={showNote ? note!.text : desc.title || undefined}
      >
        <span className="nb-lr-no" aria-hidden="true">{ln}</span>
        {showNote && <span className={'nb-lr-piece is-' + note!.kind}>{note!.text}</span>}
        {!showNote && desc.pieces.map((p, k) => <span key={k} className={'nb-lr-piece ' + p.cls}>{p.text}</span>)}
      </div>,
    );
  }
  return (
    <div className="nb-lr" aria-label={'第 ' + (index + 1) + ' 个单元每一行的实时结果'} data-testid="nb-line-results" data-cell={cellId}>
      <div className="nb-lr-head" aria-hidden="true">这一行的结果</div>
      <div className="nb-lr-rows">{rows}</div>
    </div>
  );
}

function LiveSummary({ live, ready }: { live: LiveState; ready: boolean }) {
  const note = liveNote(live);
  const showNote = note && live.status !== 'pending';
  return (
    <div className="nb-live is-compact" aria-label="实时状态与变量" data-testid="nb-live" data-status={live.status}>
      {showNote && <p className={'nb-live-note is-' + live.status} aria-live="polite">{note}</p>}
      {!ready && live.status !== 'unavailable' && <p className="nb-live-note">正在加载 Python…</p>}
      {live.vars.length > 0 && (
        <div className="nb-live-vars" data-testid="nb-live-vars">
          <span className="nb-live-vars-label">变量：</span>
          {live.vars.map(v => (
            <span key={v.name} className="nb-live-chip"><code>{v.name}</code> = <code>{v.value}</code><em>{v.type}</em></span>
          ))}
        </div>
      )}
    </div>
  );
}

function StepLesson({ stepIndex }: { stepIndex: number }) {
  const step = GUIDE_STEPS[stepIndex];
  return (
    <div className="nb-lesson">
      <p className="nb-scene">{step.scene}</p>
      {step.explain.map(p => <p key={p} className="nb-explain">{p}</p>)}

      <details className="nb-lesson-block" open>
        <summary>认识这些符号</summary>
        <dl className="nb-symbols">
          {step.symbols.map(s => (
            <div key={s.token} className="nb-symbol">
              <dt><code>{s.token}</code><span>{s.name}</span></dt>
              <dd>{s.meaning}</dd>
            </div>
          ))}
        </dl>
      </details>

      <details className="nb-lesson-block" open>
        <summary>{step.example.title}（逐行解释）</summary>
        <ol className="nb-walk">
          {step.example.lines.map((l, i) => (
            <li key={i}>
              <pre><code>{l.code}</code></pre>
              <span>{l.note}</span>
            </li>
          ))}
        </ol>
      </details>

      <details className="nb-lesson-block">
        <summary>常见错误</summary>
        <ul className="nb-pitfalls">
          {step.pitfalls.map(p => <li key={p}>{p}</li>)}
        </ul>
      </details>
    </div>
  );
}

export function ProgrammingNotebook() {
  const kernel = useMemo(() => new PythonKernel(), []);
  const previewKernel = useMemo(() => new PythonKernel(), []);
  const { status, source } = useKernelStatus(kernel);
  const previewStatus = useKernelStatus(previewKernel).status;
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('guide');
  const [stepIndex, setStepIndex] = useState(0);
  const [guideCells, setGuideCells] = useState<Cell[][]>(() => makeGuideCells(readStore<Record<string, string[]>>(GUIDE_KEY)));
  const [freeCells, setFreeCells] = useState<Cell[]>(makeFreeCells);
  const [passed, setPassed] = useState<Record<string, boolean>>(() => readStore<Record<string, boolean>>(GUIDE_KEY + '-passed') ?? {});
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [hintLevel, setHintLevel] = useState<Record<string, number>>({});
  const [execCount, setExecCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [live, setLive] = useState<LiveState>(EMPTY_LIVE);
  const busyRef = useRef(false);
  const sectionRef = useRef<HTMLElement>(null);
  const previewSeq = useRef(0);
  const previewChain = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => () => { kernel.dispose(); previewKernel.dispose(); }, [kernel, previewKernel]);

  // 进入视口附近时才开始加载 Python 运行环境，避免影响课程页首屏
  useEffect(() => {
    const el = sectionRef.current;
    const start = () => {
      kernel.load().catch(err => setLoadError(err instanceof Error ? err.message : String(err)));
      previewKernel.load().catch(() => { /* 预览失败时面板显示提示 */ });
    };
    if (!el || typeof IntersectionObserver === 'undefined') {
      start();
      return;
    }
    const obs = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        obs.disconnect();
        start();
      }
    }, { rootMargin: '300px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [kernel, previewKernel]);

  // 保存草稿
  useEffect(() => {
    const data: Record<string, string[]> = {};
    GUIDE_STEPS.forEach((s, i) => { data[s.id] = guideCells[i].map(c => c.source); });
    writeStore(GUIDE_KEY, data);
  }, [guideCells]);
  useEffect(() => { writeStore(FREE_KEY, freeCells.map(c => c.source)); }, [freeCells]);
  useEffect(() => { writeStore(GUIDE_KEY + '-passed', passed); }, [passed]);

  // 实时预览的输入：引导模式包含之前各步的单元（体现共享变量），自由模式为全部单元
  const previewInput = useMemo(() => {
    if (mode === 'free') {
      return { cells: freeCells.map(c => ({ id: c.id, source: c.source })), setup: STATIONS_SETUP, key: 'free', labels: {} as Record<string, string>, exprs: [] as string[], onlyCells: [] as string[] };
    }
    const cells: { id: string; source: string }[] = [];
    const labels: Record<string, string> = {};
    for (let i = 0; i <= stepIndex; i++) guideCells[i].forEach(c => { cells.push({ id: c.id, source: c.source }); labels[c.id] = '第 ' + (i + 1) + ' 步'; });
    const setup = GUIDE_STEPS.slice(0, stepIndex + 1).some(s => s.setup) ? STATIONS_SETUP : '';
    const exprs = GUIDE_STEPS[stepIndex].checks.filter(c => c.kind === 'expr').map(c => c.value);
    const onlyCells = guideCells[stepIndex].map(c => c.id);
    return { cells, setup, key: 'guide-' + stepIndex, labels, exprs, onlyCells };
  }, [mode, stepIndex, guideCells, freeCells]);
  const previewSignature = previewInput.key + '|' + JSON.stringify(previewInput.cells.map(c => c.source)) + '|' + previewStatus;

  useEffect(() => {
    const seq = ++previewSeq.current;
    setLive(prev => ({ ...prev, status: prev.status === 'idle' ? 'idle' : 'pending' }));
    const timer = window.setTimeout(() => {
      const sig = previewSignature;
      previewChain.current = previewChain.current.then(async () => {
        if (seq !== previewSeq.current) return;
        if (previewKernel.status !== 'ready') {
          try {
            await previewKernel.load();
          } catch {
            if (seq === previewSeq.current) setLive(prev => ({ ...prev, status: 'unavailable' }));
            return;
          }
        }
        let result: PreviewResult | null = null;
        let timedOut = false;
        try {
          result = await previewKernel.preview({ cells: previewInput.cells, committed: [], setup: previewInput.setup, exprs: previewInput.exprs, onlyCells: previewInput.onlyCells });
        } catch (err) {
          timedOut = err instanceof PreviewTimeout;
          if (timedOut) previewKernel.load().catch(() => undefined);
        }
        if (seq !== previewSeq.current) return;
        const inputCells = previewInput.cells;
        setLive(prev => {
          const nextSeq = prev.seq + 1;
          if (!result || timedOut) {
            return { ...prev, status: timedOut ? 'timeout' : 'unavailable', sig, seq: nextSeq };
          }
          const stopCellId = result.stop ? (inputCells[result.stop.cell]?.id ?? null) : null;
          if (result.status === 'syntax') {
            // 写法有错：保留上一次能读懂的逐行结果，并在出错行给出说明
            return { ...prev, status: 'syntax', message: result.message, stop: result.stop, stopCellId, sig, seq: nextSeq };
          }
          if (result.status === 'incomplete') {
            // 最后几行还没写完：前面已经写完整的部分照常显示；如果连前面都读不懂，就保留上一次的结果
            if (result.lines.length === 0 && prev.lines.length > 0) {
              return { ...prev, status: 'incomplete', message: result.message, stop: result.stop, stopCellId: null, sig, seq: nextSeq };
            }
            return {
              ...prev,
              status: 'incomplete',
              vars: result.vars,
              lines: result.lines,
              message: result.message,
              stop: result.stop,
              stopCellId: null,
              hasStations: result.hasStations,
              blockPending: Boolean(result.blockPending),
              checks: result.checks ?? [],
              stepStdout: result.stepStdout ?? '',
              sig,
              seq: nextSeq,
            };
          }
          const tooMany = result.status === 'error' && (result.message ?? '').includes('循环次数太多');
          return {
            status: tooMany ? 'loop' : result.status,
            vars: result.vars,
            lines: result.lines,
            message: result.message,
            stop: result.stop,
            stopCellId,
            hasStations: result.hasStations,
            blockPending: Boolean(result.blockPending),
            checks: result.checks ?? [],
            stepStdout: result.stepStdout ?? '',
            sig,
            seq: nextSeq,
          };
        });
      });
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewSignature, previewKernel]);

  const ensureReady = async () => {
    if (kernel.status === 'ready') return true;
    try {
      setLoadError(null);
      await kernel.load();
      return true;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
      return false;
    }
  };

  const updateCells = useCallback((target: Mode, step: number, fn: (cells: Cell[]) => Cell[]) => {
    if (target === 'free') setFreeCells(fn);
    else setGuideCells(prev => prev.map((cells, i) => (i === step ? fn(cells) : cells)));
  }, []);

  const currentCells = mode === 'free' ? freeCells : guideCells[stepIndex];

  const runCell = async (cellId: string, opts: { advance?: boolean } = {}) => {
    if (busyRef.current) return;
    const target = mode;
    const step = stepIndex;
    const cells = target === 'free' ? freeCells : guideCells[step];
    const cell = cells.find(c => c.id === cellId);
    if (!cell) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    updateCells(target, step, list => list.map(c => (c.id === cellId ? { ...c, running: true } : c)));
    const ready = await ensureReady();
    if (!ready) {
      updateCells(target, step, list => list.map(c => (c.id === cellId ? { ...c, running: false } : c)));
      busyRef.current = false;
      setBusy(false);
      return;
    }
    const guide = target === 'guide' ? GUIDE_STEPS[step] : null;
    let result: RunResult | null = null;
    let failure: string | null = null;
    try {
      result = await kernel.run(cell.source, guide ? (guide.setup ?? '') : STATIONS_SETUP);
    } catch (err) {
      failure = err instanceof Error ? err.message : String(err);
    }
    const count = execCount + 1;
    setExecCount(count);
    const output: CellOutput = result
      ? { count, stdout: result.stdout, stderr: result.stderr, result: result.result, error: result.error }
      : { count: null, stdout: '', stderr: '', result: null, error: failure };

    if (guide) {
      const outcomes = evaluateStaticChecks(guide, cells.map(c => c.source).join('\n'), result?.stdout ?? '');
      for (const check of guide.checks.filter(c => c.kind === 'expr')) {
        let ok = false;
        if (result && !result.error) {
          try { ok = await kernel.check(check.value); } catch { ok = false; }
        }
        outcomes.push({ label: check.label, passed: ok, fail: check.fail });
      }
      const order = guide.checks.map(c => c.label);
      outcomes.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
      const ok = Boolean(result) && !result?.error && outcomes.every(o => o.passed);
      setFeedback({ stepId: guide.id, passed: ok, outcomes, error: result?.error ?? failure });
      if (ok) setPassed(prev => ({ ...prev, [guide.id]: true }));
    }

    let nextCells: Cell[] | null = null;
    updateCells(target, step, list => {
      let updated = list.map(c => (c.id === cellId ? { ...c, running: false, output } : c));
      if (opts.advance) {
        const idx = updated.findIndex(c => c.id === cellId);
        if (idx === updated.length - 1) {
          updated = [...updated, { id: newId(), source: '', output: null, running: false }];
        }
      }
      nextCells = updated;
      return updated;
    });
    if (opts.advance) {
      requestAnimationFrame(() => {
        const list = nextCells as Cell[] | null;
        if (!list) return;
        const idx = list.findIndex(c => c.id === cellId);
        const next = list[idx + 1];
        if (next) document.querySelector<HTMLTextAreaElement>('[data-cell-id="' + next.id + '"] textarea')?.focus();
      });
    }
    busyRef.current = false;
    setBusy(false);
  };

  const runAll = async () => {
    const cells = currentCells;
    for (const c of cells) {
      await runCell(c.id);
    }
  };

  const restartKernel = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await kernel.restart();
      setExecCount(0);
      const clear = (list: Cell[]) => list.map(c => ({ ...c, output: null, running: false }));
      setFreeCells(clear);
      setGuideCells(prev => prev.map(clear));
      setNotice('内核已重启，正式运行产生的变量和单元输出已清除。右侧每一行的实时结果仍按当前代码内容显示。');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const addCell = (afterId?: string) => {
    updateCells(mode, stepIndex, list => {
      const cell = { id: newId(), source: '', output: null, running: false };
      if (!afterId) return [...list, cell];
      const idx = list.findIndex(c => c.id === afterId);
      return [...list.slice(0, idx + 1), cell, ...list.slice(idx + 1)];
    });
  };

  const deleteCell = (id: string) => {
    updateCells(mode, stepIndex, list => (list.length <= 1 ? [{ ...list[0], source: '', output: null }] : list.filter(c => c.id !== id)));
  };

  const moveCell = (id: string, dir: -1 | 1) => {
    updateCells(mode, stepIndex, list => {
      const idx = list.findIndex(c => c.id === id);
      const to = idx + dir;
      if (idx < 0 || to < 0 || to >= list.length) return list;
      const next = [...list];
      [next[idx], next[to]] = [next[to], next[idx]];
      return next;
    });
  };

  const resetStepCode = () => {
    const step = GUIDE_STEPS[stepIndex];
    setGuideCells(prev => prev.map((cells, i) => (i === stepIndex ? [{ id: newId(), source: step.starter, output: null, running: false }] : cells)));
    setFeedback(null);
  };

  const step = GUIDE_STEPS[stepIndex];
  const passedCount = GUIDE_STEPS.filter(s => passed[s.id]).length;
  const hintsShown = hintLevel[step.id] ?? 0;
  void feedback;

  // v4：根据实时预览自动判断本步是否完成（不用再点“运行并检查”）
  const stepSources = guideCells[stepIndex].map(c => c.source);
  const stepSource = stepSources.join('\n');
  const untouched = stepSources.length === 1 && stepSources[0] === step.starter;
  const liveFresh = live.sig === previewSignature && live.status !== 'pending' && live.status !== 'idle';
  const exprChecks = step.checks.filter(c => c.kind === 'expr');
  const autoOutcomes: CheckOutcome[] = (() => {
    if (mode !== 'guide' || !liveFresh) return [];
    const stat = evaluateStaticChecks(step, stepSource, live.status === 'ok' ? live.stepStdout : '');
    const exprs = exprChecks.map((c, i) => ({ label: c.label, passed: live.status === 'ok' && Boolean(live.checks[i]), fail: c.fail }));
    const all = [...stat, ...exprs];
    const order = step.checks.map(c => c.label);
    return all.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
  })();
  const autoPassed = autoOutcomes.length > 0 && autoOutcomes.every(o => o.passed);
  const stepDone = Boolean(passed[step.id]) || autoPassed;
  useEffect(() => {
    if (mode === 'guide' && autoPassed && !passed[step.id]) setPassed(prev => ({ ...prev, [step.id]: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, autoPassed, step.id]);
  const gentleHint: string | null = (() => {
    if (untouched || !liveFresh) return null;
    if (live.status === 'incomplete' || live.status === 'pending') return null;
    if (live.status === 'syntax') return '有一处写法 Python 看不懂，看看右边出错那一行的说明。';
    if (live.status === 'error') return '代码执行时出错了，看看右边出错那一行的说明。';
    if (live.status === 'loop' || live.status === 'timeout') return '循环好像停不下来，检查一下循环条件。';
    if (live.status !== 'ok' || autoPassed) return null;
    const failed = autoOutcomes.find(o => !o.passed);
    return failed ? '还差一点：' + failed.fail : null;
  })();

  const statusText: Record<KernelStatus, string> = {
    idle: 'Python 待加载',
    loading: '正在加载 Python 运行环境…',
    ready: source === 'cdn' ? 'Python 已就绪（CDN）' : 'Python 已就绪',
    error: 'Python 加载失败',
  };

  const renderCells = (cells: Cell[]) => (
    <ol className="nb-cells">
      {cells.map((cell, idx) => (
        <li key={cell.id} className={'nb-cell' + (cell.output?.error ? ' has-error' : '')} data-cell-id={cell.id}>
          <div className="nb-cell-side">
            <span className="nb-prompt">In [{cell.output?.count ?? ' '}]:</span>
          </div>
          <div className="nb-cell-main">
            <div className="nb-cell-bar">
              <button type="button" className="button compact nb-run" onClick={() => runCell(cell.id)} disabled={busy} aria-label={'运行第 ' + (idx + 1) + ' 个单元'}>
                ▶ 运行
              </button>
              {mode === 'guide' && idx === 0 && hintsShown > 0 && (
                <ol className="nb-hint-list nb-inline-hints" data-testid="nb-inline-hints" aria-live="polite" aria-label="本步提示">
                  {step.hints.slice(0, hintsShown).map(h => <li key={h}>{h}</li>)}
                </ol>
              )}
              <div className="nb-cell-tools">
                <button type="button" className="nb-tool" onClick={() => moveCell(cell.id, -1)} disabled={idx === 0} aria-label="上移单元" title="上移">↑</button>
                <button type="button" className="nb-tool" onClick={() => moveCell(cell.id, 1)} disabled={idx === cells.length - 1} aria-label="下移单元" title="下移">↓</button>
                <button type="button" className="nb-tool" onClick={() => addCell(cell.id)} aria-label="在下方插入单元" title="在下方插入单元">＋</button>
                <button type="button" className="nb-tool" onClick={() => deleteCell(cell.id)} aria-label="删除单元" title="删除单元">×</button>
              </div>
            </div>
            <div className="nb-pair">
            <div className="nb-code-col">
            <div className="nb-code-head" aria-hidden="true">代码</div>
            <CodeEditor
              value={cell.source}
              onChange={next => updateCells(mode, stepIndex, list => list.map(c => (c.id === cell.id ? { ...c, source: next } : c)))}
              onRun={() => runCell(cell.id, { advance: true })}
              label={'第 ' + (idx + 1) + ' 个代码单元'}
            />
            </div>
            <LineResults cellId={cell.id} source={cell.source} live={live} index={idx} />
            </div>
            <OutputView output={cell.output} running={cell.running} />
          </div>
        </li>
      ))}
    </ol>
  );

  return (
    <section ref={sectionRef} className="earth-module-card nb-shell" aria-labelledby="prog-notebook-heading" id="programming-notebook">
      <div className="nb-topbar is-compact">
        <div className="nb-title">
          <span className="earth-step-badge">03 · Python Notebook</span>
          <h2 id="prog-notebook-heading">Python 笔记本</h2>
          <span className={'nb-status is-' + status} role="status" data-testid="nb-status" data-source={source ?? ''}
            title={status === 'loading' ? '正在加载 Python 运行环境…' : undefined}>
            <i aria-hidden="true" />{status === 'ready' ? 'Python 已就绪' : statusText[status]}
          </span>
        </div>
        <div className="nb-topbar-right">
          <div className="nb-toolbar-actions">
            <button type="button" className="button compact" onClick={runAll} disabled={busy || status === 'loading'}>全部运行</button>
            <button type="button" className="button compact" onClick={() => addCell()}>新增单元</button>
            <button type="button" className="button compact" onClick={restartKernel} disabled={busy || status === 'loading'}>重启内核</button>
          </div>
          <div className="nb-mode" role="tablist" aria-label="切换引导练习与自由练习">
            <button type="button" role="tab" aria-selected={mode === 'guide'} className={'button compact' + (mode === 'guide' ? ' primary' : '')} onClick={() => setMode('guide')}>引导练习</button>
            <button type="button" role="tab" aria-selected={mode === 'free'} className={'button compact' + (mode === 'free' ? ' primary' : '')} onClick={() => setMode('free')}>自由练习</button>
          </div>
        </div>
      </div>

      {status === 'error' && (
        <div className="nb-load-error" role="alert">
          <strong>Python 运行环境加载失败。</strong>
          <span>请检查网络连接后重试。上方的编程工作台和读代码练习不受影响。</span>
          {loadError && <code>{loadError}</code>}
          <button type="button" className="button compact" onClick={() => ensureReady()}>重新加载</button>
        </div>
      )}
      {notice && <p className="nb-notice" aria-live="polite">{notice}</p>}

      {mode === 'guide' && (
        <div className="nb-stepbar">
          <ol className="nb-step-list" aria-label="引导步骤">
            {GUIDE_STEPS.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  className={'nb-step-btn' + (i === stepIndex ? ' is-current' : '') + (passed[s.id] ? ' is-passed' : '')}
                  aria-current={i === stepIndex ? 'step' : undefined}
                  onClick={() => setStepIndex(i)}
                  title={s.title}
                >
                  <span className="nb-step-no">{passed[s.id] ? '✓' : i + 1}</span>
                  <span>{s.title}</span>
                </button>
              </li>
            ))}
          </ol>
          <span className="nb-progress-mini" data-testid="nb-progress">{passedCount}/{GUIDE_STEPS.length}</span>
        </div>
      )}

      {mode === 'guide' && (
        <div className="nb-taskline" data-testid="nb-taskline">
          <p className="nb-taskline-main"><span className="nb-task-label">任务</span>{step.shortTask}</p>
          <p className="nb-taskline-brief">{step.brief}</p>
        </div>
      )}

      <div className="nb-layout is-lines">
        <div className="nb-main">
          {mode === 'free' && (
            <div className="nb-main-head">
              <span>自由练习 · 单元之间共享变量</span>
              <span className="nb-shortcut">Shift + Enter 运行</span>
            </div>
          )}
          {renderCells(currentCells)}
          {mode === 'guide' && (
            <div className={'nb-stepstate' + (stepDone ? ' is-pass' : '')} aria-live="polite" data-testid="nb-stepstate" data-state={stepDone ? 'passed' : 'working'}>
              {stepDone ? (
                <>
                  <span className="nb-stepstate-text">✓ {step.success}</span>
                  {stepIndex < GUIDE_STEPS.length - 1 ? (
                    <button type="button" className="button compact primary" onClick={() => setStepIndex(i => i + 1)}>下一步 →</button>
                  ) : (
                    <span className="nb-stepstate-text">{passedCount === GUIDE_STEPS.length ? '6 个步骤全部完成，可以去「自由练习」试试。' : ''}</span>
                  )}
                </>
              ) : (
                <span className="nb-stepstate-text is-hint">{gentleHint ?? '写好后会自动检查，不用点运行。'}</span>
              )}
            </div>
          )}
          <LiveSummary live={live} ready={previewStatus === 'ready'} />
        </div>

      {mode === 'guide' && (
        <div className="nb-extra">
          <div className="nb-extra-links">
            <details className="nb-lesson-more" data-testid="nb-lesson-more">
              <summary>查看讲解</summary>
              <div className="nb-lesson-more-body">
                <StepLesson stepIndex={stepIndex} />
                {step.setup && (
                  <details className="nb-data">
                    <summary>查看 stations 数据</summary>
                    <table>
                      <thead><tr><th>st_id</th><th>NAME</th><th>WATER_CM</th><th>ELEV_M</th></tr></thead>
                      <tbody>
                        <tr><td>S01</td><td>北门低洼口</td><td>42</td><td>12.4</td></tr>
                        <tr><td>S02</td><td>南湖桥涵洞</td><td>68</td><td>11.2</td></tr>
                        <tr><td>S03</td><td>图书馆广场</td><td>8</td><td>16.8</td></tr>
                        <tr><td>S04</td><td>东区操场</td><td>24</td><td>14.1</td></tr>
                        <tr><td>S05</td><td>西岸堤坝</td><td>55</td><td>11.8</td></tr>
                      </tbody>
                    </table>
                  </details>
                )}
              </div>
            </details>
            {hintsShown < step.hints.length && (
              <button type="button" className="nb-link" onClick={() => setHintLevel(prev => ({ ...prev, [step.id]: hintsShown + 1 }))}>
                {hintsShown === 0 ? '需要提示？' : '再看一条提示'}
              </button>
            )}
            <button type="button" className="nb-link" onClick={resetStepCode}>重置本步代码</button>
            <span className="nb-extra-spacer" />
            <button type="button" className="nb-link" disabled={stepIndex === 0} onClick={() => setStepIndex(i => i - 1)}>← 上一步</button>
            {stepIndex < GUIDE_STEPS.length - 1 && !stepDone && (
              <button type="button" className="nb-link" onClick={() => setStepIndex(i => i + 1)}>下一步 →</button>
            )}
          </div>
        </div>
      )}
      </div>
    </section>
  );
}
