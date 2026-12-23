// Pyodide 运行在独立 Worker 中：遇到死循环时，主线程可以直接终止 Worker 来打断。
import { assetUrl } from './base-url';

export const PYODIDE_VERSION = '314.0.8';
export const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v' + PYODIDE_VERSION + '/full/';

export type KernelSource = 'local' | 'cdn';
export type KernelStatus = 'idle' | 'loading' | 'ready' | 'error';

export type RunResult = {
  stdout: string;
  stderr: string;
  result: string | null;
  error: string | null;
  vars: Record<string, string>;
};

type Pending = { resolve: (value: unknown) => void; reject: (reason: Error) => void; timer: number };

export class KernelTimeout extends Error {}
export class PreviewTimeout extends Error {}

export type VarInfo = { name: string; type: string; value: string };
export type VarChange = { name: string; kind: 'new' | 'changed' | 'removed'; before: string | null; after: string | null };
export type PreviewFrame = {
  cell: number;
  cellId: string | null;
  line: number | null;
  endLine: number | null;
  code: string;
  vars: VarInfo[];
  changes: VarChange[];
  loop: boolean;
};
export type PreviewResult = {
  status: 'ok' | 'incomplete' | 'syntax' | 'error';
  message: string | null;
  stop: { cell: number; line: number | null; committed: boolean; type?: string; detail?: string } | null;
  vars: VarInfo[];
  frames: PreviewFrame[];
  stdout: string;
  hasStations: boolean;
  /** 每一行代码的执行结果（v3 逐行实时结果） */
  lines: PreviewLine[];
  /** 有 if/for 等代码块还没写内容时给出提示 */
  blockPending: { cell: number; line: number | null } | null;
  /** 请求里 exprs 的求值结果 */
  checks: boolean[];
  /** 只统计 onlyCells 指定单元产生的输出 */
  stepStdout: string;
};
export type LineEventKind = 'assign' | 'cond' | 'for' | 'while' | 'print' | 'expr' | 'skip' | 'branch' | 'def' | 'other' | 'error';
export type LineEvent = { kind: LineEventKind; text: string; loop: boolean; skipped: boolean; value?: boolean; iter?: number };
export type PreviewLine = { cell: number; cellId: string | null; line: number; events: LineEvent[] };
export type PreviewRequest = { cells: { id: string; source: string }[]; committed: string[]; setup: string; exprs?: string[]; onlyCells?: string[] };
export class KernelLoadError extends Error {}

