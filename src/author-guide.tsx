import { RIVERSIDE_EXERCISE, RIVERSIDE_GUIDE, RIVERSIDE_GUIDE_INTRO, type GuideBlock } from './author-exercise';

function Block({ block }: { block: GuideBlock }) {
  if (block.kind === 'paragraph') return <p>{block.text}</p>;
  if (block.kind === 'steps') return <ol className="guide-steps">{block.items.map((item, index) => <li key={index}>{item}</li>)}</ol>;
  if (block.kind === 'fields') {
    return <table className="guide-table"><tbody>
      {block.rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}
    </tbody></table>;
  }
  if (block.kind === 'note') return <p className="guide-note">{block.text}</p>;
  if (block.kind === 'sql') return <pre className="guide-sql"><code>{block.text}</code></pre>;
  if (block.kind === 'expected') return <p className="guide-expected"><b>预期画面：</b>{block.text}</p>;
  return <ul className="guide-checklist">{block.items.map((item, index) => <li key={index}>{item}</li>)}</ul>;
}

/** 第一步里的独立下载入口：纯链接，不触碰草稿和存储。 */
export function ExerciseDownloads() {
  return <details className="exercise-downloads">
    <summary>用另一组数据练习创建课程</summary>
    <div className="exercise-body">
      <p><b>{RIVERSIDE_EXERCISE.title}</b> · {RIVERSIDE_EXERCISE.summary}</p>
      <p className="small-note">{RIVERSIDE_EXERCISE.note}</p>
      <p>{RIVERSIDE_EXERCISE.uploadInstruction}</p>
      <ol className="download-list">
        {RIVERSIDE_EXERCISE.files.map((file) => <li key={file.key} value={file.order}>
          <a className="button compact" href={file.href} download={file.filename}>{file.label}</a>
          <span className="small-note">{file.filename} · {file.geometry} · {file.count} 个{file.geometryLabel}</span>
        </li>)}
      </ol>
      <p className="small-note">{RIVERSIDE_EXERCISE.goal}</p>
    </div>
  </details>;
}

/** 四步编辑流程顶部的制作指南：只读、跟随当前步骤、默认收起。 */
export function AuthorGuide({ step }: { step: number }) {
  const index = Math.min(Math.max(step, 0), RIVERSIDE_GUIDE.length - 1);
  const guide = RIVERSIDE_GUIDE[index];
  return <details className="author-guide">
    <summary>滨河公园课程制作指南（当前：第 {index + 1} 步 · {guide.label}）</summary>
    <div className="guide-body">
      <p className="small-note">{RIVERSIDE_GUIDE_INTRO}</p>
      <p>{guide.intro}</p>
      {guide.sections.map((section) => <section key={section.title} className="guide-section">
        <h3>{section.title}</h3>
        {section.blocks.map((block, position) => <Block key={position} block={block} />)}
      </section>)}
    </div>
  </details>;
}
