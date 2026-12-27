// Paper coordinates in mm. Native elements use the upper-left of their box.
type Box={x:number;y:number;w:number;h:number};
export type SheetElement=Box & {name:string;id:number;kind:Record<string,unknown>};
type Patch=Box & Record<string,unknown>;
// Measure the actual caption in the host font, allowing for differences in
// native glyph advances. RustGIS remains authoritative for the minimum box.
export function measureWrappedLines(text:string,width:number,pt:number,bold=false):string[]{
  const ctx=typeof document==='undefined'?null:document.createElement('canvas').getContext('2d');
  if(ctx) ctx.font=(bold?'bold ':'')+pt+'pt sans-serif';
  const measure=(token:string)=>ctx ? ctx.measureText(token).width*25.4/96 : token.length*pt*25.4/72*(/^[\x20-\x7e]+$/.test(token)?0.58:1);
  const maxW=width*0.96;
  const lines:string[]=[];
  const paragraphs=text.split('\n');
  for(const line of paragraphs){
    let cur='',used=0;
    const tokens=line.match(/[A-Za-z0-9._/'-]+|\s+|./gu)??[];
    for(const token of tokens){
      const adv=measure(token);
      if(used>0&&used+adv>maxW){
        lines.push(cur.trim());
        cur=/^\s+$/.test(token)?'':token;
        used=/^\s+$/.test(token)?0:adv;
        if(used>maxW){
          lines.push(cur.trim());
          cur='';
          used=0;
        }
      }else if(adv>maxW){
        for(const ch of token){
          const ca=measure(ch);
          if(used>0&&used+ca>maxW){lines.push(cur.trim());cur=ch;used=ca;}
          else {cur+=ch;used+=ca;}
        }
      }else{
        cur+=token;
        used+=adv;
      }
    }
    lines.push(cur.trim());
  }
  return lines.length?lines:[''];
}

export function fitTitleTypography(text:string,width:number,basePt:number):{pt:number;lines:string[];hasWidow:boolean}{
  const clean=text.trim();
  if(!clean) return {pt:basePt,lines:[''],hasWidow:false};
  const candidates=Array.from(new Set([basePt,Math.max(13,basePt-2.5),Math.max(12.5,basePt-4.5),12])).filter(p=>p<=basePt);
  const evalPt=(pt:number)=>{
    const lines=measureWrappedLines(clean,width,pt,true).filter(Boolean);
    const last=lines.at(-1)??'';
    const effectiveLast=last.replace(/[\s()（）【】[\]—\-·:：,，。.;；/]+/g,'');
    const hasWidow=lines.length>1 && effectiveLast.length>0 && effectiveLast.length<=2;
    return {pt,lines,hasWidow};
  };
  const scored=candidates.map(evalPt);
  const ideal=scored.find(s=>s.lines.length<=2 && !s.hasWidow);
  if(ideal) return ideal;
  const noWidow=scored.filter(s=>!s.hasWidow).sort((a,b)=>a.lines.length-b.lines.length || b.pt-a.pt)[0];
  if(noWidow) return noWidow;
  return scored.sort((a,b)=>a.lines.length-b.lines.length || b.pt-a.pt)[0];
}

export function textHeight(text:string,width:number,pt:number,bold=false){
  const rows=Math.max(1,measureWrappedLines(text,width,pt,bold).length);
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
  const titleBasePt=shortPanel?15:19;
  const titleFit=fitTitleTypography(caption(title),w,titleBasePt);
  const titlePt=titleFit.pt;
  const titleTop=shortPanel?top+2:top+4;
  const titleHeight=Math.max(shortPanel?8:11,(title?.h??8)*(shortPanel?1.0:1.18),textHeight(caption(title),w,titlePt,true));
  set('Title',titleTop,titleHeight,{size:titlePt,bold:true,wrap:true});
  const rule=titleTop+titleHeight+2;
  set('Panel Rule',rule,1);
  const cy=inside?main.y+mainH-11:foot-(shortPanel?10:12);
  // Match optical centers of the N glyph + arrow and both scale rows.
  const inkPrimary=darkPaper?'#F1F5F9':'#1E293B';
  const inkMuted=darkPaper?'#CBD5E1':'#475569';
  const arrow=byName.has('North Arrow')?12:0;
  const barWidth=inside?Math.min(54,Math.max(36,main.w*0.32)):w-(arrow?arrow+6:0);
  const left=inside?main.x+5:x;
  set('Scale Box',cy-8,16,{x:left,w:barWidth,fill:'#ffffff00'});
  set('Scale Bar',cy-7,9,{x:left,w:barWidth,color:inkPrimary});
  set('Scale',cy+2,5,{x:left,w:barWidth,size:8,color:inkMuted});
  set('North Arrow',cy-9,18,{x:inside?left+barWidth+4:left+w-arrow,w:arrow,fill:inkPrimary,outline:inkPrimary});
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
    const legendY=hasLocator?legendBottom-legendHeight:locatorTop+(shortPanel?2:4);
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

/**
 * Minimalist borderless / no-sidebar publication grid (A4 landscape 297 × 210 mm).
 * Built on top of RustGIS's `classic` layout: hides outer frame, gray sidebar, and
 * verbose default sources/reference boxes, expands the main map frame to ~80% of the sheet,
 * and floats a translucent legend card (bottom-left) + compact scale bar (bottom-right).
 */
export function minimalGrid(
  elements: SheetElement[],
  legendLabels: string[] = [],
  darkPaper = false,
  creditOpts: { showSources?: boolean; showReference?: boolean } = { showSources: false, showReference: false },
) {
  const byName = new Map(elements.map(e => [e.name, e]));
  const main = byName.get('Map Frame');
  if (!main) throw Error('未找到主图框，保留原生版面供检查');

  const pageW = 297;
  const pageH = 210;
  const marginX = 10;
  const contentW = pageW - marginX * 2;
  const patches = new Map<number, Patch>();

  const hide = (item?: SheetElement) => {
    if (item) patches.set(item.id, { x: item.x, y: item.y, w: item.w, h: item.h, visible: false });
  };

  // Hide decorative outer frame, cards, rules, and boxed credit containers
  for (const item of elements) {
    if (/^(?:Frame|Outer Border|Page Border|Panel Box|Panel Rule|Column Rule|Map Card|Banner|Sources Box|Reference Box|Sources Heading|Reference Heading|Footer Rule)$/i.test(item.name)) {
      hide(item);
    }
  }

  // Only render a compact single-line footnote when the user explicitly provided sources or reference
  const creditColor = darkPaper ? '#94A3B8' : '#64748B';
  const showSources = creditOpts.showSources === true && Boolean(caption(byName.get('Sources')).trim());
  const showReference = creditOpts.showReference === true && Boolean(caption(byName.get('Reference')).trim());
  const sourcesEl = byName.get('Sources');
  const referenceEl = byName.get('Reference');
  if (!showSources) hide(sourcesEl);
  if (!showReference) hide(referenceEl);

  let mapBottom = pageH - 10; // 200mm
  if (showSources || showReference) {
    const footY = pageH - 14.5;
    mapBottom = footY - 2.5;
    if (showSources && showReference && sourcesEl && referenceEl) {
      const halfW = (contentW - 6) / 2;
      patches.set(sourcesEl.id, {
        x: marginX, y: footY, w: halfW, h: 4.5,
        size: 7, wrap: true, bold: false, color: creditColor, visible: true,
        text: caption(sourcesEl).trim(),
      });
      patches.set(referenceEl.id, {
        x: marginX + halfW + 6, y: footY, w: halfW, h: 4.5,
        size: 7, wrap: true, bold: false, color: creditColor, visible: true,
        text: caption(referenceEl).trim(),
      });
    } else {
      const active = showSources ? sourcesEl : referenceEl;
      if (active) {
        patches.set(active.id, {
          x: marginX, y: footY, w: contentW, h: 4.5,
          size: 7, wrap: true, bold: false, color: creditColor, visible: true,
          text: caption(active).trim(),
        });
      }
    }
  }

  // Clean top title with widow-line guard
  const title = byName.get('Title');
  const titleFit = fitTitleTypography(caption(title), contentW, 21);
  const titlePt = titleFit.pt;
  const titleY = 8;
  const titleH = title
    ? Math.max(9.5, Math.min(20, textHeight(caption(title), contentW, titlePt, true)))
    : 0;
  if (title) {
    patches.set(title.id, {
      x: marginX, y: titleY, w: contentW, h: titleH,
      size: titlePt, bold: true, wrap: true,
      color: darkPaper ? '#F8FAFC' : '#0F172A',
    });
  }

  // Expanded main Map Frame
  const mapX = marginX;
  const mapY = title ? titleY + titleH + 3 : 10;
  const mapW = contentW;
  const mapH = Math.max(120, mapBottom - mapY);
  patches.set(main.id, { x: mapX, y: mapY, w: mapW, h: mapH });

  const pad = 5;
  const cardFill = darkPaper ? '#0F172AE0' : '#FFFFFFE8';
  const cardStroke = darkPaper ? '#334155' : '#CBD5E1';
  const cardStrokeWidth = darkPaper ? 0.3 : 0.25;
  const inkPrimary = darkPaper ? '#F1F5F9' : '#1E293B';
  const inkMuted = darkPaper ? '#CBD5E1' : '#475569';
  const scaleFill = cardFill;

  // Floating translucent Legend card (bottom-left inside Map Frame)
  const legend = byName.get('Legend');
  const legendBox = byName.get('Legend Box');
  const legendTitleText = String((legend?.kind.Legend as {title?:string})?.title ?? '');
  const compact = legendLabels.length <= 1 && legendLabels.every(label => textHeight(label, 36, 10) < 5)
    && textHeight(legendTitleText, 44, 12, true) < 6;
  const legendCardW = compact ? 52 : 64;
  const legendInnerW = legendCardW - 8;
  const legendWrap = Math.min(Math.max(24, legendInnerW - 8), 48);
  const maxLegendH = Math.min(mapH * 0.56, mapH - 22);
  if (legend) {
    const titleH = legendTitleText.trim() ? textHeight(legendTitleText, legendInnerW, 11, true) + 2.2 : 1.5;
    const tiers = [
      { textSize: 9.5, gap: 0.9, padY: 3.5 },
      { textSize: 8.5, gap: 0.65, padY: 3.0 },
      { textSize: 7.5, gap: 0.45, padY: 2.5 },
    ];
    let fitted: {legendH:number; textSize:number} | undefined;
    for (const tier of tiers) {
      const rowH = legendLabels.length
        ? legendLabels.reduce((sum, label) => sum + Math.max(4.4, textHeight(label, legendWrap, tier.textSize)) + tier.gap, 0)
        : 6;
      const h = Math.max(13, Math.ceil((titleH + rowH + tier.padY) * 10) / 10);
      if (h <= maxLegendH) {
        fitted = { legendH: h, textSize: tier.textSize };
        break;
      }
    }
    if (!fitted) throw Error('悬浮图例过高，请减少类别或缩短标签');
    const boxH = Math.ceil((fitted.legendH + 6) * 10) / 10;
    const boxX = mapX + pad;
    const boxY = mapY + mapH - pad - boxH;
    if (legendBox) {
      patches.set(legendBox.id, {
        x: boxX, y: boxY, w: legendCardW, h: boxH,
        fill: cardFill, stroke: cardStroke, strokeWidth: cardStrokeWidth, visible: true,
      });
    }
    patches.set(legend.id, {
      x: boxX + 4, y: boxY + 3, w: legendInnerW, h: fitted.legendH,
      textSize: fitted.textSize, wrapWidth: legendWrap, color: inkPrimary,
    });
  } else {
    hide(legendBox);
  }

  // Floating compact Scale Bar + North Arrow (bottom-right inside Map Frame)
  const northArrow = byName.get('North Arrow');
  const scaleBox = byName.get('Scale Box');
  const scaleBar = byName.get('Scale Bar');
  const scaleText = byName.get('Scale');
  const arrowW = northArrow ? 11 : 0;
  const barW = 44;
  const innerW = barW + (arrowW ? arrowW + 4 : 0);
  const sBoxW = innerW + 8;
  const sBoxH = 19;
  const sBoxX = mapX + mapW - pad - sBoxW;
  const sBoxY = mapY + mapH - pad - sBoxH;
  if (scaleBox) {
    patches.set(scaleBox.id, {
      x: sBoxX, y: sBoxY, w: sBoxW, h: sBoxH,
      fill: scaleFill, stroke: cardStroke, strokeWidth: cardStrokeWidth, visible: true,
    });
  }
  if (scaleBar) patches.set(scaleBar.id, { x: sBoxX + 4, y: sBoxY + 3, w: barW, h: 8, color: inkPrimary });
  if (scaleText) patches.set(scaleText.id, { x: sBoxX + 4, y: sBoxY + 11.5, w: barW, h: 4.5, size: 7.5, color: inkMuted });
  if (northArrow) patches.set(northArrow.id, { x: sBoxX + 4 + barW + 4, y: sBoxY + 1.5, w: arrowW, h: 16, fill: inkPrimary, outline: inkPrimary });

  // Optional Locator inset (top-right inside Map Frame, well clear of bottom Legend & Scale)
  const locator = byName.get('Locator');
  if (locator) {
    const locW = 54;
    const locH = 38;
    patches.set(locator.id, {
      x: mapX + mapW - pad - locW,
      y: mapY + pad,
      w: locW,
      h: locH,
    });
  }

  return patches;
}

/**
 * Fix non-aligned two-column styles (editorial, modular, panel) where RustGIS natively places
 * Scale Bar / North Arrow overlapping the main Map Frame despite an available right sidebar column.
 * Moves the scale bar group cleanly into the bottom of the right column when space permits.
 */
export function dockSidebarScaleBar(elements: SheetElement[]): Map<number, Patch> {
  const patches = new Map<number, Patch>();
  const byName = new Map(elements.map(e => [e.name, e]));
  const main = byName.get('Map Frame');
  const scaleBar = byName.get('Scale Bar');
  if (!main || !scaleBar) return patches;

  const overlapsMain = (b?: Box) =>
    Boolean(b && b.x < main.x + main.w && b.x + b.w > main.x && b.y < main.y + main.h && b.y + b.h > main.y);
  const northArrow = byName.get('North Arrow');
  if (!overlapsMain(scaleBar) && !overlapsMain(northArrow)) return patches;

  // Detect a dedicated right sidebar column outside the main Map Frame
  const panel = byName.get('Panel Box');
  const legendBox = byName.get('Legend Box');
  const columnRule = byName.get('Column Rule');
  const colAnchor =
    (panel && panel.x >= main.x + main.w + 1 ? panel : undefined)
    ?? (legendBox && legendBox.x >= main.x + main.w + 1 ? legendBox : undefined)
    ?? (columnRule && columnRule.x >= main.x + main.w + 1 ? columnRule : undefined);
  if (!colAnchor || colAnchor.w < 40) return patches;

  const inset = panel && colAnchor === panel ? 4 : 0;
  const colX = colAnchor.x + inset;
  const colW = colAnchor.w - inset * 2;

  // Determine the lowest occupied element in the right column above the scale bar
  let occupiedBottom = main.y;
  for (const el of elements) {
    if (el.x < colAnchor.x - 1) continue;
    if (/^(?:Panel Box|Frame|Outer Border|Page Border|Background|Sources Box|Reference Box|Sources Heading|Sources|Reference Heading|Reference|Scale Box|Scale Bar|Scale|North Arrow)$/i.test(el.name)) {
      continue;
    }
    occupiedBottom = Math.max(occupiedBottom, el.y + el.h);
  }

  // Determine the bottom limit of the right column (above any footer / sidebar credits)
  let colBottom = panel && colAnchor === panel ? panel.y + panel.h - 4 : main.y + main.h;
  for (const el of elements) {
    if (/^(?:Sources Box|Reference Box)$/i.test(el.name)) {
      colBottom = Math.min(colBottom, el.y - 3);
    } else if (panel && colAnchor === panel && el.x >= panel.x - 1 && /^(?:Sources Heading|Sources|Reference Heading|Reference)$/i.test(el.name)) {
      colBottom = Math.min(colBottom, el.y - 3);
    }
  }

  const blockH = northArrow ? 18 : 14;
  if (colBottom - occupiedBottom < blockH + 4) return patches;

  const cy = colBottom - (northArrow ? 9 : 7);
  const arrowW = northArrow ? 12 : 0;
  const barW = colW - (arrowW ? arrowW + 6 : 0);
  const scaleBox = byName.get('Scale Box');
  const scaleText = byName.get('Scale');

  if (scaleBox) patches.set(scaleBox.id, { x: colX, y: cy - 8, w: barW, h: 16, fill: '#ffffff00' });
  patches.set(scaleBar.id, { x: colX, y: cy - 7, w: barW, h: 9 });
  if (scaleText) patches.set(scaleText.id, { x: colX, y: cy + 2, w: barW, h: 5, size: 8 });
  if (northArrow) patches.set(northArrow.id, { x: colX + colW - arrowW, y: cy - 9, w: arrowW, h: 18 });

  return patches;
}
