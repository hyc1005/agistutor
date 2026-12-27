// Scripted tool responses only. All non-local traffic is blocked.
import {createServer} from 'vite';
import {chromium,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
// Render the previous component sources against the same shell without changing the checkout.
const previous=process.env.P5_BASELINE==='1';
const baseline={
  name:'previous-teaching-views',enforce:'pre',
  load(id){
    const path=id.replaceAll('\\','/').split('/src/agent/ui/').at(1);
    if(previous&&['GisWidgetCard.tsx','GisPrimitiveCard.tsx','primitives/SpectralBandPrimitive.tsx','visual-lab/IdwLesson.tsx'].includes(path)){
      return execFileSync('git',['show','82a0549:src/agent/ui/'+path],{encoding:'utf8'});
    }
  }
};
const server=await createServer({plugins:[baseline],server:{host:'127.0.0.1',watch:null,hmr:false}});
const folder=process.env.P5_SHOTS;
if(folder)await mkdir(folder,{recursive:true});
let browser;
try{
  await server.listen();
  browser=await chromium.launch({channel:'msedge'});
  const base=server.resolvedUrls.local[0];
  for(const layout of ['phone','card','studio']){
    const studio=layout==='studio';
    const page=await browser.newPage({viewport:{width:layout==='phone'?366:1280,height:layout==='studio'?960:1380}});
    const queue=[],errors=[],requests=[];
    let hold;
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>{
      if(r.request().url().startsWith(base+'mock/')){
        requests.push(r.request().postData());
        const message=queue.shift();
        return Promise.resolve(hold).then(()=>r.fulfill({json:{choices:[{message}]}}));
      }
      return r.request().url().startsWith(base)?r.continue():r.abort();
    });
    await page.goto(base+'#/curriculum/earth',{waitUntil:'networkidle',timeout:45000});
    await page.evaluate(async()=>{
      const m=await import('/src/agent/providers/registry.ts');
      m.updateProviderState(()=>({providers:[{...m.createProviderFromPreset('openai','mock'),
        baseUrl:location.origin+'/mock',requiresApiKey:false,enabled:true,models:[{id:'gpt-4o',tools:true}]}],activeProviderId:'mock',activeModelId:'gpt-4o'}));
    });
    if(studio)await page.goto(base+'#/studio');
    else await page.locator('.teaching-launch').click();
    const input=page.locator(studio?'.studio-composer textarea':'.compact-agent-composer textarea');
    const submit=page.locator(studio?'button.studio-send-btn':'.compact-agent-composer button[type=submit]');
    let index=0;
    async function send(q,props,primitive=false){
      const id='study'+(++index);
      const reply='已完成'+id;
      if(props)queue.push({content:'',tool_calls:[{id,type:'function',function:{name:primitive?'render_gis_primitive':'render_gis_widget',
        arguments:JSON.stringify(primitive?{primitiveId:'spectral_band_lab',props}:{widgetId:'idw_surface',props})}}]});
      queue.push({content:reply});
      await input.fill(q);
      await submit.click();
      await expect(page.getByText(reply,{exact:true}).last()).toBeVisible({timeout:30000});
      await expect(submit).toBeVisible();
    }
    async function capture(el,name){
      await expect(el).toBeVisible();
      if(layout==='card'){
        await el.evaluate(e=>{e.style.cssText='width:366px!important;max-width:none!important;box-sizing:border-box'});
        assert.equal((await el.boundingBox()).width,366);
      }
      for(const t of ['light','dark']){
        await page.evaluate(t=>document.documentElement.dataset.theme=t,t);
        assert.ok(await el.evaluate(e=>e.scrollWidth<=e.clientWidth+1),name+' overflow');
        const small=await el.evaluate(e=>[...e.querySelectorAll('*')].filter(n=>n.getBoundingClientRect().width&&
          [...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim())&&
          parseFloat(getComputedStyle(n).fontSize)*(n.getScreenCTM?.()?.a??1)<13).map(n=>n.textContent.slice(0,45)));
        assert.deepEqual(small,[],name+' undersize '+small.join(','));
        if(folder)await el.screenshot({path:folder+'/'+layout+'-'+name+'-'+t+'.png',animations:'disabled'});
      }
    }
    const idw=page.locator('[data-widget-id="idw_surface"]').first();
    const spec=page.locator('[data-primitive-id="spectral_band_lab"]').first();
    const lens=page.locator('.experiment-lens');
    const askView=async(q,name)=>{
      await send(q);
      const link=page.locator('.studio-msg-assistant').last().locator('.experiment-link');
      await link.click();
      const expected={weight:'80.0%', 'two-point':'32.5%',ring:'35%',nir:'21 个百分点',index:'0.825'};
      await expect(lens).toContainText(expected[name]);
      await capture(lens,name);
      await lens.getByRole('button',{name:'返回回答'}).click();
      await expect(link).toBeFocused();
    };
    await send('演示 IDW 距离权重',{focus:'distance',study:{scene:'pair'},probeX:30,probeY:50,power:2});
    await capture(idw,'idw');
    if(!studio&&!previous){
      await askView('这里 S1 的权重为什么大？','weight');
      await askView('这个插值面有牛眼吗？','two-point');
      await idw.locator('summary').filter({hasText:'调整样点'}).click();
      const slider=idw.getByRole('slider',{name:'幂指数 p'});
      let release;
      hold=new Promise(resolve=>{release=resolve});
      const n=requests.length;
      const waiting=send('这个权重怎么算？');
      await expect.poll(()=>requests.length).toBeGreaterThan(n);
      await slider.press('End');
      release();hold=undefined;
      await waiting;
      const recall=page.locator('.experiment-recall').last();
      await recall.locator('summary').click();
      await expect(recall).toContainText('80.0%');
      await capture(recall,'recall');
      await expect(slider).toHaveAttribute('aria-valuenow','4');
      await send('刚才的幂指数改成 3',{power:3});
      const derived=page.locator('[data-focus="power"]').last();
      await expect(derived).toContainText('参考 p = 4');
      await capture(derived.locator('../..'),'derived');
    }
    await send('比较健康植被和裸土光谱',{view:'curve',targets:['healthy_veg','dry_soil']},true);
    await capture(spec,'curve');
    if(!studio&&!previous){
      await askView('近红外差多少？','nir');
      await askView('植被的 NDVI 怎么算？','index');
      const band=spec.getByLabel('观察波段');
      const t0=await page.evaluate(()=>performance.now());
      await band.selectOption('red');
      const elapsed=await page.evaluate(t=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now()-t))),t0);
      console.log(layout+' band change through frame (includes automation) '+Math.round(elapsed)+' ms');
      await expect(spec).toContainText('19 个百分点');
      await capture(spec,'red');
      await spec.getByRole('button',{name:'复位'}).click();
      await expect(band).toHaveValue('nir');
      await capture(spec,'reset');
      await band.selectOption('red');
      await page.reload({waitUntil:'networkidle'});
      await page.locator('.teaching-launch').click();
      await page.getByRole('button',{name:'历史对话',exact:true}).click();
      await page.locator('.studio-history-item-btn').first().click();
      await expect(band).toHaveValue('red');
      await capture(spec,'restore');
      await input.fill('保留这段草稿');
      await spec.getByRole('button',{name:'追问',exact:true}).click();
      await expect(input).toHaveValue('保留这段草稿');
      await send('这里差多少？');
      await page.locator('.studio-msg-assistant').last().locator('.experiment-link').click();
      await expect(lens).toContainText('19 个百分点');
      await lens.press('Escape');
      await send('刚才 IDW 的权重呢？');
      await expect(page.locator('.experiment-recall').last()).toContainText('幂指数 4');
      await input.fill('之前那张 IDW 的权重怎么算？');
      await submit.click();
      const tray=page.locator('.compact-agent-composer-tray');
      await expect(tray).toContainText('你指的是哪次实验');
      await tray.getByRole('button',{name:'取消'}).click();
      await expect(input).toHaveValue('之前那张 IDW 的权重怎么算？');
      await send('为什么有牛眼效应？',{focus:'bullseye'});
      await askView('这张图的等值线为什么闭合？','ring');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS '+layout);
    await page.close();
  }
}finally{await browser?.close();await server.close()}
