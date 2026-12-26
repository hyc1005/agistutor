export interface RustGisResultMessage {
  rustgis: 'result';
  id: string | number | null;
  ok: boolean;
  value?: unknown;
  error?: string;
}

export interface RawRasterStyle {
  renderer?: Record<string, unknown>;
  stretch?: Record<string, unknown> | string;
  dra?: boolean;
  resampling?: string;
  brightness?: number;
  contrast?: number;
  gamma?: number;
  rotation?: number;
}

export interface RawRasterLayerData {
  path?: string | null;
  scaled?: boolean;
  file_name?: string;
  /** Raw embedded raster bytes (base64). NEVER serialize into LLM context or diagnostics. */
  embedded?: unknown;
  style?: RawRasterStyle;
}

export interface RawGpToolParam {
  name: string;
  label: string;
  kind: string;
  required: boolean;
}

export interface RawGpToolSpec {
  id: string;
  name: string;
  toolbox: string;
  summary: string;
  params: RawGpToolParam[];
}

export interface EngineCapabilities {
  gp: boolean;
  raster: boolean;
  analysis: boolean;
  geolibre: boolean;
}

export interface RasterLayerMeta {
  width?: number;
  height?: number;
  bands?: number;
  rgb?: unknown;
}

export interface RawProjectSnapshot {
  format?: number;
  name?: string;
  active_map?: number;
  gp_env?: Record<string, unknown>;
  gp_history?: unknown[];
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
      blend?: string;
      selection?: number[];
      renderer?: unknown;
      labels?: unknown;
      raster?: RawRasterLayerData | null;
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

export interface LocalExportArtifact {
  id: string;
  fileName: string;
  format: 'png' | 'svg' | 'pdf';
  sizeBytes: number;
  url: string;
  createdAt: number;
}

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
  private readonly instanceId = Math.random().toString(36).slice(2, 6);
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
  private exportListeners = new Set<(artifact: LocalExportArtifact) => void>();
  private detachExportObserver: (() => void) | null = null;

  public status: BridgeStatus = 'loading';
  public capability: EngineCapability = 'unknown';

  private onMessageBound = (event: MessageEvent) => this.handleMessage(event);

