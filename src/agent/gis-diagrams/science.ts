// Original sections built from shared boundaries. No model text is interpolated.
export const subjects = ['fold','peat','rain','aquifer','earth','cycle'] as const;
type Subject=typeof subjects[number];
const line=(d:string,color='var(--ink)')=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="1.5"/>`;
const label=(x:number,y:number,t:string)=>`<text class="t" x="${x}" y="${y}" text-anchor="middle">${t}</text>`;
const flow=(d:string)=>`<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="1.4" marker-end="url(#agis-arrow)"/>`;
const water=(d:string)=>`<path fill="url(#agis-grad-water)" d="${d}"/>`;
const tree=(x:number,y:number)=>`<g transform="translate(${x} ${y})"><path d="M-2 0L0 -43L2 0Z" fill="var(--muted)"/><path d="M0 -20Q-17 -23 -18 -38L-6 -32L-8 -48L0 -38L7 -47L6 -33L17 -38Q15 -25 0 -20" fill="#408677"/></g>`;
const ground=(d:string)=>`<path d="${d} V220H0Z" fill="url(#agis-grad-ochre)" opacity=".52"/>`;
function folds(amplitude:number){
  const seam=(i:number)=>Array.from({length:81},(_,j)=>{
    const x=4*j;
    return [x,Math.round(84+i*33+amplitude*Math.cos(Math.PI*x/160+Math.PI/2))].join(',');
  });
  const surface='M0 89Q40 71 80 99T160 90Q240 39 320 90';
  return `<defs><clipPath id="cut"><path d="${surface}V220H0Z"/></clipPath></defs><g clip-path="url(#cut)">`+
    ['slate','ochre','teal','slate','ochre','teal','slate','ochre'].map((c,i)=>{
      const points=seam(i-2).concat(seam(i-1).reverse()).join(' ');
      return `<polygon points="${points}" fill="url(#agis-grad-${c})" opacity=".55"/><polygon points="${points}" fill="url(#agis-pat-${['limestone','shale','sandstone'][i%3]})" stroke="var(--muted)" stroke-width=".8"/>`;
    }).join('')+'</g>'+line(surface)+label(80,27,'背斜谷')+label(240,27,'向斜山')+flow('M80 37V91')+flow('M240 37V56');
}
export function scienceDiagram(subject:unknown, intensity:unknown=35){
  if(!subjects.includes(subject as Subject)) return '';
  const a=typeof intensity==='number'&&Number.isFinite(intensity)?Math.max(25,Math.min(44,intensity)):35;
  let art='';
  switch(subject){
    case 'fold': art=folds(a);break;
    case 'peat':
      art=ground('M0 111Q160 129 320 111')+water('M88 118Q160 143 232 118Z')+
        [22,57,92,229,265,299].map(x=>tree(x,115)).join('')+
        '<path d="M0 190Q140 179 320 190V208Q140 197 0 208Z" fill="url(#agis-grad-coal)"/>'+
        label(68,27,'植被固定碳')+flow('M100 37Q157 54 157 104')+
        label(160,149,'缺氧环境 · 泥炭堆积')+flow('M160 155V180')+label(160,237,'埋藏与煤化');break;
    case 'rain':
      art=ground('M0 203L60 163L159 47L226 158L320 205')+
        flow('M12 120Q69 103 132 40')+flow('M185 40Q233 122 307 145')+
        label(72,24,'抬升冷却')+label(252,24,'下沉增温')+
        [35,50,65,80].map(x=>line('M'+x+' 121l-5 18','var(--muted)')).join('')+
        label(69,238,'迎风坡多雨')+label(252,238,'背风坡雨影');break;
    case 'aquifer':
      art=ground('M0 55Q160 122 320 80')+water('M0 113L320 159V191L0 167Z')+
        line('M0 167L320 191')+label(68,27,'降水入渗')+flow('M68 37V106')+
        label(204,101,'地下水位')+flow('M204 106V137')+flow('M60 140L240 167')+label(160,238,'下伏隔水层');break;
    case 'earth':
      art=['slate','ochre','terracotta','coal'].map((c,i)=>`<circle cx="112" cy="125" r="${[103,99,56,21][i]}" fill="url(#agis-grad-${c})" stroke="var(--muted)" stroke-width=".7"/>`).join('')+
        ['地壳','地幔','外核','内核'].map((t,i)=>line('M'+[187,181,155,112][i]+' '+[57,99,128,139][i]+'L240 '+(43+i*48))+label(273,48+i*48,t)).join('');break;
    case 'cycle':
      art=water('M12 179Q85 171 158 179V212H12Z')+'<path d="M154 181L247 110L320 188V214H154Z" fill="url(#agis-grad-ochre)"/>'+
        flow('M68 175Q30 86 110 51')+flow('M133 48Q230 36 247 110')+flow('M240 111L149 178')+
        label(43,74,'蒸发')+label(155,27,'凝结')+label(272,63,'降水')+label(158,128,'地表径流')+label(162,240,'海陆循环的一条路径');break;
  }
  return '<svg viewBox="0 0 320 250" width="100%" xmlns="http://www.w3.org/2000/svg">'+art+'</svg>';
}
