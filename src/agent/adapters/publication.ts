import {dockSidebarScaleBar,minimalGrid,sheetGrid,sidebarRankingSlot,type SheetElement} from './sheet-grid.ts';
import type {RawProjectSnapshot} from './rustgis-bridge';
import type {CommandBudget} from './command-budget';
import {rectsOverlap, type LayoutRect} from './cartographic-layout.ts';
import {formatRankingText,quantitativeRanking,type QuantitativeRanking} from './rustgis-layer-data.ts';

export const publicationStyles = ['aligned','minimal','classic','panel','editorial','modular','banner','poster','edge'];

type Layout = NonNullable<RawProjectSnapshot['layouts']>[number] & {width?:number;height?:number};
type Element = LayoutRect & {name?:string;visible?:boolean;kind?:Record<string,unknown>};

export function elementId(reply:unknown) {
  const row = reply as {element?:unknown;id?:unknown};
  const value = row?.element ?? row?.id ?? reply;
  return typeof value==='number'||typeof value==='string' ? value : undefined;
}

export function layoutReport(layout:Layout) {
  const boxes = (layout.elements ?? []).flatMap(item=>{
    const e=item as Element;
    if(!e || e.visible===false || ![e.x,e.y,e.w,e.h].every(Number.isFinite)) return [];
    const {id,x,y,w,h}=e;
    const kind=Object.keys(e.kind??{})[0];
    const frame=e.kind?.MapFrame as {scale?:number;center?:{x?:number;y?:number}|[number,number]}|undefined;
    const rawCenter=frame?.center;
    const center=Array.isArray(rawCenter)&&rawCenter.length>=2&&Number.isFinite(rawCenter[0])&&Number.isFinite(rawCenter[1])
      ? [Number(rawCenter[0].toFixed(4)), Number(rawCenter[1].toFixed(4))]
      : rawCenter&&typeof rawCenter==='object'&&Number.isFinite((rawCenter as {x?:number}).x)&&Number.isFinite((rawCenter as {y?:number}).y)
        ? [Number(((rawCenter as {x:number}).x).toFixed(4)), Number(((rawCenter as {y:number}).y).toFixed(4))]
        : undefined;
    return [{id,kind,x,y,w,h,...(frame?.scale?{scale:frame.scale}:{}),...(center?{center}:{})}];
  });
  const outside=boxes.filter(e=>e.x<0||e.y<0||e.w<=0||e.h<=0 ||
    (layout.width!=null && e.x+e.w>layout.width+0.01) ||
    (layout.height!=null && e.y+e.h>layout.height+0.01)).map(e=>e.id);
  // Frames, decorative boxes and surrounds intentionally nest in publication layouts.
  const content=boxes.filter(e=>['Legend','Text','DynamicText','NorthArrow','ScaleBar','Table','Chart'].includes(e.kind));
  const review=[];
  for(let i=0;i<content.length;i++){
    for(let j=i+1;j<content.length;j++){
      if(rectsOverlap(content[i],content[j])) review.push([content[i].id,content[j].id]);
    }
  }
  const main=boxes.filter(b=>b.kind==='MapFrame').sort((a,b)=>b.w*b.h-a.w*a.h)[0];
  const overMap=main?content.filter(b=>['ScaleBar','NorthArrow','Legend'].includes(b.kind) && rectsOverlap(main,b)).map(b=>b.id):[];
  return {overMap,name:layout.name,width:layout.width,height:layout.height,units:'mm',boxes,outside,review};
}

export function exportPath(title:string,format:'png'|'svg'|'pdf'='png') {
  const slug=Array.from(title.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'').trim().replace(/\s+/g,'_')).slice(0,48).join('');
  return 'agistutor_'+(slug||'map')+'.'+format;
}

