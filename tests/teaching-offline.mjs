// No external resources, model requests, or Vite hot-reload connections.
import { createServer, preview } from 'vite';

export async function offlineSite(page, browser, origin) {
  const url = new URL(origin);
  if (url.hostname !== '127.0.0.1') throw Error('Offline tests require loopback');
  const settings = {host:url.hostname,port:Number(url.port),strictPort:true,open:false};
  // Teaching contracts import source fixtures. Other regressions exercise the production build.
  const server = process.env.AGISTUTOR_OFFLINE === 'source'
    ? await (await createServer({server:{...settings, hmr:false, watch:null}})).listen()
    : await preview({preview:settings});
  browser.once('disconnected', () => void server.close());
  // Playwright serializes fulfilled bodies as base64. Deliver the 91 MB
  // RustGIS module in slices below the browser protocol message limit.
  function readModule() {
    if (!location.pathname.endsWith('/rustgis/index.html')) return;
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input),location.href);
      if (url.origin !== location.origin || !url.pathname.endsWith('.wasm')) return original(input,init);
      const chunks = [];
      for (let index = 0; ; index++) {
        url.searchParams.set('offlineSlice',String(index));
        const part = await original(url,init);
        if (!part.ok) throw Error('WASM slice unavailable');
        chunks.push(await part.arrayBuffer());
        if (part.headers.get('x-final-slice') === '1') break;
      }
      return new Response(new Blob(chunks),{headers:{'Content-Type':'application/wasm'}});
    };
  }
  const modules = new Map();
  await page.routeWebSocket('**/*', socket => socket.send(JSON.stringify({type:'connected'})));
  await page.route('**/*', async route => {
    try {
      await respond(route);
    } catch (error) {
      if (!page.isClosed() && browser.isConnected()) throw error;
    }
  });
  async function respond(route) {
    const req = route.request();
    if (new URL(req.url()).origin !== origin || req.method() !== 'GET') return route.abort();
    const url = new URL(req.url());
    if (url.pathname.endsWith('.wasm') && url.searchParams.has('offlineSlice')) {
      if (!modules.has(url.pathname)) {
        const response = await fetch(origin + url.pathname,{redirect:'error'});
        if (!response.ok) return route.abort();
        modules.set(url.pathname,Buffer.from(await response.arrayBuffer()));
      }
      const bytes = modules.get(url.pathname);
      const size = 4 * 1024 * 1024;
      const start = Number(url.searchParams.get('offlineSlice')) * size;
      return route.fulfill({body:bytes.subarray(start,start+size),
        headers:{'x-final-slice':start+size >= bytes.length ? '1':'0'}});
    }
    const local = await fetch(req.url(), {redirect:'error'});
    if (url.pathname === '/@vite/client') {
      // Keep the stylesheet runtime, without starting the development websocket.
      const body = (await local.text()).replace('transport.connect(createHMRHandler(handleMessage));', '');
      return route.fulfill({contentType:'application/javascript',body});
    }
    if (url.pathname.endsWith('/rustgis/index.html')) {
      const html = (await local.text()).replace('<head>', '<head><script>(' + readModule.toString() + ')()</script>');
      return route.fulfill({contentType:'text/html',body:html});
    }
    return route.fulfill({
      status:local.status,
      contentType:local.headers.get('content-type') ?? 'application/octet-stream',
      body:Buffer.from(await local.arrayBuffer()),
    });
  }
}
