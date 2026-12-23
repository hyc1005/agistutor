import {createServer} from 'vite';
import {chromium} from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
const server=await createServer({server:{host:'127.0.0.1',hmr:false,watch:null}});
await server.listen();
const base=server.resolvedUrls.local[0];
const software=process.argv.includes('--swiftshader');
const browser=await chromium.launch({channel:'msedge',headless:true,args:software?['--use-angle=swiftshader','--enable-webgl']:[]});
const report={cpu:os.cpus()[0].model,os:os.release(),edge:browser.version(),viewport:'1440x960',cold:[],warm:[],frames:{}};
const quantile=(values,q)=>[...values].sort((a,b)=>a-b)[Math.ceil(q*values.length)-1];
try{
  for(let i=0;i<5;i++){
    const page=await browser.newPage({viewport:{width:1440,height:960}});
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await page.goto(base+'#/studio');
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    await click('回复动效调试');
    for(const key of ['cold','warm']){
      const elapsed=await page.evaluate(async()=>{
        const start=performance.now();
        [...document.querySelectorAll('dialog button')].find(b=>b.textContent==='视觉原型实验室').click();
        while(!document.querySelector('.vl-earth svg path')){
          if(performance.now()-start>10000)throw Error('timeout');
          await new Promise(requestAnimationFrame);
        }
        await new Promise(requestAnimationFrame);
        return Math.round(performance.now()-start);
      });
      report[key].push(elapsed);
      if(key==='cold')await click('返回动效调试');
    }
    if(i===4){
      for(const scene of ['地球与投影','空间插值','半变异函数']){
        await click(scene);
        for(const mode of ['single','compare']){
          if(mode==='compare')await click('并排比较');
          const slider=page.locator('.vl [role=slider]').first();
          const values=await slider.evaluate(async input=>{
            const timings=[];
            for(let j=0;j<30;j++){
              await new Promise(requestAnimationFrame);
              const old=input.getAttribute('aria-valuenow');
              const start=performance.now();
              input.dispatchEvent(new KeyboardEvent('keydown',{key:j%2?'ArrowLeft':'ArrowRight',bubbles:true}));
              await new Promise(requestAnimationFrame);
              if(input.getAttribute('aria-valuenow')===old) throw Error('Slider did not change');
              timings.push(Math.round(performance.now()-start));
            }
            return timings;
          });
          report.frames[scene+mode]={p95:quantile(values,.95),values};
        }
        await click('沉浸预览');
      }
    }
    await page.close();
  }
  report.coldMedian=quantile(report.cold,.5);
  report.warmMedian=quantile(report.warm,.5);
  fs.mkdirSync('.verification/visual-lab',{recursive:true});
  report.software=software;
  fs.writeFileSync('.verification/visual-lab/performance'+(software?'-software':'')+'.json',JSON.stringify(report,null,2));
  console.log(report);
}finally{await browser.close();await server.close()}