export async function publish(budget:CommandBudget,args:Record<string,unknown>) {
  const defaultLocator=args.focus!==undefined?'inset':'none';
  const {title,name=title,extent,locator=defaultLocator,sources,reference,legendTitle}=args;
  if(typeof title!=='string'||!title.trim()||typeof name!=='string'||!name.trim()) throw Error('缺少标题或版面名称');
  if(!['inset','globe','none'].includes(String(locator))) throw Error('请指定 inset、globe 或 none');
  if(extent!==undefined && (!Array.isArray(extent)||extent.length!==4||!extent.every(Number.isFinite)||
    extent[0]<-180||extent[1]<-90||extent[2]>180||extent[3]>90||extent[0]>=extent[2]||extent[1]>=extent[3]))
    throw Error('范围必须为西、南、东、北经纬度');
  const english=args.language==='en';
  const layout=name.trim();
  const caption=legendTitle??(english?'Legend':'图例');
  const style=args.style??'aligned';
  if(typeof style!=='string' || !publicationStyles.includes(style)) throw Error('未知出版样式');
  const aligned=style==='aligned';
  const minimal=style==='minimal';
  if(args.surrounds!==undefined && (!aligned || !['inside','outside'].includes(String(args.surrounds)))) throw Error('整饰位置仅适用于 aligned，请指定 inside 或 outside');
  budget.reserve(aligned?22:minimal?20:10);
  const response=await budget.runCommand('layout.publication',{
    profile:'a4-landscape',style:aligned?'panel':minimal?'classic':style,legend:{title:caption},name:layout,title:title.trim(),extent,locator,grid:'none',author:'',
    sources,reference,headings:english?['Sources','Reference','Notes']:['数据来源','制图参考','说明']
  }) as {elements?:{kind:string;element:number}[];warnings?:unknown[];scale?:number};
  let elements:SheetElement[]=[];
  let patches=new Map<number,Record<string,unknown>>();
  let rankingInfo:{metricField:string;labelField:string;topCount:number;bottomCount:number}|undefined;
  const extractLegendLabels=(layers:NonNullable<NonNullable<RawProjectSnapshot['maps']>[number]['layers']>)=>
    layers.filter(l=>l.visible!==false).flatMap(layer=>{
      const r=layer.renderer as {
        Unique?:{classes?:[string,unknown][];class_labels?:Record<string,string>;other_label?:string};
        Graduated?:{classes?:{label?:string;min?:number;max?:number}[];breaks?:number[]};
        Proportional?:{field?:string};
        Single?:unknown;
      }|undefined;
      if(r?.Unique){
        return [...(r.Unique.classes??[]).map(([key])=>r.Unique?.class_labels?.[key]??key),r.Unique.other_label].filter((s):s is string=>typeof s==='string');
      }
      if(r?.Graduated){
        const classes=Array.isArray(r.Graduated.classes)?r.Graduated.classes:[];
        if(classes.length)return classes.map(c=>c?.label ||
          (c?.min != null && c.max != null ? c.min+' – '+c.max : '0.0 – 100.0'));
        if(Array.isArray(r.Graduated.breaks)&&r.Graduated.breaks.length)return Array(r.Graduated.breaks.length).fill('0.0 – 100.0');
        if(typeof r.Graduated.classes==='number'&&r.Graduated.classes>0)return Array(Math.min(12,Math.round(r.Graduated.classes))).fill('0.0 – 100.0');
      }
      if(r?.Proportional)return [layer.name??'Proportional', 'Min', 'Max'];
      return layer.name?[layer.name]:[];
    });
  const isDarkRgb=(rgb:unknown)=>Array.isArray(rgb)&&rgb.length>=3&&(rgb[3]===undefined||rgb[3]>128)&&(0.299*rgb[0]+0.587*rgb[1]+0.114*rgb[2])<95;
  if(aligned || minimal){
    let labels:string[]=[];
    let darkPaper=false;
    let ranking:QuantitativeRanking|null=null;
    await budget.confirm(project=>{
      const activeMap=project.maps?.[project.active_map??0];
      const paper=activeMap?.paper;
      elements=(project.layouts?.find(l=>l.name===layout)?.elements??[]) as SheetElement[];
      const panelEl=elements.find(e=>e.name==='Panel Box');
      const panelFill=(panelEl?.kind as {Rect?:{fill?:number[]};Box?:{fill?:number[]}} | undefined)?.Rect?.fill
        ?? (panelEl?.kind as {Box?:{fill?:number[]}} | undefined)?.Box?.fill;
      darkPaper=Array.isArray(panelFill)&&(panelFill[3]===undefined||panelFill[3]>128)
        ? isDarkRgb(panelFill)
        : (activeMap?.basemap==='Midnight'||isDarkRgb(paper));
      const layers=activeMap?.layers??[];
      if(aligned) ranking=quantitativeRanking(layers,{language:english?'en':'zh'});
      labels=extractLegendLabels(layers);
      return elements.length>0;
    });
    const showSources=typeof sources==='string'&&sources.trim().length>0;
    const showReference=typeof reference==='string'&&reference.trim().length>0;
    try {
      patches=minimal
        ? minimalGrid(elements,labels,darkPaper,{showSources,showReference})
        : sheetGrid(elements,labels,args.surrounds==='inside',darkPaper,{showSources,showReference});
    } catch (err) {
      await budget.runCommand('edit.undo',{}).catch(()=>{});
      throw err;
    }
    for(const [element,patch] of patches) {
      await budget.runCommand('layout.update',{layout,element,...patch});
    }
    if(aligned && ranking){
      const r=ranking as QuantitativeRanking;
      const slot=sidebarRankingSlot(
        elements,
        patches,
        includeBottom=>formatRankingText(r,{language:english?'en':'zh',includeBottom}),
        r.bottom.length>0,
      );
      if(slot){
        const added=await budget.runCommand('layout.addElement',{
          layout,kind:'text',text:slot.text,x:slot.x,y:slot.y,w:slot.w,h:slot.h,
        });
        const addedId=elementId(added);
        if(addedId!==undefined){
          await budget.runCommand('layout.update',{
            layout,element:addedId,size:slot.size,wrap:true,bold:false,
            color:darkPaper?'#E2E8F0':'#334155',
          });
        }
        rankingInfo={
          metricField:r.metricField,
          labelField:r.labelField,
          topCount:r.top.length,
          bottomCount:slot.includeBottom?r.bottom.length:0,
        };
      }
    }
    const inset=elements.find(e=>e.name==='Locator');
    if(inset && locator==='inset') await budget.runCommand('layout.frameZoom',{layout,frame:inset.id,to:'full'});
  } else {
    // Fix two-column non-aligned styles (editorial, modular, panel) where RustGIS places Scale Bar over Map Frame
    await budget.confirm(project=>{
      elements=(project.layouts?.find(l=>l.name===layout)?.elements??[]) as SheetElement[];
      return elements.length>0;
    });
    patches=dockSidebarScaleBar(elements);
    for(const [element,patch] of patches) {
      await budget.runCommand('layout.update',{layout,element,...patch});
    }
  }
  const legend=response?.elements?.find(e=>e.kind==='legend');
  if(legend) await budget.runCommand('layout.update',{
    layout,element:legend.element,allClasses:true,hideOther:false,
    showLayerNames:args.showLayerNames!==false
  });
  await budget.runCommand('layout.activate',{layout});
  await budget.confirm(project=>!!project.layouts?.some(l=>l.name===layout && l.elements?.length &&
    (!patches.size || Array.from(patches).every(([id,p])=>{
      const e=(l.elements as SheetElement[]).find(item=>item.id===id);
      return e && (['x','y','w','h'] as const).every(k=>Math.abs(e[k]-Number(p[k]))<0.05);
    })) &&
    (!legend || l.elements.some(item=>{
      const e=item as {id?:number;kind?:{Legend?:{title?:string;show_layer_names?:boolean}}};
      const key=e.kind?.Legend;
      return e.id===legend.element && key?.title===caption && (key?.show_layer_names??true)===(args.showLayerNames!==false);
    }))));
  return {layout,style,scale:response?.scale,warnings:response?.warnings??[],elements:response?.elements,...(rankingInfo?{ranking:rankingInfo}:{})};
}
