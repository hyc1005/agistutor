// Offline Mercator map. Usage: node scripts/beijing-map.mjs <province GeoJSON>
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const {features}=JSON.parse((await readFile(process.argv[2],'utf8')).replace(/^\uFEFF/,''));
const capital=features.find(f=>+f.properties.adcode===110000);
const [lon,lat]=capital.properties.center;
const rad=Math.PI/180, y=a=>Math.log(Math.tan(Math.PI/4+a*rad/2))/rad;
const project=(cx,cy,x0,y0,scale)=>([x,a])=>[cx+(x-x0)*scale,cy+(y(y0)-y(a))*scale];
const main=project(550,540,lon,lat,100);
const inset=project(1360,521,104,31,5.65);
const red='#b92f41',grey='#e0e1e2',pink='#fce4e5';
function draw(p,small=false){
  return [...features.filter(f=>f!==capital),capital].map(f=>{
    const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
    const paths=polygons.flatMap(poly=>poly.map(ring=>{
      const xy=ring.map(p);
      if(!small && [0,1].some(i=>xy.every(z=>z[i]<0)||xy.every(z=>z[i]>(i?1000:1100))))return '';
      return 'M'+xy.map(pair=>pair.map(v=>v.toFixed(2)).join(',')).join('L')+'Z';
    })).join('');
    if(!paths)return '';
    const focus=f===capital;
    return '<path fill="'+(focus?red:grey)+'" stroke="'+(focus?'#8f2131':small?'#aaa9ac':'#a4a5aa')+'" stroke-width="'+(small?0.65:focus?1.9:1.1)+'" d="'+paths+'"/>';
  }).join('\n');
}
const text=(x,y,s,size=18,color='#302d31',extra='')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" '+extra+'>'+s+'</text>';
const [bx,by]=inset([lon,lat]);
const bar=100*100/(111.32*Math.cos(lat*rad));
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1080" width="1600" height="1080" font-family="Microsoft YaHei, Noto Sans CJK SC, sans-serif">
<title>北京市区位与周边省级行政区</title>
<defs><clipPath id="main"><rect x="32" y="32" width="1036" height="1016" rx="8"/></clipPath></defs>
<rect width="1600" height="1080" fill="#fffafa"/>
<g clip-path="url(#main)" stroke-linejoin="round" fill-rule="evenodd">
<rect width="1100" height="1080" fill="${pink}"/>${draw(main)}
${[[115.4,42.92,'内蒙古自治区'],[115.08,39.45,'河北省'],[112.27,38.79,'山西省'],[117.5,39.13,'天津市'],[118.8,36.86,'山东省'],[120.54,41.2,'辽宁省'],[119.88,38.77,'渤　海']].map(([x,a,label])=>text(...main([x,a]),label,21,'#646269','text-anchor="middle"')).join('')}
<circle cx="550" cy="540" r="6" fill="#fff" stroke="#852133" stroke-width="2"/>
${text(550,516,'北京市',26,'#fff','text-anchor="middle" font-weight="700"')}
<g transform="translate(990,102)">${text(0,-4,'N',18,'#38363a','text-anchor="middle"')}<path d="M0 6L-12 52L0 43L12 52Z" fill="#393337"/><path d="M0 8V42L10 49Z" fill="#fff"/></g>
<g transform="translate(86 987)"><path d="M0 0h${bar}" stroke="#3c373a" stroke-width="6"/><path d="M0 0h${bar/2}" stroke="white" stroke-width="4"/>${text(0,-13,'0',15)}${text(bar/2,-13,'50',15,'#333','text-anchor="middle"')}${text(bar,-13,'100 km',15,'#333','text-anchor="middle"')}</g>
</g>
<g transform="translate(1128 0)">
${text(0,94,'BEIJING    /    110000',17,red,'letter-spacing="3" font-weight="700"')}
${text(0,177,'北京市',64,'#332b30','font-weight="700"')}${text(0,225,'区位与周边省级行政区',26)}
${text(0,271,'116.4053° E     39.9050° N',18,'#75686b')}
<path d="M0 305H420M0 737H420" stroke="#dbcfd0"/>
${text(0,352,'全国区位',20,'#302d31','font-weight="700"')}
</g>
<g fill-rule="evenodd" stroke-linejoin="round">${draw(inset,true)}<circle cx="${bx}" cy="${by}" r="9" fill="none" stroke="${red}" stroke-width="2"/></g>
${[red,grey,pink].map((c,i)=>'<rect x="1128" y="'+(783+i*48)+'" width="30" height="20" rx="3" fill="'+c+'"/>'+text(1176,800+i*48,['北京市','其他省级行政区','背景及海域'][i],19)).join('')}
${text(1128,974,'数据来源　china.json · 省级边界',16,'#76696c')}
${text(1128,1008,'墨卡托投影 · 比例尺以北京中心纬度为准',15,'#76696c')}
</svg>`;
await mkdir('artifacts',{recursive:true});
await writeFile('artifacts/beijing.svg',svg);
