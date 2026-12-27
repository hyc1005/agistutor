import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServer} from 'vite';
import {launch} from './helpers.mjs';

const dir='.verification/visual-lab';
fs.mkdirSync(dir,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',hmr:false,watch:null}});
await server.listen();
const base=server.resolvedUrls.local[0];
let browser;
try {
  const run=await launch({width:1440,height:1030},{recordVideo:{dir,size:{width:1152,height:824}},hasTouch:true,reducedMotion:'reduce'});
  browser=run.browser;
  const {page,context,errors}=run;
  page.setDefaultTimeout(8000);
  await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await page.goto(base+'#/studio');
  const button=name=>page.getByRole('button',{name,exact:true});
  const lab=page.locator('.vl');
  const change=async(name,n)=>{
    const slider=lab.getByRole('slider',{name,exact:true});
    const min=Number(await slider.getAttribute('aria-valuemin')),max=Number(await slider.getAttribute('aria-valuemax'));
    if(n===min) await slider.press('Home');
    else {
      const rect=await slider.boundingBox();
      await page.mouse.click(rect.x+rect.width*(n-min)/(max-min),rect.y+rect.height/2);
    }
    assert.equal(await slider.getAttribute('aria-valuenow'),String(n));
  };
  const shot=async name=>page.screenshot({path:dir+'/'+name+'.png'});
  await button('回复动效调试').click();
  await button('看全文').click();
  assert.equal(await page.locator('dialog select,dialog input[type=range]').count(),0);
  await page.waitForTimeout(300);
  await shot('baseline');
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/visual-lab/'))),false);
  await page.route('**/world-110m.topo.json',route=>route.fulfill({status:503,body:'offline'}),{times:1});
  await button('视觉原型实验室').click();
  await page.locator('.vl').getByRole('button',{name:'重试'}).click();
  await lab.locator('svg').first().waitFor();
  const actions=[['放大原图','放大原图','放大原图'],['查看数据','查看权重','放大原图'],['对比曲线','放大原图','查看原点']];
  for(const [k,name] of ['地球与投影','空间插值','半变异函数'].entries()){
    await lab.getByRole('button',{name,exact:true}).click();
    await button('并排比较').click();
    assert.equal(await lab.locator('figure').count(),3);
    assert.equal(await button('展开').count(),0);
    await shot('compare-'+k);
    if(k===0){
      await button('定位非洲').click();
      assert.equal(await lab.getByLabel('中央经度 °').getAttribute('aria-valuenow'),'20');
      await button('复位').click();
      await lab.locator('.vl-earth').first().waitFor();
      await button('墨卡托').click();
      await shot('mercator');
      assert.equal(await lab.locator('.vl-2 .vl-indicatrices').count(),0);
      assert.equal(await lab.locator('.vl-0 .vl-indicatrices path').count(),12);
      assert.equal(await lab.locator('.vl-1 .vl-indicatrices path').count(),4);
      assert.match(await lab.locator('.vl-1 output').innerText(),/4.00/);
      await change('A、B 北纬 °',30);
      assert.match(await lab.locator('.vl-1 output').innerText(),/1.33/);
      await change('A、B 北纬 °',60);
      await button('Equal Earth').click();
      await shot('equal');
      assert.match(await lab.locator('.vl-1 output').innerText(),/1.00/);
      await button('正射地球').click();
    }
    if(k===1){
      await change('幂次 p',3);
      await change('探针 X',18);
      await change('探针 Y',20);
      assert.match(await lab.locator('output').innerText(),/34.00/);
    }
    if(k===2)assert.match(await lab.locator('output').innerText(),/0.750/);
    const action=actions[k][k===1?1:2];
    await button(action).last().click();
    if(k===1)assert.match(await lab.locator('tbody tr').first().innerText(),/100.0%/);
    await page.keyboard.press('Escape');
    await lab.locator('figure').nth(2).waitFor();
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),action);
    await button('沉浸预览').click();
    if(k===1){
      assert.equal(await lab.getByLabel('幂次 p').getAttribute('aria-valuenow'),'3');
      assert.match(await lab.locator('output').innerText(),/34.00/);
      await button('复位').click();
    }
    for(const [i,s] of ['科学出版','现代交互','精细制图'].entries()){
      await button(s).click();
      await shot(k+'-'+i+'-wide');
      await button('工作台宽度').click();
      await shot(k+'-'+i+'-narrow');
      if(k===0&&i===2)assert.equal(await lab.getByLabel('北纬 °').count(),0);
      if(k===0&&i===1)assert.equal(await lab.getByLabel('北纬 °').getAttribute('aria-valuenow'),'60');
      await button(actions[k][i]).click();
      if(k===1)assert.equal(await lab.locator('tbody tr').count(),i===2?0:7);
      if(k===2&&i===0)assert.match(await lab.locator('.vl-readouts').innerText(),/0.563/);
      await page.setViewportSize({width:1440,height:1940});
      await lab.locator('article').screenshot({path:dir+'/'+k+'-'+i+'-detail.png'});
      await page.setViewportSize({width:1440,height:1030});
      if(k===2&&i===1){
        await button('移到变程处').click();
        assert.match(await lab.locator('output').innerText(),/1.000/);
        await change('距离 h',25);
      }
      await button('返回原图').click();
      await button('侧栏宽度').click();
    }
  }
  await button('面积对比案例').click();
  await button('墨卡托面积比').click();
  assert.ok(parseFloat(await lab.locator('.vl-big').innerText())>50);
  await shot('area-case');
  await button('半变异函数').click();
  await page.setViewportSize({width:390,height:844});
  await button('并排比较').tap();
  await shot('phone');
  assert.ok(await lab.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await button('沉浸预览').tap();
  await button('查看原点').tap();
  await change('块金值',0);
  await button('返回原图').tap();
  await button('返回动效调试').click();
  await button('重播').click();
  assert.deepEqual(errors,[]);
  const video=page.video();
  await context.close();
  await video.saveAs(dir+'/tour.webm');
  await video.delete();
} finally {
  await browser?.close();
  await server.close();
}
