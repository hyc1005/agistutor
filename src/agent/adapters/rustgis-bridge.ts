export interface RustGisResultMessage {
  rustgis: 'result';
  id: string | number | null;
  ok: boolean;
  value?: unknown;
  error?: string;
}

export interface RawProjectSnapshot {
  format?: number;
  name?: string;
  active_map?: number;
  maps?: Array<{
    name?: string;
    projection?: unknown;
    basemap?: unknown;
    paper?: number[];
    camera?: unknown;
    layers?: Array<{
      id?: number;
      name?: string;
      visible?: boolean;
      transparency?: number;
      selection?: number[];
      renderer?: unknown;
      labels?: unknown;
      dataset?: {
        geometry_type?: string;
        fields?: Array<{ name?: string; ty?: string }>;
        features?: unknown[];
      };
    }>;
  }>;
  layouts?: Array<{
    id?: number;
    name?: string;
    elements?: unknown[];
  }>;
}

export type BridgeStatus = 'loading' | 'ready' | 'error';

export type EngineCapability = 'unknown' | 'route-b-full' | 'ui-only';

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: number;
}

/**
 * Same-origin `postMessage` bridge to the embedded `rustgis-web` iframe.
 * Supports `{ rustgis: 'run' }`, `{ rustgis: 'project' }`, and capability probing.
 */
export class RustGisBridge {
  private iframe: HTMLIFrameElement | null = null;
  private pending = new Map<string, PendingCall>();
  private reqSeq = 0;
  private confirmed = false;
  private revision = 0;
  private epoch = 0;
  private readonly cancelled = new Set<() => void>();
  private latestProjectText = '';
  private latestProject: RawProjectSnapshot | null = null;
  private statusListeners = new Set<(status: BridgeStatus) => void>();
  private projectListeners = new Set<(project: RawProjectSnapshot | null, raw: string) => void>();
  private capabilityListeners = new Set<(cap: EngineCapability) => void>();

  public status: BridgeStatus = 'loading';
  public capability: EngineCapability = 'unknown';

  private onMessageBound = (event: MessageEvent) => this.handleMessage(event);

  attach(iframe: HTMLIFrameElement): () => void {
    this.epoch++;
    this.iframe = iframe;
    this.status = 'loading';
    this.capability = 'unknown';
    window.addEventListener('message', this.onMessageBound);
    return () => {
      window.removeEventListener('message', this.onMessageBound);
      this.rejectAll(new Error('RustGIS bridge detached'));
      this.cancelWaiters();
      this.iframe = null;
      this.status = 'loading';
      this.confirmed=false;
      this.latestProject=null;
      this.latestProjectText='';
    };
  }

