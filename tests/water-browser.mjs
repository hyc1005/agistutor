// Scripted tool responses only. All non-local traffic is blocked.
import {createServer} from 'vite';
import {chromium,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {recipe,links} from '../src/agent/gis-diagrams/water.ts';
const server=await createServer({server:{host:'127.0.0.1',watch:null,hmr:false}});
const folder=process.env.WATER_SHOTS;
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
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>{
      if(r.request().url().startsWith(base+'mock/')){
        requests.push(r.request().postData());
        return r.fulfill({json:{choices:[{message:queue.shift()}]}});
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
    const card=page.locator('.gis-diagram-card').last();
    let index=0;
    async function send(q,args){
      const id='water'+(++index);
      const reply='已完成'+id;
      queue.push({content:'',tool_calls:[{id,type:'function',function:{name:'render_gis_diagram',
        arguments:JSON.stringify({title:'水循环',summary:'观察路径',...args})}}]},{content:reply});
      await input.fill(q);
      await submit.click();
      await expect(page.getByText(reply,{exact:true}).last()).toBeVisible({timeout:20000});
    }
    async function capture(name){
      if(layout==='card'){
        await card.evaluate(el=>{el.style.cssText='width:366px!important;max-width:none!important;box-sizing:border-box';});
        assert.equal((await card.boundingBox()).width,366);
      }
      await expect(card).toBeVisible();
      if(await card.locator('iframe').count()){
        await expect(card.locator('iframe')).toHaveCSS('opacity','1');
        const root=card.frameLocator('iframe').locator('#agis-root');
        if(folder&&await root.getAttribute('data-audit')!=='ok')
          await card.screenshot({path:folder+'/'+layout+'-'+name+'-review.png'});
        await expect(root).toHaveAttribute('data-audit','ok');
        assert.ok(await root.evaluate(el=>[...el.querySelectorAll('svg text')].every(t=>
          !t.getBoundingClientRect().width||parseFloat(getComputedStyle(t).fontSize)*t.getScreenCTM().a>=13)),name);
        await expect(card.frameLocator('iframe').locator('.steps button')).toHaveCount(/^(legacy|paths)/.test(name)?0:/^(cycle|cover)/.test(name)?2:3);
      }
      assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1),name);
      assert.ok(await card.evaluate(el=>[...el.querySelectorAll('*')].every(t=>!t.getBoundingClientRect().width||
        ![...t.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||parseFloat(getComputedStyle(t).fontSize)>=13)),name);
      // An out-of-process iframe may have completed layout before its first painted frame.
      let png;
      await expect.poll(async()=>{
        png=await card.screenshot({animations:'disabled'});
        return page.evaluate(async bytes=>{
          const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
          const ctx=new OffscreenCanvas(image.width,image.height).getContext('2d');
          ctx.drawImage(image,0,0);
          const data=ctx.getImageData(30,95,image.width-60,115).data;
          image.close();
          let count=0;
          for(let i=0;i<data.length;i+=4)
            if(Math.abs(data[i]-data[0])+Math.abs(data[i+1]-data[1])+Math.abs(data[i+2]-data[2])>75)count++;
          return count;
        },new Uint8Array(png));
      },{message:name+' must paint visible content'}).toBeGreaterThan(120);
      if(folder)await writeFile(folder+'/'+layout+'-'+name+'.png',png);
    }
    for(const [focus,q] of Object.entries({legacy:'示意图',cycle:'水循环的完整过程',cloud:'水蒸气如何形成降水',river:'地下水如何参与水循环',cover:'植被减少的影响',urban:'硬化如何影响入渗'})){
      await send(q,focus==='legacy'?{subject:'cycle'}:{mode:'scene',scene:recipe(focus)});
      for(const theme of ['light','dark']){
        await page.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
        await capture(focus+'-'+theme);
      }
      if(focus==='urban'){
        const slider=card.getByRole('slider');
        await expect(slider).toHaveAttribute('aria-valuenow','20');
        await slider.press('End');
        await expect(card.locator('[data-infiltration]')).toHaveCount(0);
        await slider.press('Home');
        await expect(card.locator('output')).toContainText('20');
        await card.getByRole('button',{name:'复位'}).click();
        await expect(slider).toHaveAttribute('aria-valuenow','20');
        for(let i=0;i<40;i++)await slider.press('ArrowRight');
        await expect(card.locator('output')).toContainText('20.6');
        await capture('urban-60');
        await card.locator('.rain-section summary').click();
        await expect(card.locator('.rain-section')).toContainText('20.6 + 8 + 1.4 = 30');
        await capture('urban-open');
        await card.getByRole('button',{name:'放大原图'}).click();
        const modal=page.locator('.gis-widget-modal');
        await expect(modal.getByRole('slider')).toHaveAttribute('aria-valuenow','60');
        await modal.getByRole('slider').press('Home');
        await modal.getByText('关闭 (Esc)').click();
        await expect(slider).toHaveAttribute('aria-valuenow','0');
        await card.getByRole('button',{name:'复位'}).click();
        await expect(slider).toHaveAttribute('aria-valuenow','20');
        await capture('urban-reset');
        if(layout==='phone'){
          await slider.press('ArrowRight');
          await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('agistutor:sidebar-history:v1'))[0].items.findLast(i=>i.diagram)?.diagram.lastHard)).toBe(21);
          await page.getByRole('button',{name:'新建对话',exact:true}).click();
          await page.getByRole('button',{name:'历史对话',exact:true}).click();
          await page.locator('.studio-history-item-btn').first().click();
          await expect(slider).toHaveAttribute('aria-valuenow','21');
          const count=await page.locator('.gis-diagram-card').count();
          await send('为什么入渗少了？',{mode:'scene',scene:recipe('urban')});
          assert.ok(requests.at(-2).includes('硬化21%'));
          await expect(page.locator('.gis-diagram-card')).toHaveCount(count);
          await send('硬化改成60%',{mode:'scene',scene:{...recipe('urban'),hard:60}});
          await expect(slider).toHaveAttribute('aria-valuenow','60');
          await expect(page.locator('.rain-section').first()).toHaveAttribute('data-hard','21');
          await capture('derived');
        }
      }
      const steps=card.frameLocator('iframe').locator('.steps button');
      if(focus!=='legacy'&&focus!=='urban'){
        for(let j=await steps.count()-1;j>=0;j--){
          await steps.nth(j).click();
          await expect(steps.nth(j)).toHaveAttribute('aria-pressed','true');
          await capture(focus+'-'+j);
        }
      }
    }
    await send('雨落在树冠和坡面，分别如何抵达河流？',{mode:'scene',scene:recipe('paths',links)});
    await capture('paths');
    await expect(card.frameLocator('iframe').locator('[marker-end]')).toHaveCount(links.length);
    assert.deepEqual(errors,[]);
    console.log('PASS '+layout);
    await page.close();
  }
}finally{await browser?.close();await server.close()}