  attach(iframe: HTMLIFrameElement): () => void {
    this.epoch++;
    this.projectionIds=[];
    this.gpTools = [];
    this.gpLimits = null;
    this.rasterMeta.clear();
    this.capabilities = { gp: false, raster: false, analysis: false, geolibre: false };
    this.iframe = iframe;
    this.status = 'loading';
    this.capability = 'unknown';
    window.addEventListener('message', this.onMessageBound);
    return () => {
      this.detachExportObserver?.();
      this.detachExportObserver = null;
      window.removeEventListener('message', this.onMessageBound);
      this.rejectAll(new Error('RustGIS bridge detached'));
      this.cancelWaiters();
      this.iframe = null;
      this.status = 'loading';
      this.confirmed=false;
      this.latestProject=null;
      this.latestProjectText='';
      this.gpTools = [];
      this.gpLimits = null;
      this.rasterMeta.clear();
      this.capabilities = { gp: false, raster: false, analysis: false, geolibre: false };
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

  onLocalExport(fn: (artifact: LocalExportArtifact) => void): () => void {
    this.exportListeners.add(fn);
    return () => this.exportListeners.delete(fn);
  }

  // Mirror user-triggered or agent-triggered map exports locally in browser memory
  // without interfering with normal browser downloads or internal review previews.
  private installExportObserver() {
    this.detachExportObserver?.();
    this.detachExportObserver = null;
    const win = this.iframe?.contentWindow as (Window & typeof globalThis) | null;
    if (!win) return;
    try {
      const proto = win.HTMLAnchorElement.prototype;
      const original = proto.click;
      const own = Object.getOwnPropertyDescriptor(proto, 'click');
      const listeners = this.exportListeners;
      proto.click = function () {
        const name = typeof this.download === 'string' ? this.download.trim() : '';
        const href = typeof this.href === 'string' ? this.href : '';
        const match = !name.startsWith('review_') ? /\.(png|svg|pdf)$/i.exec(name) : null;
        if (match && href.startsWith('blob:' + location.origin + '/') && listeners.size > 0) {
          const format = match[1].toLowerCase() as 'png' | 'svg' | 'pdf';
          void fetch(href)
            .then((r) => r.blob())
            .then((blob) => {
              const url = URL.createObjectURL(blob);
              const artifact: LocalExportArtifact = {
                id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                fileName: name,
                format,
                sizeBytes: blob.size,
                url,
                createdAt: Date.now(),
              };
              listeners.forEach((fn) => fn(artifact));
            })
            .catch(() => {});
        }
        return original.call(this);
      };
      this.detachExportObserver = () => {
        try {
          if (own) Object.defineProperty(proto, 'click', own);
          else Reflect.deleteProperty(proto, 'click');
        } catch {
          /* iframe already navigated or unloaded */
        }
      };
    } catch {
      /* cross-origin or restricted realm */
    }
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
    this.rasterMeta.clear();
    // Import has no acknowledgement echo. Keep it available for display/export,
    // but only an engine-originated project notification can confirm a write.
    const project=JSON.parse(text) as RawProjectSnapshot;
    this.postRaw({ rustgis: 'project', text });
    this.confirmed=false;
    this.latestProject=project;
    this.latestProjectText=text;
    this.projectListeners.forEach(fn=>fn(project,text));
  }

  runCommand(command: string, params: Record<string, unknown> = {}, timeoutMs?: number): Promise<unknown> {
    if (!this.iframe?.contentWindow) {
      return Promise.reject(new Error('RustGIS 工作台尚未加载完成'));
    }
    const effectiveTimeout =
      timeoutMs ??
      (command === 'gp.run' || command === 'gp.batch' || command === 'layer.addDataBytes'
        ? 60000
        : 15000);
    const id = `studio_${this.instanceId}_${++this.reqSeq}`;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`命令 ${command} 执行超时（>${effectiveTimeout}ms）`));
      }, effectiveTimeout);
      const recordAndResolve = (value: unknown) => {
        if (
          (command === 'layer.addDataBytes' || command === 'layer.addDataText') &&
          value &&
          typeof value === 'object'
        ) {
          const v = value as { layer?: unknown; width?: unknown; height?: unknown; bands?: unknown; rgb?: unknown };
          if (typeof v.layer === 'number' && typeof v.width === 'number' && typeof v.height === 'number') {
            this.rasterMeta.set(v.layer, {
              width: v.width,
              height: v.height,
              bands: typeof v.bands === 'number' ? v.bands : undefined,
              rgb: v.rgb,
            });
          }
        }
        resolve(value);
      };
      this.pending.set(id, { resolve: recordAndResolve, reject, timer });
      try {
        this.postRaw({ rustgis: 'run', id, command, params });
      } catch (err) {
        window.clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  private previewQueue: Promise<unknown> = Promise.resolve();

  // The WASM exporter clicks a detached anchor. Consume only our nonce-named
  // PNG in the engine realm, forwarding regular user downloads unchanged.
  preview(run:(path:string)=>Promise<unknown>): Promise<string> {
    const task = this.previewQueue.then(() => this.capturePreview(run));
    this.previewQueue = task.catch(() => {});
    return task;
  }

  private async capturePreview(run:(path:string)=>Promise<unknown>){
    const win=this.iframe?.contentWindow as (Window & typeof globalThis)|null;
    if(!win)throw Error('画布未就绪');
    const path='review_'+crypto.randomUUID()+'.png';
    const proto=win.HTMLAnchorElement.prototype;
    const original=proto.click;
    const own=Object.getOwnPropertyDescriptor(proto,'click');
    let image:Promise<Blob>|undefined;
    let blobHref='';
    proto.click=function(){
      if(this.download!==path||!this.href.startsWith('blob:'+location.origin+'/'))return original.call(this);
      blobHref=this.href;
      image=fetch(this.href).then(r=>r.blob());
      void image.catch(()=>{});
    };
    try{
      await run(path);
    }finally{
      if(own)Object.defineProperty(proto,'click',own);
      else Reflect.deleteProperty(proto,'click');
    }
    if(!image)throw Error('没有收到预览');
    const blob=await image;
    if(blobHref)try{win.URL.revokeObjectURL(blobHref);}catch{/* ignore */}
    const bitmap=await createImageBitmap(blob);
    const canvas=document.createElement('canvas');
    const ratio=Math.min(1,960/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.round(bitmap.width*ratio);
    canvas.height=Math.round(bitmap.height*ratio);
    const ctx=canvas.getContext('2d')!;
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    if(!pixels.some((v,i)=>Math.abs(v-pixels[i%4])>12))throw Error('预览为空');
    return canvas.toDataURL('image/png');
  }

  projectionIds:string[]=[];
  gpTools: RawGpToolSpec[] = [];
  gpLimits: Record<string, unknown> | null = null;
  capabilities: EngineCapabilities = { gp: false, raster: false, analysis: false, geolibre: false };
  rasterMeta = new Map<number, RasterLayerMeta>();

  private async probeNamespaceAllowed(command: string): Promise<boolean> {
    try {
      await this.runCommand(command, {}, 3500);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("only the app's own commands (ui.*)") || /unknown-command|unknown command/i.test(msg)) {
        return false;
      }
      // Missing parameter / no-active-layer errors prove the embed gateway allowed this namespace.
      return true;
    }
  }

  async probeCapability(): Promise<EngineCapability> {
    try {
      const presets=await this.runCommand('map.projections', {}, 5000);
      const rows=Array.isArray(presets)?presets:(presets as {projections?:unknown[]})?.projections;
      this.projectionIds=Array.isArray(rows)?rows.map(p=>p?.id).filter(id=>typeof id==='string'):[];

      this.setCapability('route-b-full');

      // Non-blocking read-only extended probes for GP manifest, GeoLibre availability, and raster/analysis gates.
      await Promise.allSettled([
        this.runCommand('gp.tools', {}, 8000).then((tools) => {
          if (Array.isArray(tools)) {
            this.gpTools = tools.filter(
              (t): t is RawGpToolSpec =>
                Boolean(t && typeof t === 'object' && typeof (t as { id?: unknown }).id === 'string'),
            );
            this.capabilities.gp = true;
          }
        }),
        this.runCommand('gp.geolibre', {}, 4000).then((geo) => {
          if (geo && typeof geo === 'object') {
            this.capabilities.geolibre = Boolean((geo as { available?: unknown }).available);
          }
        }),
        this.runCommand('gp.env', {}, 4000).then((env) => {
          if (env && typeof env === 'object') {
            const limits = (env as { limits?: unknown }).limits;
            if (limits && typeof limits === 'object') {
              this.gpLimits = limits as Record<string, unknown>;
            }
          }
        }),
        this.probeNamespaceAllowed('raster.info').then((ok) => {
          this.capabilities.raster = ok;
        }),
        this.probeNamespaceAllowed('analysis.viewshed').then((ok) => {
          this.capabilities.analysis = ok;
        }),
      ]);
      this.capabilityListeners.forEach((fn) => fn(this.capability));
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
      this.installExportObserver();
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