const RUNNER = [
"import ast, io, json, sys, traceback",
"",
"_CELL = '<单元>'",
"",
"class _NotebookKernel:",
"    def __init__(self):",
"        self.ns = {'__name__': '__main__'}",
"",
"    def _vars(self):",
"        out = {}",
"        for k, v in list(self.ns.items()):",
"            if k.startswith('_') or k == 'stations':",
"                continue",
"            try:",
"                if callable(v) and getattr(v, '__module__', '') != '__main__':",
"                    continue",
"                r = repr(v)",
"            except Exception:",
"                r = '<无法显示>'",
"            out[k] = r if len(r) <= 120 else r[:117] + '...'",
"            if len(out) >= 24:",
"                break",
"        return out",
"",
"    def _format_error(self, exc):",
"        if isinstance(exc, SyntaxError):",
"            return ''.join(traceback.format_exception_only(type(exc), exc)).rstrip()",
"        frames = traceback.extract_tb(exc.__traceback__)",
"        keep = [f for f in frames if f.filename == _CELL]",
"        text = 'Traceback (most recent call last):\\n' if keep else ''",
"        text += ''.join(traceback.format_list(keep))",
"        text += ''.join(traceback.format_exception_only(type(exc), exc))",
"        return text.rstrip()",
"",
"    def run(self, source, setup):",
"        if setup:",
"            exec(setup, self.ns)",
"        out, err = io.StringIO(), io.StringIO()",
"        old_out, old_err = sys.stdout, sys.stderr",
"        sys.stdout, sys.stderr = out, err",
"        result = None",
"        error = None",
"        try:",
"            tree = ast.parse(source, filename=_CELL, mode='exec')",
"            body = tree.body",
"            last = None",
"            if body and isinstance(body[-1], ast.Expr):",
"                last = body.pop()",
"            if body:",
"                exec(compile(ast.Module(body=body, type_ignores=[]), _CELL, 'exec'), self.ns)",
"            if last is not None:",
"                value = eval(compile(ast.Expression(last.value), _CELL, 'eval'), self.ns)",
"                if value is not None:",
"                    result = repr(value)",
"                    if len(result) > 4000:",
"                        result = result[:4000] + ' …'",
"        except BaseException as exc:",
"            error = self._format_error(exc)",
"        finally:",
"            sys.stdout, sys.stderr = old_out, old_err",
"        def clip(s):",
"            return s if len(s) <= 20000 else s[:20000] + '\\n…（输出过长，已截断）'",
"        return json.dumps({",
"            'stdout': clip(out.getvalue()),",
"            'stderr': clip(err.getvalue()),",
"            'result': result,",
"            'error': error,",
"            'vars': self._vars(),",
"        }, ensure_ascii=False)",
"",
"    def check(self, expr):",
"        try:",
"            return bool(eval(expr, self.ns))",
"        except Exception:",
"            return False",
"",
"_nb = _NotebookKernel()",
"import builtins as _builtins",
"",
"_TYPE_ZH = {",
"    'int': '整数', 'float': '小数', 'str': '文本', 'bool': '真假值', 'list': '列表',",
"    'dict': '字典', 'tuple': '元组', 'set': '集合', 'NoneType': '空值',",
"    'function': '函数', 'range': '范围', 'list_iterator': '迭代器',",
"}",
"",
"def _type_name(v):",
"    t = type(v).__name__",
"    zh = _TYPE_ZH.get(t)",
"    return t + '（' + zh + '）' if zh else t",
"",
"def _describe(ns):",
"    out = []",
"    for k, v in list(ns.items()):",
"        if k.startswith('_') or k == 'stations':",
"            continue",
"        if isinstance(v, type(io)):",
"            continue",
"        if getattr(v, '__module__', None) == 'builtins' and callable(v):",
"            continue",
"        try:",
"            r = repr(v)",
"        except Exception:",
"            r = '<无法显示>'",
"        out.append({'name': k, 'type': _type_name(v), 'value': r if len(r) <= 160 else r[:157] + '...'})",
"        if len(out) >= 30:",
"            break",
"    return out",
"",
"class _Incomplete(Exception):",
"    pass",
"",
"def _tokenize(src):",
"    import tokenize",
"    toks = []",
"    reader = io.StringIO(src).readline",
"    for t in tokenize.generate_tokens(reader):",
"        if t.type not in (tokenize.NEWLINE, tokenize.NL, tokenize.COMMENT, tokenize.INDENT, tokenize.DEDENT, tokenize.ENDMARKER, tokenize.ENCODING):",
"            toks.append(t.string)",
"    return toks",
"",
"def _balanced_unclosed(src):",
"    try:",
"        toks = _tokenize(src)",
"    except Exception:",
"        return True",
"    depth = 0",
"    for t in toks:",
"        if t in ('(', '[', '{'):",
"            depth += 1",
"        elif t in (')', ']', '}'):",
"            depth -= 1",
"    return depth > 0",
"",
"_TRAILING_OPS = set(['=', '+', '-', '*', '/', '//', '%', '**', '==', '!=', '<', '>', '<=', '>=', ',', '.', '(', '[', '{', 'and', 'or', 'not', 'in', 'is', '+=', '-=', '*=', '/='])",
"_BLOCK_HEADS = set(['if', 'elif', 'else', 'for', 'while', 'def', 'with', 'try', 'except', 'finally', 'class'])",
"",
"def _looks_unfinished(src, exc):",
"    msg = getattr(exc, 'msg', '') or str(exc)",
"    if 'never closed' in msg or 'unterminated' in msg or 'unexpected EOF' in msg or 'expected an indented block' in msg:",
"        return True",
"    lines = src.split(chr(10))",
"    while lines and not lines[-1].strip():",
"        lines.pop()",
"    if not lines:",
"        return False",
"    last_no = len(lines)",
"    if (getattr(exc, 'lineno', None) or last_no) < last_no:",
"        return False",
"    last = lines[-1].strip()",
"    try:",
"        toks = _tokenize(last)",
"    except Exception:",
"        return True",
"    if not toks:",
"        return False",
"    if toks[-1] in _TRAILING_OPS:",
"        return True",
"    if toks[0] in _BLOCK_HEADS and ':' not in toks:",
"        return True",
"    if _balanced_unclosed(src):",
"        return True",
"    return False",
"",
"class _PreviewKernel:",
"    MAX_EVENTS = 60",
"",
"    def __init__(self):",
"        self.lines = {}",
"        self.depth = 0",
"        self.iter_stack = []",
"        self.out = None",
"        self.src_lines = []",
"        self.ci = 0",
"        self.cell = {}",
"        self.err_line = None",
"",
"    # ---------- 记录 ----------",
"    def _emit(self, line, kind, text='', value=None, skipped=False):",
"        if line is None:",
"            return",
"        key = (self.ci, line)",
"        lst = self.lines.setdefault(key, [])",
"        if len(lst) >= self.MAX_EVENTS:",
"            if not lst[-1].get('more'):",
"                lst.append({'kind': 'other', 'text': '…', 'loop': True, 'skipped': False, 'more': True})",
"            return",
"        ev = {'kind': kind, 'text': text, 'loop': self.depth > 0, 'skipped': skipped}",
"        if value is not None:",
"            ev['value'] = bool(value)",
"        if self.depth > 0 and self.iter_stack:",
"            ev['iter'] = self.iter_stack[-1]",
"        lst.append(ev)",
"",
"    def _loop_item(self, v):",
"        # 课程数据里的监测站字典：只显示站名，初学者更容易看",
"        if isinstance(v, dict) and isinstance(v.get('NAME'), str):",
"            return v['NAME']",
"        return self._short(v, 40)",
"",
"    def _short(self, v, limit=120):",
"        try:",
"            r = repr(v)",
"        except Exception:",
"            r = '<无法显示>'",
"        return r if len(r) <= limit else r[:limit - 3] + '...'",
"",
"    def _names(self, target):",
"        out = []",
"        if isinstance(target, ast.Name):",
"            out.append(target.id)",
"        elif isinstance(target, (ast.Tuple, ast.List)):",
"            for e in target.elts:",
"                out.extend(self._names(e))",
"        elif isinstance(target, ast.Starred):",
"            out.extend(self._names(target.value))",
"        return out",
"",
"    def _root_name(self, target):",
"        while isinstance(target, (ast.Subscript, ast.Attribute)):",
"            target = target.value",
"        return target.id if isinstance(target, ast.Name) else None",
"",
"    def _get(self, ns, name):",
"        if name in ns:",
"            return ns[name]",
"        b = ns.get('__builtins__')",
"        if isinstance(b, dict):",
"            return b.get(name)",
"        return getattr(b, name, None) if b is not None else None",
"",
"    def _tick(self, counter):",
"        counter[0] += 1",
"        if counter[0] > 200000:",
"            raise RuntimeError('循环次数太多，预览已停止')",
"",
"    def _out_len(self):",
"        return len(self.out.getvalue()) if self.out is not None else 0",
"",
"    def _printed_since(self, n):",
"        if self.out is None:",
"            return ''",
"        s = self.out.getvalue()[n:]",
"        return s[:-1] if s.endswith('\\n') else s",
"",
"    def _is_print(self, node):",
"        return isinstance(node, ast.Expr) and isinstance(node.value, ast.Call) and isinstance(node.value.func, ast.Name) and node.value.func.id == 'print'",
"",
"    def _exec_stmt(self, node, ns):",
"        exec(compile(ast.Module(body=[node], type_ignores=[]), _CELL, 'exec'), ns)",
"",
"    def _eval(self, expr, ns):",
"        return eval(compile(ast.Expression(expr), _CELL, 'eval'), ns)",
"",
"    def _find_kw(self, start, end, kw):",
"        # 在原始代码第 start+1 行到第 end-1 行之间找到 else: / except 等关键字所在行",
"        for ln in range(start + 1, end):",
"            if 1 <= ln <= len(self.src_lines):",
"                s = self.src_lines[ln - 1].strip()",
"                if s == kw or s.startswith(kw + ' ') or s.startswith(kw + ':'):",
"                    return ln",
"        return None",
"",
"    # ---------- 各类语句 ----------",
"    def _run_assign(self, node, ns, counter):",
"        self._exec_stmt(node, ns)",
"        parts = []",
"        targets = node.targets if isinstance(node, ast.Assign) else [node.target]",
"        for t in targets:",
"            names = self._names(t)",
"            if names:",
"                for nm in names:",
"                    if nm in ns:",
"                        parts.append(nm + ' = ' + self._short(ns[nm]))",
"            else:",
"                root = self._root_name(t)",
"                if root and root in ns:",
"                    parts.append(ast.unparse(t) + ' → ' + root + ' = ' + self._short(ns[root]))",
"        self._emit(node.lineno, 'assign', '，'.join(parts) if parts else '已赋值')",
"",
"    def _run_print(self, node, ns, counter):",
"        n = self._out_len()",
"        self._exec_stmt(node, ns)",
"        self._emit(node.lineno, 'print', '输出：' + self._printed_since(n))",
"",
"    def _run_expr(self, node, ns, counter):",
"        n = self._out_len()",
"        value = self._eval(node.value, ns)",
"        printed = self._printed_since(n)",
"        if value is None:",
"            self._emit(node.lineno, 'expr', ('输出：' + printed) if printed else '（没有返回值）')",
"        else:",
"            self._emit(node.lineno, 'expr', ('输出：' + printed + '；' if printed else '') + '值：' + self._short(value))",
"",
"    def _mark_skipped(self, stmts):",
"        for s in stmts:",
"            if self._is_docstring(s):",
"                continue",
"            self._emit(s.lineno, 'skip', '未执行', skipped=True)",
"            if isinstance(s, ast.If):",
"                if s.orelse and not (len(s.orelse) == 1 and isinstance(s.orelse[0], ast.If)):",
"                    ln = self._find_kw(s.body[-1].end_lineno, s.orelse[0].lineno, 'else')",
"                    if ln:",
"                        self._emit(ln, 'skip', '未执行', skipped=True)",
"                self._mark_skipped(s.body)",
"                self._mark_skipped(s.orelse)",
"            elif isinstance(s, (ast.For, ast.While)):",
"                self._mark_skipped(s.body)",
"                self._mark_skipped(s.orelse)",
"            elif isinstance(s, (ast.With, ast.Try)):",
"                self._mark_skipped(s.body)",
"",
"    def _is_docstring(self, s):",
"        return isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant) and isinstance(s.value.value, str)",
"",
"    def _run_if(self, node, ns, counter, is_elif=False):",
"        val = bool(self._eval(node.test, ns))",
"        self._emit(node.lineno, 'cond', 'True' if val else 'False', value=val)",
"        if val:",
"            for sub in node.body:",
"                self._run_node(sub, ns, counter)",
"            self._mark_skipped(node.orelse)",
"            if node.orelse and not (len(node.orelse) == 1 and isinstance(node.orelse[0], ast.If)):",
"                ln = self._find_kw(node.body[-1].end_lineno, node.orelse[0].lineno, 'else')",
"                if ln:",
"                    self._emit(ln, 'skip', '跳过', skipped=True)",
"        else:",
"            self._mark_skipped(node.body)",
"            orelse = node.orelse",
"            if len(orelse) == 1 and isinstance(orelse[0], ast.If):",
"                self._run_if(orelse[0], ns, counter, True)",
"            elif orelse:",
"                ln = self._find_kw(node.body[-1].end_lineno, orelse[0].lineno, 'else')",
"                if ln:",
"                    self._emit(ln, 'branch', '执行 else')",
"                for sub in orelse:",
"                    self._run_node(sub, ns, counter)",
"",
"    def _assign_target(self, target, item, ns):",
"        assign = ast.Assign(targets=[target], value=ast.Name(id='_pv_item', ctx=ast.Load()))",
"        ns['_pv_item'] = item",
"        exec(compile(ast.fix_missing_locations(ast.Module(body=[assign], type_ignores=[])), _CELL, 'exec'), ns)",
"        ns.pop('_pv_item', None)",
"",
"    def _run_for(self, node, ns, counter):",
"        items = list(self._eval(node.iter, ns))",
"        self.depth += 1",
"        self.iter_stack.append(0)",
"        try:",
"            for it_no, item in enumerate(items):",
"                self._tick(counter)",
"                self.iter_stack[-1] = it_no + 1",
"                try:",
"                    self._assign_target(node.target, item, ns)",
"                except BaseException:",
"                    self.err_line = node.lineno",
"                    raise",
"                tgt = ast.unparse(node.target)",
"                if isinstance(node.target, ast.Name):",
"                    shown = self._loop_item(ns.get(node.target.id))",
"                else:",
"                    shown = '，'.join(nm + ' = ' + self._short(ns.get(nm), 60) for nm in self._names(node.target))",
"                    tgt = ''",
"                self._emit(node.lineno, 'for', (tgt + ' = ' + shown) if tgt else shown)",
"                for sub in node.body:",
"                    self._run_node(sub, ns, counter)",
"        finally:",
"            self.iter_stack.pop()",
"            self.depth -= 1",
"        if not items:",
"            self._emit(node.lineno, 'for', '循环 0 次（没有可遍历的内容）')",
"        if node.orelse:",
"            ln = self._find_kw(node.body[-1].end_lineno, node.orelse[0].lineno, 'else')",
"            if ln:",
"                self._emit(ln, 'branch', '循环正常结束，执行 else')",
"            for sub in node.orelse:",
"                self._run_node(sub, ns, counter)",
"",
"    def _run_while(self, node, ns, counter):",
"        test = compile(ast.Expression(node.test), _CELL, 'eval')",
"        self.depth += 1",
"        self.iter_stack.append(0)",
"        n = 0",
"        try:",
"            while True:",
"                val = bool(eval(test, ns))",
"                self.iter_stack[-1] = n + 1",
"                self._emit(node.lineno, 'while', 'True' if val else 'False', value=val)",
"                if not val:",
"                    break",
"                n += 1",
"                self._tick(counter)",
"                for sub in node.body:",
"                    self._run_node(sub, ns, counter)",
"        finally:",
"            self.iter_stack.pop()",
"            self.depth -= 1",
"        for sub in node.orelse:",
"            self._run_node(sub, ns, counter)",
"",
"    def _run_try(self, node, ns, counter):",
"        before = {k: len(v) for k, v in self.lines.items()}",
"        try:",
"            for sub in node.body:",
"                self._run_node(sub, ns, counter)",
"        except Exception as exc:",
"            handler = None",
"            for h in node.handlers:",
"                if h.type is None:",
"                    handler = h",
"                    break",
"                types = self._eval(h.type, ns)",
"                if isinstance(exc, types):",
"                    handler = h",
"                    break",
"            if handler is None:",
"                raise",
"            # 出错语句之后记录的内容作废意义不大，保留；标记 except 分支",
"            self._emit(handler.lineno, 'branch', '捕获 ' + type(exc).__name__)",
"            if handler.name:",
"                ns[handler.name] = exc",
"            for sub in handler.body:",
"                self._run_node(sub, ns, counter)",
"        else:",
"            for sub in node.orelse:",
"                self._run_node(sub, ns, counter)",
"        finally:",
"            for sub in node.finalbody:",
"                self._run_node(sub, ns, counter)",
"",
"    def _run_def(self, node, ns, counter):",
"        self._exec_stmt(node, ns)",
"        args = [a.arg for a in node.args.args]",
"        kind = '函数' if isinstance(node, ast.FunctionDef) else '类'",
"        self._emit(node.lineno, 'def', '定义了' + kind + ' ' + node.name + ('(' + ', '.join(args) + ')' if isinstance(node, ast.FunctionDef) else ''))",
"        for sub in node.body:",
"            if not self._is_docstring(sub):",
"                self._emit(sub.lineno, 'skip', '调用时才执行', skipped=True)",
"",
"    def _run_node(self, node, ns, counter):",
"        self.err_line = None",
"        if isinstance(node, ast.If):",
"            self._run_if(node, ns, counter)",
"        elif isinstance(node, ast.For):",
"            self._run_for(node, ns, counter)",
"        elif isinstance(node, ast.While):",
"            self._run_while(node, ns, counter)",
"        elif isinstance(node, (ast.Assign, ast.AnnAssign, ast.AugAssign)) and not (isinstance(node, ast.AnnAssign) and node.value is None):",
"            self._run_assign(node, ns, counter)",
"        elif self._is_print(node):",
"            self._run_print(node, ns, counter)",
"        elif isinstance(node, ast.Expr) and not self._is_docstring(node):",
"            self._run_expr(node, ns, counter)",
"        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):",
"            self._run_def(node, ns, counter)",
"        elif isinstance(node, ast.Try):",
"            self._run_try(node, ns, counter)",
"        elif isinstance(node, ast.With):",
"            self._exec_stmt(node, ns)",
"            self._emit(node.lineno, 'other', '进入 with')",
"        elif isinstance(node, ast.Pass):",
"            self._emit(node.lineno, 'other', '什么也不做')",
"        elif isinstance(node, (ast.Import, ast.ImportFrom)):",
"            self._exec_stmt(node, ns)",
"            names = [a.asname or a.name for a in node.names]",
"            self._emit(node.lineno, 'other', '导入 ' + ', '.join(names))",
"        elif isinstance(node, ast.Delete):",
"            names = []",
"            for t in node.targets:",
"                names.extend(self._names(t))",
"            self._exec_stmt(node, ns)",
"            self._emit(node.lineno, 'other', '删除 ' + ', '.join(names) if names else '已删除')",
"        elif isinstance(node, (ast.Break, ast.Continue)):",
"            self._emit(node.lineno, 'other', '跳出循环' if isinstance(node, ast.Break) else '进入下一轮')",
"            self._exec_stmt(node, ns)",
"        elif isinstance(node, ast.Return):",
"            self._exec_stmt(node, ns)",
"        else:",
"            self._exec_stmt(node, ns)",
"            self._emit(node.lineno, 'other', '已执行')",
"",
"    # ---------- 解析（容忍没写完的代码） ----------",
"    def _parse_prefix(self, src):",
"        try:",
"            return ast.parse(src, filename=_CELL, mode='exec'), None, False",
"        except SyntaxError as exc:",
"            if not _looks_unfinished(src, exc):",
"                raise",
"            msg = getattr(exc, 'msg', '') or str(exc)",
"        lines = src.split(chr(10))",
"        cut = len(lines)",
"        while cut > 0:",
"            cut -= 1",
"            prefix = chr(10).join(lines[:cut])",
"            if not prefix.strip():",
"                break",
"            try:",
"                return ast.parse(prefix, filename=_CELL, mode='exec'), msg, False",
"            except SyntaxError as exc2:",
"                if not _looks_unfinished(prefix, exc2):",
"                    break",
"        return ast.parse('', filename=_CELL, mode='exec'), msg, True",
"",
"    def _repair_blocks(self, src):",
"        \"\"\"给还没写内容的 if/for/while 等代码块补一行 pass，这样块头（例如 if 条件）也能被预览。",
"        返回 (修补后的代码, 行号映射 patched->original, 是否修补过)。\"\"\"",
"        lines = src.split(chr(10))",
"        origin = list(range(1, len(lines) + 1))",
"        repaired = False",
"        for _ in range(30):",
"            text = chr(10).join(lines)",
"            try:",
"                ast.parse(text, filename=_CELL, mode='exec')",
"                return text, origin, repaired",
"            except SyntaxError as exc:",
"                msg = getattr(exc, 'msg', '') or str(exc)",
"                if 'expected an indented block' not in msg:",
"                    return None, None, False",
"                ln = exc.lineno or 1",
"                if ln < 1 or ln > len(lines):",
"                    return None, None, False",
"                head = lines[ln - 1]",
"                indent = head[:len(head) - len(head.lstrip())]",
"                lines.insert(ln, indent + '    pass')",
"                origin.insert(ln, None)",
"                repaired = True",
"        return None, None, False",
"",
"    def _frame(self, ci, cell, node, snap, frames, label, loop):",
"        after = snap()",
"        prev = frames[-1]['vars'] if frames else {}",
"        changes = []",
"        for name, d in after.items():",
"            if name not in prev:",
"                changes.append({'name': name, 'kind': 'new', 'before': None, 'after': d['value']})",
"            elif prev[name]['value'] != d['value'] or prev[name]['type'] != d['type']:",
"                changes.append({'name': name, 'kind': 'changed', 'before': prev[name]['value'], 'after': d['value']})",
"        for name in prev:",
"            if name not in after:",
"                changes.append({'name': name, 'kind': 'removed', 'before': prev[name]['value'], 'after': None})",
"        if label is None:",
"            try:",
"                label = ast.unparse(node)",
"            except Exception:",
"                label = ''",
"        return {",
"            'cell': ci,",
"            'cellId': cell.get('id'),",
"            'line': getattr(node, 'lineno', None),",
"            'endLine': getattr(node, 'end_lineno', None),",
"            'code': label if len(label) <= 200 else label[:197] + '...',",
"            'vars': after,",
"            'changes': changes,",
"            'loop': loop,",
"        }",
"",
"    def preview(self, payload):",
"        data = json.loads(payload)",
"        cells = data.get('cells', [])",
"        committed = set(data.get('committed', []))",
"        setup = data.get('setup', '')",
"        exprs = data.get('exprs', [])",
"        only_cells = set(data.get('onlyCells', []))",
"        step_out = None",
"        ns = {'__name__': '__main__'}",
"        if setup:",
"            exec(setup, ns)",
"        out = io.StringIO()",
"        old = sys.stdout",
"        sys.stdout = out",
"        self.out = out",
"        self.lines = {}",
"        self.depth = 0",
"        self.iter_stack = []",
"        frames = []",
"        status = 'ok'",
"        message = None",
"        stop_cell = None",
"        block_pending = None",
"        counter = [0]",
"",
"        def snap():",
"            return {d['name']: d for d in _describe(ns)}",
"",
"        try:",
"            for ci, cell in enumerate(cells):",
"                src = cell.get('source', '')",
"                if not src.strip():",
"                    continue",
"                self.ci = ci",
"                self.cell = cell",
"                if step_out is None and cell.get('id') in only_cells:",
"                    step_out = len(out.getvalue())",
"                mapping = None",
"                partial = None",
"                try:",
"                    tree = ast.parse(src, filename=_CELL, mode='exec')",
"                    self.src_lines = src.split(chr(10))",
"                except SyntaxError:",
"                    fixed, origin, repaired = self._repair_blocks(src)",
"                    tree = None",
"                    if fixed is not None and repaired:",
"                        tree = ast.parse(fixed, filename=_CELL, mode='exec')",
"                        mapping = origin",
"                        self.src_lines = fixed.split(chr(10))",
"                        for nd in ast.walk(tree):",
"                            if isinstance(nd, ast.Pass) and getattr(nd, 'lineno', None) and origin[nd.lineno - 1] is None:",
"                                nd._pv_synth = True",
"                        block_pending = {'cell': ci, 'line': None}",
"                    if tree is None:",
"                        try:",
"                            try:",
"                                tree, partial, nothing = self._parse_prefix(src)",
"                            except SyntaxError as exc:",
"                                status = 'syntax'",
"                                message = getattr(exc, 'msg', '') or str(exc)",
"                                stop_cell = {'cell': ci, 'line': exc.lineno, 'committed': cell.get('id') in committed}",
"                                break",
"                            self.src_lines = src.split(chr(10))",
"                            if nothing:",
"                                partial = partial or 'incomplete'",
"                        except SyntaxError as exc:",
"                            status = 'incomplete' if _looks_unfinished(src, exc) else 'syntax'",
"                            message = (getattr(exc, 'msg', '') or str(exc))",
"                            stop_cell = {'cell': ci, 'line': exc.lineno, 'committed': cell.get('id') in committed}",
"                            break",
"                nodes = list(tree.body)",
"                idx = 0",
"                while idx < len(nodes):",
"                    node = nodes[idx]",
"                    idx += 1",
"                    if getattr(node, '_pv_synth', False):",
"                        continue",
"                    self.err_line = None",
"                    try:",
"                        self._run_node(node, ns, counter)",
"                        frames.append(self._frame(ci, cell, node, snap, frames, None, isinstance(node, (ast.For, ast.While))))",
"                    except _Incomplete:",
"                        raise",
"                    except BaseException as exc:",
"                        status = 'error'",
"                        message = type(exc).__name__ + ': ' + str(exc)",
"                        ln = self.err_line or getattr(node, 'lineno', None)",
"                        tb_line = None",
"                        if self.err_line is None and not isinstance(exc, SyntaxError):",
"                            for f in traceback.extract_tb(exc.__traceback__):",
"                                if f.filename == _CELL:",
"                                    tb_line = f.lineno",
"                        if tb_line:",
"                            ln = tb_line",
"                        if isinstance(exc, SyntaxError) and exc.lineno:",
"                            ln = exc.lineno",
"                        if mapping and ln and 1 <= ln <= len(mapping):",
"                            ln = mapping[ln - 1] or ln",
"                        etype = type(exc).__name__",
"                        stop_cell = {'cell': ci, 'line': ln, 'committed': cell.get('id') in committed, 'type': etype, 'detail': str(exc)[:200]}",
"                        if ln:",
"                            self._emit(ln, 'error', etype)",
"                        break",
"                    if len(frames) > 400:",
"                        status = 'error'",
"                        message = '语句太多，预览只显示前面一部分'",
"                        break",
"                if partial is not None:",
"                    status = 'incomplete'",
"                    message = partial",
"                    stop_cell = {'cell': ci, 'line': None, 'committed': cell.get('id') in committed}",
"                    break",
"                if status != 'ok':",
"                    break",
"                if mapping:",
"                    # 修补过的代码：把行号换回原始行号",
"                    fixed_lines = {}",
"                    for (c, ln), evs in self.lines.items():",
"                        if c == ci and 1 <= ln <= len(mapping):",
"                            o = mapping[ln - 1]",
"                            if o is None:",
"                                continue",
"                            fixed_lines[(c, o)] = evs",
"                        else:",
"                            fixed_lines[(c, ln)] = evs",
"                    self.lines = fixed_lines",
"                    for f in frames:",
"                        if f['cell'] == ci and f['line'] and 1 <= f['line'] <= len(mapping):",
"                            f['line'] = mapping[f['line'] - 1] or f['line']",
"        finally:",
"            sys.stdout = old",
"        final = list(snap().values())",
"        for f in frames:",
"            f['vars'] = list(f['vars'].values())",
"        stations = ns.get('stations')",
"        step_stdout = out.getvalue()[step_out:] if step_out is not None else ('' if only_cells else out.getvalue())",
"        check_results = []",
"        for e in exprs:",
"            try:",
"                check_results.append(bool(eval(e, ns)))",
"            except Exception:",
"                check_results.append(False)",
"        line_out = []",
"        ids = [c.get('id') for c in cells]",
"        for (c, ln), evs in sorted(self.lines.items()):",
"            line_out.append({'cell': c, 'cellId': ids[c] if c < len(ids) else None, 'line': ln, 'events': evs})",
"        return json.dumps({",
"            'status': status,",
"            'message': message,",
"            'stop': stop_cell,",
"            'vars': final,",
"            'frames': frames,",
"            'stdout': out.getvalue()[:4000],",
"            'hasStations': isinstance(stations, list),",
"            'lines': line_out,",
"            'blockPending': block_pending,",
"            'checks': check_results,",
"            'stepStdout': step_stdout,",
"        }, ensure_ascii=False)",
"",
"_pv = _PreviewKernel()",
].join('\n');