  onStatusChange(fn: (status: BridgeStatus) => void): () => void {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  onProjectChange(fn: (project: RawProjectSnapshot | null, raw: string) => void): () => void {
    this.projectListeners.add(fn);
    return () => this.projectListeners.delete(fn);
  }

  onCapabilityChange(fn: (cap: EngineCapability) => void): () => void {
    this.capabilityListeners.add(fn);
    return () => this.capabilityListeners.delete(fn);
  }

  private cancelWaiters() {
    for (const cancel of this.cancelled) cancel();
  }

  waitForProject(matches:(project:RawProjectSnapshot)=>boolean, signal?:AbortSignal, timeout=3500):Promise<void> {
    return new Promise((resolve,reject)=>{
      const cancel = () => finish(new Error('工程已切换或操作已停止'));
      const finish = (error?:Error) => {
        clearTimeout(timer);
        off();
        this.cancelled.delete(cancel);
        signal?.removeEventListener('abort',cancel);
        if (error) reject(error);
        else resolve();
      };
      const check = (project:RawProjectSnapshot|null) => {
        try { if(this.confirmed && project && matches(project)) finish(); }
        catch { finish(new Error('无法核对工程快照')); }
      };
      const off = this.onProjectChange(check);
      const timer = setTimeout(()=>finish(new Error('工程状态确认超时，请核对画布')),timeout);
      this.cancelled.add(cancel);
      if (signal?.aborted) return cancel();
      signal?.addEventListener('abort',cancel,{once:true});
      check(this.latestProject);
    });
  }

  frameSize() {
    return this.iframe ? {width:this.iframe.clientWidth,height:this.iframe.clientHeight} : undefined;
  }

  getProjectSnapshot() {
    return { project: this.latestProject, raw: this.latestProjectText, revision:this.revision, epoch:this.epoch, confirmed:this.confirmed };
  }

  postRaw(message: Record<string, unknown>): void {
    const target = this.iframe?.contentWindow;
    if (!target) throw new Error('RustGIS iframe 尚未就绪');
    target.postMessage(message, location.origin);
  }

  sendProjectText(text: string): void {
    this.cancelWaiters();
    this.rejectAll(new Error('工程已切换'));
    this.epoch++;
    // Import has no acknowledgement echo. Keep it available for display/export,
    // but only an engine-originated project notification can confirm a write.
    const project=JSON.parse(text) as RawProjectSnapshot;
    this.postRaw({ rustgis: 'project', text });
    this.confirmed=false;
    this.latestProject=project;
    this.latestProjectText=text;
    this.projectListeners.forEach(fn=>fn(project,text));
  }

  runCommand(command: string, params: Record<string, unknown> = {}, timeoutMs = 15000): Promise<unknown> {
    if (!this.iframe?.contentWindow) {
      return Promise.reject(new Error('RustGIS 工作台尚未加载完成'));
    }
    const id = `studio_${++this.reqSeq}`;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`命令 ${command} 执行超时（>${timeoutMs}ms）`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.postRaw({ rustgis: 'run', id, command, params });
      } catch (err) {
        window.clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  async probeCapability(): Promise<EngineCapability> {
    try {
      await this.runCommand('map.projections', {}, 5000);
      this.setCapability('route-b-full');
      return 'route-b-full';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("only the app's own commands (ui.*)")) {
        this.setCapability('ui-only');
        return 'ui-only';
      }
      return this.capability;
    }
  }

  private setStatus(next: BridgeStatus) {
    if (this.status === next) return;
    this.status = next;
    this.statusListeners.forEach((fn) => fn(next));
  }

  private setCapability(next: EngineCapability) {
    if (this.capability === next) return;
    this.capability = next;
    this.capabilityListeners.forEach((fn) => fn(next));
  }

  private rejectAll(err: Error) {
    for (const [, p] of this.pending) {
      window.clearTimeout(p.timer);
      p.reject(err);
    }
    this.pending.clear();
  }

  private handleMessage(event: MessageEvent) {
    if (event.origin !== location.origin || event.source !== this.iframe?.contentWindow) {
      return;
    }
    const data = event.data as Record<string, unknown> | null;
    if (!data || typeof data.rustgis !== 'string') return;

    if (data.rustgis === 'loading') {
      this.setStatus('loading');
      return;
    }
    if (data.rustgis === 'loadError') {
      this.setStatus('error');
      return;
    }
    if (data.rustgis === 'ready') {
      this.setStatus('ready');
      void this.probeCapability();
      return;
    }
    if (data.rustgis === 'project' && typeof data.text === 'string') {
      this.revision++;
      this.confirmed=true;
      this.latestProjectText = data.text;
      try {
        this.latestProject = JSON.parse(data.text) as RawProjectSnapshot;
      } catch {
        this.latestProject = null;
        this.confirmed=false;
      }
      this.projectListeners.forEach((fn) => fn(this.latestProject, this.latestProjectText));
      return;
    }
    if (data.rustgis === 'result' && typeof data.id === 'string') {
      const entry = this.pending.get(data.id);
      if (!entry) return;
      this.pending.delete(data.id);
      window.clearTimeout(entry.timer);
      if (data.ok === true) {
        entry.resolve(data.value ?? null);
      } else {
        entry.reject(new Error(typeof data.error === 'string' ? data.error : 'RustGIS command failed'));
      }
    }
  }
}
