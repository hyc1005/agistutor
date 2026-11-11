import * as Collapsible from '@radix-ui/react-collapsible';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  text: string;
  error: string;
  disabled: boolean;
  onChange: (text: string) => void;
  onRestore: () => void;
  onReadFile: (file: File) => void;
};

/** Advanced JSON: one structured draft, one text area, 200 ms parsing. */
export function AdvancedJson({ open, onOpenChange, text, error, disabled, onChange, onRestore, onReadFile }: Props) {
  return <Collapsible.Root className="json-panel" open={open} onOpenChange={onOpenChange}>
    <div className="json-heading">
      <Collapsible.Trigger asChild>
        <button type="button" className="text-button" aria-expanded={open}>{open ? '收起高级 JSON' : '展开高级 JSON'}</button>
      </Collapsible.Trigger>
      <label className="text-button">读取 JSON 文件<input type="file" accept=".json,application/json" hidden onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) onReadFile(file);
        event.currentTarget.value = '';
      }} /></label>
    </div>
    <Collapsible.Content>
      <p className="small-note">表单与 JSON 双向同步。JSON 无效时会保留输入并暂停表单编辑，预览仍是上次有效配置。</p>
      <textarea className="json-text" value={text} spellCheck={false} rows={16}
        readOnly={disabled} onChange={(event) => onChange(event.currentTarget.value)} aria-label="课程配置 JSON" />
      {error && <p className="feedback" role="alert">JSON 结构错误：{error}</p>}
      <button type="button" className="button compact" disabled={!error} onClick={onRestore}>恢复上次有效配置</button>
    </Collapsible.Content>
  </Collapsible.Root>;
}