export class PythonKernel {
  status: KernelStatus = 'idle';
  source: KernelSource | null = null;
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, Pending>();
  private loading: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  runTimeoutMs = 8000;
  loadTimeoutMs = 90000;
  /** Sources tried while loading, for diagnostics. */
  attempts: string[] = [];

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private setStatus(status: KernelStatus) {
    this.status = status;
    this.listeners.forEach(fn => fn());
  }

  /** Returns the directory of the self-hosted Pyodide files when they are actually served. */
  private async localIndex(): Promise<string | null> {
    const url = new URL(assetUrl('pyodide/pyodide.mjs'), window.location.href).href;
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const type = res.headers.get('content-type') ?? '';
      if (res.ok && !type.includes('text/html')) return url.slice(0, url.lastIndexOf('/') + 1);
    } catch {
      /* fall through to CDN */
    }
    return null;
  }

  private spawn(indexURL: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./python-notebook.worker.ts', import.meta.url), { type: 'module' });
      this.worker = worker;
      const timer = window.setTimeout(() => {
        worker.terminate();
        reject(new KernelLoadError('加载超时'));
      }, this.loadTimeoutMs);
      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data;
        if (msg.type === 'ready') {
          window.clearTimeout(timer);
          resolve();
        } else if (msg.type === 'load-error') {
          window.clearTimeout(timer);
          worker.terminate();
          reject(new KernelLoadError(msg.message));
        } else if (msg.type === 'result' || msg.type === 'run-error') {
          const p = this.pending.get(msg.id);
          if (!p) return;
          this.pending.delete(msg.id);
          window.clearTimeout(p.timer);
          if (msg.type === 'result') p.resolve(msg.payload);
          else p.reject(new Error(msg.message));
        }
      };
      worker.onerror = (event) => {
        window.clearTimeout(timer);
        reject(new KernelLoadError(event.message || 'Worker 出错'));
      };
      worker.postMessage({ type: 'init', indexURL, runner: RUNNER });
    });
  }

  load(): Promise<void> {
    if (this.status === 'ready') return Promise.resolve();
    if (this.loading) return this.loading;
    this.setStatus('loading');
    this.loading = (async () => {
      const errors: string[] = [];
      this.attempts = [];
      const local = await this.localIndex();
      const candidates: { source: KernelSource; url: string }[] = [];
      if (local) candidates.push({ source: 'local', url: local });
      else errors.push('本地：站点内没有找到 Python 运行文件');
      candidates.push({ source: 'cdn', url: PYODIDE_CDN });
      for (const c of candidates) {
        this.attempts.push(c.source);
        try {
          await this.spawn(c.url);
          this.source = c.source;
          this.setStatus('ready');
          return;
        } catch (err) {
          errors.push((c.source === 'local' ? '本地' : 'CDN') + '：' + (err instanceof Error ? err.message : String(err)));
          this.worker = null;
        }
      }
      this.setStatus('error');
      throw new KernelLoadError(errors.join('；'));
    })().finally(() => { this.loading = null; });
    return this.loading;
  }

  private request(message: Record<string, unknown>, timeoutMs = this.runTimeoutMs): Promise<unknown> {
    const worker = this.worker;
    if (!worker || this.status !== 'ready') return Promise.reject(new KernelLoadError('Python 内核尚未就绪'));
    const id = ++this.seq;
    return new Promise<unknown>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        this.restart().then(
          () => reject(new KernelTimeout('运行超过 ' + timeoutMs / 1000 + ' 秒，已中断并重启内核（可能写了死循环）。所有变量已清空。')),
          () => reject(new KernelTimeout('运行超时，内核重启失败，请刷新页面。')),
        );
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      worker.postMessage({ ...message, id });
    });
  }

  async run(code: string, setup = ''): Promise<RunResult> {
    return (await this.request({ type: 'run', code, setup })) as RunResult;
  }

  previewTimeoutMs = 2500;

  /**
   * 实时预览：在独立的预览内核里从头执行给定单元，返回逐步变量快照。
   * 超时（例如死循环）时只终止这个预览内核，不影响正式运行的内核。
   */
  async preview(req: PreviewRequest): Promise<PreviewResult> {
    const worker = this.worker;
    if (!worker || this.status !== 'ready') {
      await this.load();
    }
    const w = this.worker;
    if (!w) throw new KernelLoadError('Python 预览内核尚未就绪');
    const id = ++this.seq;
    return new Promise<PreviewResult>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        w.terminate();
        if (this.worker === w) {
          this.worker = null;
          this.status = 'idle';
        }
        reject(new PreviewTimeout('预览超时'));
      }, this.previewTimeoutMs);
      this.pending.set(id, { resolve: v => resolve(v as PreviewResult), reject, timer });
      w.postMessage({ type: 'preview', id, payload: JSON.stringify(req) });
    });
  }

  /** 加载第三方库（Pyodide 自带的包，以及可用 micropip 安装的纯 Python 包），然后运行示例代码。 */
  async runWithPackages(code: string, packages: string[], micropip: string[] = [], timeoutMs = 120000): Promise<RunResult> {
    if (!this.worker || this.status !== 'ready') await this.load();
    const worker = this.worker;
    if (!worker) throw new KernelLoadError('Python 内核尚未就绪');
    const id = ++this.seq;
    await new Promise<unknown>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('加载库超时'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      worker.postMessage({ type: 'load-packages', id, packages, micropip });
    });
    // 第一次导入较大的库（如 libpysal）可能超过普通运行的 8 秒限制，这里放宽到 60 秒
    return (await this.request({ type: 'run', code, setup: '' }, 60000)) as RunResult;
  }

  async check(expr: string): Promise<boolean> {
    const res = (await this.request({ type: 'check', expr })) as { value: boolean };
    return Boolean(res.value);
  }

  /** Terminates the current interpreter and starts a fresh one (variables cleared). */
  async restart(): Promise<void> {
    this.worker?.terminate();
    this.worker = null;
    for (const p of this.pending.values()) {
      window.clearTimeout(p.timer);
      p.reject(new Error('内核已重启'));
    }
    this.pending.clear();
    this.status = 'idle';
    await this.load();
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    for (const p of this.pending.values()) window.clearTimeout(p.timer);
    this.pending.clear();
    this.status = 'idle';
  }
}
