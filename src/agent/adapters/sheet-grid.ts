// Paper coordinates in mm. Native elements use the upper-left of their box.
type Box={x:number;y:number;w:number;h:number};
export type SheetElement=Box & {name:string;id:number;kind:Record<string,unknown>};
type Patch=Box & Record<string,unknown>;
// Measure the actual caption in the host font, allowing for differences in
// native glyph advances. RustGIS remains authoritative for the minimum box.
export function textHeight(text:string,width:number,pt:number,bold=false){
  const ctx=typeof document==='undefined'?null:document.createElement('canvas').getContext('2d');
  if(ctx) ctx.font=(bold?'bold ':'')+pt+'pt sans-serif';
  const measure=(token:string)=>ctx ? ctx.measureText(token).width*25.4/96 : token.length*pt*25.4/72*(/^[\x20-\x7e]+$/.test(token)?0.58:1);
  const maxW=width*0.96;
  let rows=1,used=0;
  for(const line of text.split('\n')){
    if(used>0){rows++;used=0;}
    const tokens=line.match(/[A-Za-z0-9._/'-]+|\s+|./gu)??[];
    for(const token of tokens){
      const adv=measure(token);
      if(used>0&&used+adv>maxW){
        rows++;
        used=/^\s+$/.test(token)?0:adv;
        if(used>maxW){
          rows+=Math.floor(used/maxW);
          used=used%maxW;
        }
      }else if(adv>maxW){
        for(const ch of token){
          const ca=measure(ch);
          if(used+ca>maxW){rows++;used=ca;}else used+=ca;
        }
      }else{
        used+=adv;
      }
    }
    if(line!==text.split('\n').at(-1)){rows++;used=0;}
  }
  return rows*pt*25.4/72*1.32;
}
function caption(item?:SheetElement){
  const text=(item?.kind.Text as {text?:string})?.text;
  return typeof text==='string'?text:'';
}
export function sheetGrid(
  elements:SheetElement[],
  legendLabels:string[]=[],
  inside=false,
  darkPaper=false,
  creditOpts:{showSources?:boolean;showReference?:boolean}={showSources:true,showReference:true},
) {
  const byName=new Map(elements.map(e=>[e.name,e]));
  const main=byName.get('Map Frame'),panel=byName.get('Panel Box');
  if(!main || !panel || panel.x<main.x+main.w) throw Error('未找到独立侧栏，保留原生版面供检查');
  const x=panel.x+4,w=panel.w-8;
  const top=Math.min(main.y,panel.y);
  let bottom=Math.max(main.y+main.h,panel.y+panel.h);
  const frameBottom=main.y+main.h;
  const creditColor=darkPaper?'#CBD5E1':'#535D59';
  const patches=new Map<number,Patch>();
  function set(name:string,y:number,h:number,opts:Record<string,unknown>={}){
    const e=byName.get(name);
    if(e) patches.set(e.id,{x,y,w,h,...opts});
  }
  // Hide any standalone bordered credit/reference boxes RustGIS placed below the map frame.
  let hidBottomBoxes=false;
  for(const item of elements){
    if(item.y>=frameBottom-0.5 && /(?:source|reference|credit|footer)/i.test(item.name)){
      patches.set(item.id,{x:item.x,y:item.y,w:item.w,h:item.h,visible:false});
      hidBottomBoxes=true;
    }
  }
  // Reclaim vertical space freed by hidden bottom credit boxes (keeping symmetric top/bottom page margin).
  let mainH=main.h;
  if(hidBottomBoxes && bottom<190){
    const pageBorder=byName.get('Outer Border')??byName.get('Page Border');
    const targetBottom=pageBorder?pageBorder.y+pageBorder.h-6:Math.max(bottom,210-Math.max(12,top));
    if(targetBottom>bottom+4){
      bottom=targetBottom;
      mainH=bottom-main.y;
      patches.set(main.id,{x:main.x,y:main.y,w:main.w,h:mainH});
      patches.set(panel.id,{x:panel.x,y:panel.y,w:panel.w,h:bottom-panel.y});
    }
  }
  // Reserve compact 7.5pt footnote lines in the sidebar only when explicitly provided.
  let foot=bottom-4;
  for(const [name,enabled] of [['Reference',creditOpts.showReference!==false],['Sources',creditOpts.showSources!==false]] as const){
    const item=byName.get(name);
    const heading=byName.get(name+' Heading');
    if(!item){
      if(heading) patches.set(heading.id,{x:heading.x,y:heading.y,w:heading.w,h:heading.h,visible:false});
      continue;
    }
    if(heading) patches.set(heading.id,{x:heading.x,y:heading.y,w:heading.w,h:heading.h,visible:false});
    if(!enabled || !caption(item).trim()){
      patches.set(item.id,{x:item.x,y:item.y,w:item.w,h:item.h,visible:false});
      continue;
    }
    const label=caption(heading);
    const text=(label?label+' · ':'')+caption(item).trim();
    const height=Math.max(4.5,textHeight(text,w,7.5));
    foot-=height;
    set(name,foot,height,{size:7.5,wrap:true,text,color:creditColor,bold:false,visible:true});
    foot-=1.5;
  }
  const shortPanel=(bottom-top)<130;
  const title=byName.get('Title');
  const titlePt=shortPanel?15:20;
  const titleTop=shortPanel?top+2:top+4;
  const titleHeight=Math.max(shortPanel?8:11,(title?.h??8)*(shortPanel?1.0:1.18),textHeight(caption(title),w,titlePt,true));
  set('Title',titleTop,titleHeight,{size:titlePt,bold:true,wrap:true});
  const rule=titleTop+titleHeight+2;
  set('Panel Rule',rule,1);
  const cy=inside?main.y+mainH-11:foot-(shortPanel?10:12);
  // Match optical centers of the N glyph + arrow and both scale rows.
  const arrow=byName.has('North Arrow')?12:0;
  const barWidth=inside?Math.min(54,Math.max(36,main.w*0.32)):w-(arrow?arrow+6:0);
  const left=inside?main.x+5:x;
  set('Scale Box',cy-8,16,{x:left,w:barWidth,fill:'#ffffff00'});
  set('Scale Bar',cy-7,9,{x:left,w:barWidth});
  set('Scale',cy+2,5,{x:left,w:barWidth,size:8});
  set('North Arrow',cy-9,18,{x:inside?left+barWidth+4:left+w-arrow,w:arrow});
  const legend=byName.get('Legend');
  const legendWrap=Math.min(Math.max(20,w-11),58);
  const locatorTop=rule+(shortPanel?3:6);
  const legendBottom=inside?foot-6:cy-(shortPanel?11:14);
  const hasLocator=byName.has('Locator');
  const tiers=[
    {textSize:11,gap:1,minLocator:32,headerPad:8,legendScale:1.25},
    {textSize:9.5,gap:0.6,minLocator:28,headerPad:7,legendScale:1.1},
    {textSize:8.5,gap:0.4,minLocator:24,headerPad:6,legendScale:1.0},
    {textSize:8,gap:0.3,minLocator:22,headerPad:5,legendScale:0.8},
  ];
  let fitted:{legendHeight:number;legendY:number;room:number;textSize:number}|undefined;
  for(const tier of tiers){
    const rowHeight=legendLabels.reduce((sum,label)=>sum+textHeight(label,legendWrap,tier.textSize)+tier.gap,0);
    const legendHeight=legend?Math.max(shortPanel?18:22,legend.h*tier.legendScale,tier.headerPad+rowHeight):0;
    const legendY=hasLocator?legendBottom-legendHeight:locatorTop+(shortPanel?2:6);
    const room=legendY-locatorTop-6;
    if((!hasLocator || room>=tier.minLocator) && legendY>=locatorTop && legendY+legendHeight<=legendBottom+0.01){
      fitted={legendHeight,legendY,room,textSize:tier.textSize};
      break;
    }
  }
  if(!fitted) throw Error('侧栏内容超出可用高度，请缩短图例、来源或改用 locator: "none" / surrounds: "inside"');
  set('Locator',locatorTop,fitted.room);
  set('Legend Box',fitted.legendY,fitted.legendHeight,{fill:'#ffffff00'});
  set('Legend',fitted.legendY,fitted.legendHeight,{textSize:fitted.textSize,wrapWidth:legendWrap});
  return patches;
}

export interface SidebarRankingSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  size: number;
  text: string;
  includeBottom: boolean;
}

/**
 * Compute a non-overlapping sidebar slot below a short legend when no locator map is present.
 * Returns null when the sidebar is already full or a locator is active (never throws).
 */
export function sidebarRankingSlot(
  elements: SheetElement[],
  patches: Map<number, Record<string, unknown>>,
  renderText: (includeBottom: boolean) => string,
  hasBottom = true,
): SidebarRankingSlot | null {
  const byName = new Map(elements.map(e => [e.name, e]));
  if (byName.has('Locator')) return null;
  const rectOf = (name: string): Box | undefined => {
    const e = byName.get(name);
    if (!e) return undefined;
    const p = patches.get(e.id);
    if (p && p.visible === false) return undefined;
    return p
      ? { x: Number(p.x ?? e.x), y: Number(p.y ?? e.y), w: Number(p.w ?? e.w), h: Number(p.h ?? e.h) }
      : e;
  };
  const panel = rectOf('Panel Box');
  const legend = rectOf('Legend');
  if (!panel || !legend) return null;

  const x = panel.x + 4;
  const w = panel.w - 8;
  const slotTop = legend.y + legend.h + 5;
  let slotBottom = panel.y + panel.h - 5;
  for (const name of ['Sources', 'Reference', 'Scale Box', 'Scale Bar', 'Scale', 'North Arrow']) {
    const r = rectOf(name);
    if (r && r.x >= panel.x - 1) {
      slotBottom = Math.min(slotBottom, r.y - 5);
    }
  }
  const availableH = slotBottom - slotTop;
  if (availableH < 22) return null;

  const modes = hasBottom ? [true, false] : [false];
  const sizes = [8.5, 8, 7.5];
  for (const includeBottom of modes) {
    const text = renderText(includeBottom);
    if (!text.trim()) continue;
    for (const size of sizes) {
      const h = Math.ceil((textHeight(text, w, size) + 2) * 10) / 10;
      if (h <= availableH) {
        return { x, y: slotTop, w, h, size, text, includeBottom };
      }
    }
  }
  return null;
}
