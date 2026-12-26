// Offline course route with a scripted tool call. Verify the geometry students see.
import {createServer} from 'vite';
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';

const server=await createServer({server:{host:'127.0.0.1',watch:null,hmr:false}});
let browser;
try {
  await server.listen();
  const base=server.resolvedUrls.local[0];
  browser=await chromium.launch({channel:'msedge'});
  const page=await browser.newPage({viewport:{width:366,height:860}});
  const queue=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(base+'mock/')?
    r.fulfill({json:{choices:[{message:queue.shift()}]}}):r.request().url().startsWith(base)?r.continue():r.abort());
  await page.goto(base+'#/curriculum/earth',{waitUntil:'networkidle',timeout:45000});
  await page.evaluate(async()=>{
    const m=await import('/src/agent/providers/registry.ts');
    m.updateProviderState(()=>({providers:[{...m.createProviderFromPreset('openai','mock'),
      baseUrl:location.origin+'/mock',requiresApiKey:false,enabled:true,models:[{id:'gpt-4o',tools:true}]}],activeProviderId:'mock',activeModelId:'gpt-4o'}));
  });
  await page.locator('.teaching-launch').click();
  const bar=page.locator('.compact-agent-composer');
  async function send(question,props,reply,gnss=false){
    const name=gnss?'render_gis_primitive':'render_gis_widget';
    const args=gnss?{primitiveId:'survey_gnss_geometry',props}:{widgetId:'variogram_curve',props};
    queue.push({content:'',tool_calls:[{id:'call_0',type:'function',function:{name,
      arguments:JSON.stringify(args)}}]},{content:reply});
    await bar.locator('textarea').fill(question);
    await bar.locator('button[type=submit]').click();
    await expect(page.getByText(reply,{exact:true}).last()).toBeVisible({timeout:20000});
  }
  await send('两个样点的半平方差怎么算？',{},'样点对已展示');
  const card=page.locator('[data-widget-id="variogram_curve"]').last();
  const view=card.locator('.vg');
  const stage=async id=>{
    await expect(view).toHaveAttribute('data-stage',id);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const metrics=await view.evaluate(v=>({
      overflow:v.scrollWidth-v.clientWidth,
      min:Math.min(...[...v.querySelectorAll('svg text')].map(t=>parseFloat(getComputedStyle(t).fontSize)*t.getScreenCTM().a))
    }));
    assert.ok(metrics.overflow===0 && metrics.min>=13,JSON.stringify(metrics));
  };
  const button=name=>view.getByRole('button',{name,exact:true});
  const output=view.locator('output');
  await stage('pair');
  await expect(output).toContainText('(51 − 37)² ÷ 2 = 98');
  const xy=await view.locator('[data-pair]').evaluate(l=>['x1','x2','y1','y2'].map(k=>Number(l.getAttribute(k))));
  assert.ok(Math.abs((xy[0]-xy[1])/34+(xy[2]-xy[3])/14)<1e-9);
  await view.getByRole('slider').first().press('ArrowRight');
  await expect(output).toContainText('112.5');
  await view.locator('summary').click();
  await button('撤销').click();
  await expect(output).toContainText('98');
  await button('距离组 →').click();
  await stage('group');
  await expect(output).toContainText('79 对');
  const band=()=>view.locator('svg').evaluate(svg=>{
    const rect=svg.querySelector('[data-band]').getBBox(),pt=svg.querySelector('[data-example]').getBBox();
    return {contains:rect.x<=pt.x+pt.width/2 && rect.x+rect.width>pt.x+pt.width/2,width:rect.width};
  });
  const before=await band();
  await button('组宽 8 m → 16 m').click();
  await expect(output).toContainText('133 对');
  const after=await band();
  assert.ok(before.contains && after.contains && before.width*2===after.width);
  await button('组宽 16 m → 8 m').click();
  await button('经验点 →').click();
  await stage('point');
  await expect(output).toContainText('(36.33, 98.27)');
  await button('叠加本组 79 对').click();
  const centroid=await view.locator('svg').evaluate(svg=>{
    const pairs=[...svg.querySelector('[data-members]').getAttribute('d').matchAll(/M([\d.]+) ([\d.]+)h/g)];
    const point=svg.querySelector('[data-bin="4"]');
    return {count:pairs.length,offset:['cx','cy'].map((key,k)=>Number(point.getAttribute(key))-
      pairs.reduce((s,p)=>s+Number(p[k+1]),0)/pairs.length)};
  });
  assert.equal(centroid.count,79);
  assert.ok(centroid.offset.every(v=>Math.abs(v)<1e-8));
  await button('拟合 →').click();
  await stage('fit');
  await expect(output).toContainText('39.27');
  await expect(output).toContainText('19.92');
  await expect(view.locator('[data-model]')).toHaveCount(2);
  await button('采用拟合参数查看相关性 →').click();
  await stage('range');
  await expect(view).toContainText('67 m');
  await view.getByRole('slider').first().press('End');
  await expect(output.locator('strong')).toHaveText('0');
  await card.getByRole('button',{name:'复位'}).click();
  await stage('pair');
  await view.getByRole('slider').first().press('ArrowRight');
  await send('刚才这一组的经验点呢？',{inherit:true},'经验点已展示');
  await stage('point');
  await expect(view).toContainText('112.5');
  await send('继续解释',{inherit:true},'已有图上说明');
  await expect(page.locator('[data-widget-id="variogram_curve"]')).toHaveCount(2);

  const gn=page.locator('.gn-lesson').last();
  const action=name=>gn.getByRole('button',{name,exact:true});
  const select=focus=>gn.getByLabel('GNSS 推导阶段').selectOption(focus);
  const focus=async name=>{
    await expect(gn).toHaveAttribute('data-focus',name);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const sizes=await gn.evaluate(e=>[e.scrollWidth-e.clientWidth,...[...e.querySelectorAll('svg text')].map(t=>parseFloat(getComputedStyle(t).fontSize)*t.getScreenCTM().a)]);
    assert.equal(sizes.shift(),0);
    assert.ok(sizes.length && Math.min(...sizes)>=13);
  };
  await send('测距如何确定位置？',{},'交会演示已展示',true);
  await focus('circles');
  await action('加入第三次测距 · C').click();
  const hits=await gn.locator('svg').evaluate(svg=>[...svg.querySelectorAll('[data-candidate]')].map(pt=>
    [...svg.querySelectorAll('[data-constraint]')].map(circle=>Math.hypot(pt.cx.baseVal.value-circle.cx.baseVal.value,
      pt.cy.baseVal.value-circle.cy.baseVal.value)-circle.r.baseVal.value)));
  assert.deepEqual(hits,[[0,0,90],[0,0,0]]);
  await select('bands');
  await focus('bands');
  // Sample the actual SVG clips. A location passing A and B alone must be excluded.
  const checkBands=async tolerance=>{
    const count=await gn.locator('svg').evaluate((svg,t)=>{
      const masks=[...svg.querySelectorAll('clipPath path')].map(p=>new Path2D(p.getAttribute('d')));
      const ctx=document.createElement('canvas').getContext('2d');
      let total=0;
      for(let x=120;x<=200;x+=2)for(let y=24;y<=160;y+=2){
        const inside=masks.every(p=>ctx.isPointInPath(p,x,y,'evenodd'));
        const errors=[[100,88,75],[220,88,75],[160,193,60]].map(([a,b,r])=>Math.abs(Math.hypot(x-a,y-b)-r));
        if(errors.some(e=>Math.abs(e-t)<.05))continue;
        if(inside!==errors.every(e=>e<t))throw Error('band clipping at '+x+','+y);
        if(inside)total++;
      }
      return total;
    },tolerance);
    await expect(gn.locator('g[clip-path] g[clip-path] rect[data-overlap][clip-path]')).toHaveCount(1);
    return count;
  };
  const small=await checkBands(6);
  await gn.getByRole('slider').first().press('End');
  assert.ok(small>0 && await checkBands(10)>small);
  await select('cluster');
  await focus('cluster');
  await expect(gn.locator('output')).toContainText('14.20 m');
  const deltas=()=>gn.locator('[data-change]').evaluateAll(items=>items.map(l=>(l.x2.baseVal.value-l.x1.baseVal.value)/96));
  const values=await deltas();
  assert.equal(values.length,4);
  for(const [i,a] of [30,52,74,96].entries())assert.ok(Math.abs(values[i]+Math.cos((a-63)*Math.PI/180))<1e-6);
  await action('换垂直方向走').click();
  assert.ok((await deltas())[0]>0 && (await deltas())[3]<0);
  await action('均匀四星').click();
  await expect(gn.locator('output strong')).toHaveText('2.00 m');
  await action('集中四星').click();
  await select('ellipse');
  await focus('ellipse');
  const axes=()=>gn.locator('[data-axes]').evaluate(g=>{
    const ellipse=g.querySelector('ellipse'),m=g.transform.baseVal.getItem(1).matrix;
    return [Math.atan2(-m.b,m.a)*180/Math.PI,ellipse.rx.baseVal.value,ellipse.ry.baseVal.value];
  });
  const [theta,rx,ry]=await axes();
  assert.ok(Math.abs(theta-63)<1e-4 && Math.abs(rx/ry-13.99025846/2.45056915)<1e-5);
  await gn.getByRole('button',{name:/沿短轴走/}).click();
  await expect(gn).toContainText('0.816 m');
  await select('ellipse');
  await action('整组逆时针转 30°').click();
  const turned=await axes();
  assert.ok(Math.abs(turned[0]-93)<1e-4 && Math.abs(turned[1]-rx)<1e-4 && Math.abs(turned[2]-ry)<1e-4);
  await send('刚才的 HDOP 和 GDOP 呢？',{inherit:true},'精度因子已展示',true);
  await focus('dop');
  await expect(gn).toContainText('60°、82°、104°、126°');
  const tri=gn.locator('[data-hypotenuse]');
  const shape=await tri.getAttribute('d');
  await gn.getByRole('slider').first().press('End');
  await expect(gn.locator('output strong')).toHaveText('71.02 m');
  assert.equal(await tri.getAttribute('d'),shape);
  await select('ellipse');
  await action('均匀四星').click();
  const round=await axes();
  assert.ok(round[1]<rx && Math.abs(round[1]-round[2])<1e-5);
  await expect(gn.locator('[data-axes] line')).toHaveCount(0);
  await expect(gn).toContainText('没有唯一长轴');
  await send('卫星集中时的误差椭圆',{focus:'ellipse',satAngles:[0,0,0]},'退化构型已展示',true);
  await expect(gn).toContainText('无法可靠');
  await expect(gn.locator('ellipse')).toHaveCount(0);
  await action('恢复均匀四星').click();
  await expect(gn.locator('ellipse')).toHaveCount(1);
  console.log('PASS: GNSS ranges, annuli, clock ambiguity, ellipse axes, rotation, DOP, singularity and live handoff');
  assert.deepEqual(errors,[]);
  console.log('PASS: pair geometry, membership, centroid, fit, range, edit, reset and live course handoff');
} finally {
  await browser?.close();
  await server.close();
}
