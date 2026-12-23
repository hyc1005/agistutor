import { useMemo, useState } from 'react';
import './styles/gis-python-libraries.css';
import { PythonKernel } from './python-kernel';
import { GIS_LIBRARIES, type GisLibrary } from './gis-python-libraries';

type TryState = { status: 'idle' | 'loading' | 'ok' | 'fail'; text: string; ms?: number };

function supportLabel(lib: GisLibrary): { text: string; cls: string } {
  if (lib.browser.kind === 'no') return { text: '浏览器里不能运行', cls: 'is-no' };
  if (lib.tryCode) return { text: '浏览器里可以运行（已实测）', cls: 'is-yes' };
  return { text: '浏览器里可以加载（已实测）', cls: 'is-yes' };
}

function supportDetail(lib: GisLibrary): string {
  if (lib.browser.kind === 'no') return lib.browser.reason;
  if (lib.browser.kind === 'micropip') return '这是纯 Python 包，本站已附带它的安装文件，点「试一试」时会从本站加载并安装，之后才能 import。';
  return 'Pyodide（本页 notebook 使用的浏览器 Python）提供这个库，本站已附带它的文件，第一次使用时需要加载，可能要等几秒。';
}

export function GisPythonLibraries() {
  const kernel = useMemo(() => new PythonKernel(), []);
  const [tries, setTries] = useState<Record<string, TryState>>({});
  const groups = ['基础工具', '矢量数据', '栅格数据', '坐标与投影', '地图与可视化', '空间分析'] as const;

  const runTry = async (lib: GisLibrary) => {
    if (!lib.tryCode || lib.browser.kind === 'no') return;
    setTries(prev => ({ ...prev, [lib.id]: { status: 'loading', text: '正在加载 ' + lib.name + '…第一次加载可能要等几秒。' } }));
    const t0 = performance.now();
    try {
      const res = await kernel.runWithPackages(
        lib.tryCode,
        lib.browser.kind === 'pyodide' ? lib.browser.packages : [],
        lib.browser.kind === 'micropip' ? lib.browser.packages : [],
      );
      const ms = Math.round(performance.now() - t0);
      if (res.error) {
        const raw = res.error ?? '';
        const last = raw.trim().split('\n').pop() ?? '';
        const text = /ModuleNotFoundError|No module named/.test(raw)
          ? '没能加载 ' + lib.name + ' 的库文件，所以示例无法运行。请刷新页面后重试；如果一直这样，可能是库文件没有下载成功（网络或代理无法访问下载地址）。'
          : raw.includes('Traceback') || raw.includes('Error')
          ? '库已经加载，但示例运行出错了：' + last
          : raw;
        setTries(prev => ({ ...prev, [lib.id]: { status: 'fail', text, ms } }));
      }
      else setTries(prev => ({ ...prev, [lib.id]: { status: 'ok', text: (res.stdout + (res.result ? '\n' + res.result : '')).trim() || '（没有输出）', ms } }));
    } catch (err) {
      setTries(prev => ({ ...prev, [lib.id]: { status: 'fail', text: '没能加载或运行：' + (err instanceof Error ? err.message : String(err)) } }));
    }
  };

  return (
    <section className="earth-module-card gl-shell" aria-labelledby="gis-libs-heading" id="gis-python-libraries">
      <div className="gl-head">
        <span className="earth-step-badge">04 · GIS Python 库简介</span>
        <h2 id="gis-libs-heading">学完基础之后：GIS 里常用的 Python 库</h2>
        <p>
          上面学会的变量、条件和循环，是所有 Python 程序的基础。做 GIS 时，人们通常不会从零写所有功能，而是借助别人写好的“库”：
          先用 <code>import</code> 把库引进来，再调用它提供的功能。下面按用途介绍常见的库。每个库都写了它解决什么问题，并附一小段示例代码。
        </p>
        <p className="gl-note">
          标有“浏览器里可以运行”的库，已经在本页 notebook 使用的浏览器 Python（Pyodide）里实际加载并运行过；带“试一试”按钮的可以直接在这里运行示例。
          标有“浏览器里不能运行”的库需要在自己电脑上安装 Python 或相应软件后使用。
        </p>
      </div>
      {groups.map(group => {
        const libs = GIS_LIBRARIES.filter(l => l.group === group);
        if (!libs.length) return null;
        return (
          <div key={group} className="gl-group">
            <h3>{group}</h3>
            <div className="gl-grid">
              {libs.map(lib => {
                const label = supportLabel(lib);
                const t = tries[lib.id];
                return (
                  <article key={lib.id} className="gl-card" data-lib={lib.id}>
                    <div className="gl-card-head">
                      <h4><code>{lib.name}</code><span>{lib.zh}</span></h4>
                      <span className={'gl-badge ' + label.cls}>{label.text}</span>
                    </div>
                    <p className="gl-problem">{lib.problem}</p>
                    <pre className="gl-code"><code>{lib.example}</code></pre>
                    <p className="gl-support">{supportDetail(lib)}</p>
                    {lib.tryCode && (
                      <div className="gl-try">
                        <button type="button" className="button compact" onClick={() => runTry(lib)} disabled={t?.status === 'loading'}>
                          {t?.status === 'loading' ? '正在运行…' : '▶ 试一试：在浏览器里运行'}
                        </button>
                        {t && t.status !== 'idle' && (
                          <pre className={'gl-try-out is-' + t.status} aria-live="polite">{t.text}{t.ms !== undefined && t.status === 'ok' ? '\n（用时 ' + (t.ms / 1000).toFixed(1) + ' 秒）' : ''}</pre>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
}
