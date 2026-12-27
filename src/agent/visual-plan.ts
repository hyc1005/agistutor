import { isGnssFocus } from './gis-primitives/gnss-lesson.ts';
import { recipe, type Focus } from './gis-diagrams/water.ts';

export function resolveWaterTurn(args:Props,turn?:TeachingTurn):Props{
  if(!turn||args.mode!==undefined||args.subject!=='cycle'||args.html!==undefined||args.scene!==undefined)return args;
  const q=turn.question;
  if(!/水循环|硬化|不透水|停车场|植被|砍伐|树少|森林|地下水|河水位|含水层|水蒸气|凝结|云滴|形成降水/.test(q))return args;
  const focus:Focus=/硬化|不透水|停车场/.test(q)?'urban':
    /植被|砍伐|树少|森林/.test(q)?'cover':
    /地下水|河水位|含水层/.test(q)?'river':
    /水蒸气|凝结|云滴|形成降水/.test(q)?'cloud':'cycle';
  const {subject,intensity,...rest}=args;
  return {...rest,mode:'scene',scene:recipe(focus)};
}
import type { SurveyGnssGeometryProps } from './gis-primitives/types.ts';
import type { IdwSurfaceProps, VariogramCurveProps } from './gis-widgets/types.ts';
import { analysisFor, type Scene } from './gis-widgets/experiment.ts';

type Props = Record<string, unknown>;
type Lesson = {
  title: string;
  scene: Scene;
  probeX: number;
  relationship: 'inverseDistance' | 'powerRatio' | 'weightedMean' | 'localExtremum' | 'groupShare';
  control: 'probeX' | 'power' | 'observation' | 'subset';
  question: string;
};

export const idwPlans = {
  distance: {title:'距离怎样改变权重？', scene:'pair', probeX:30, relationship:'inverseDistance',
    control:'probeX', question:'距离翻倍，权重会怎样变？'},
  power: {title:'幂指数怎样改变估值？', scene:'pair', probeX:30, relationship:'powerRatio',
    control:'power', question:'为什么幂次增大，估值不一定增大？'},
  hand: {title:'怎样手算插值？', scene:'symmetric', probeX:50, relationship:'weightedMean',
    control:'observation', question:'只改变一个观测值，估值会变多少？'},
  bullseye: {title:'牛眼效应从哪里来？', scene:'peak', probeX:65, relationship:'localExtremum',
    control:'subset', question:'闭合高值区一定是真实热点吗？'},
  density: {title:'采样扎堆有什么影响？', scene:'cluster', probeX:50, relationship:'groupShare',
    control:'subset', question:'为什么每点权重变小，整组影响却增大？'},
} as const satisfies Record<string, Lesson>;
export type IdwFocus = keyof typeof idwPlans;

export function isIdwFocus(value: unknown): value is IdwFocus {
  return typeof value === 'string' && Object.hasOwn(idwPlans, value);
}

function record(value: unknown): Props | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Props;
}

// Tool inputs only. Archived cards without a focus retain their original renderer.
export function planIdwProps(raw?: Props): Props | undefined {
  const focus = isIdwFocus(raw?.focus) ? raw.focus
    : raw?.goal === 'calculate' ? 'hand' : raw?.goal === 'explore' ? 'bullseye' : undefined;
  if (!focus) return raw;
  const plan = idwPlans[focus];
  const study = record(raw?.study);
  return {
    probeX: plan.probeX, probeY:50, ...raw, focus,
    study: {scene:plan.scene, ...study},
  };
}

function questionFocus(question: string): IdwFocus | undefined {
  if (/牛眼|靶心/.test(question)) return 'bullseye';
  if (/扎堆|采样密度|分布不均|样点聚集/.test(question)) return 'density';
  if (/幂次|幂指数|指数增大/.test(question)) return 'power';
  if (/手算|等距四点/.test(question)) return 'hand';
  if (/距离.*权重|越近.*越大/.test(question)) return 'distance';
}

export type ExperimentProps = IdwSurfaceProps | VariogramCurveProps;
export type TeachingTurn = {snapshot?:import('./experiment-memory').Snapshot;question: string; previous?: ExperimentProps; gnss?:SurveyGnssGeometryProps; pinned?: boolean; hard?:number};

// Called only after the agent has chosen IDW. No free-text parsing of numeric data.
export function resolveIdwTurn(args: Props, turn: TeachingTurn) {
  const raw = record(args.props);
  if (args.props !== undefined && !raw) return args;
  const {question,pinned} = turn;
  const previous=turn.previous && 'power' in turn.previous ? turn.previous : undefined;
  const focus = isIdwFocus(raw?.focus) ? raw.focus : questionFocus(question);
  const fresh = /换一组|重新采样|新实验|换数据/.test(question) || raw?.inherit === false;
  const continuing = pinned || raw?.inherit === true || /沿用|刚才|继续|上图|这些样点|改成|改为|调到|移开|移离|增大|减小|再看/.test(question);
  const patch = record(raw?.study);
  if (!previous && turn.previous?.study && !fresh && continuing) {
    return {...args,props:{...raw,focus,study:mergeStudy(turn.previous.study,patch)}};
  }
  if (!previous?.study || fresh || !continuing) return focus ? {...args, props:{...raw, focus}} : args;

  const study=mergeStudy(previous.study,patch);
  return {...args, props:{
    ...previous, ...raw, study, focus:focus ?? previous.focus,
    referencePower:(focus ?? previous.focus) === 'power' && (previous.focus !== 'power' || raw?.power !== undefined && raw.power !== previous.power)
      ? previous.power : previous.referencePower,
  }};
}

// Presentation differences such as title, caption or palette do not make a new lesson.
export function idwSignature(p: IdwSurfaceProps) {
  if (!p.study || !isIdwFocus(p.focus)) return undefined;
  const {version,scene,seed,count,scale,noise,edits,reduced} = p.study;
  return JSON.stringify([idwPlans[p.focus].relationship, version, scene, seed, count, scale, noise,
    !!reduced, Object.entries(edits).sort(), p.probeX, p.probeY, p.power,
    p.focus === 'power' ? p.referencePower : null, p.showWeights]);
}

function mergeStudy(base: NonNullable<ExperimentProps['study']>, patch?:Props) {
  if (patch?.scene!==undefined && patch.scene!==base.scene) return {...patch};
  const changed = (['seed','count','scale','noise'] as const).some(k=>patch?.[k]!==undefined && patch[k]!==base[k]);
  return {...base,...patch,manual:{...base.manual,...record(patch?.manual)},
    edits:{...(changed?{}:base.edits),...record(patch?.edits)}};
}

export const variogramPlans = {
  pair:{label:'样点对', title:'两个点怎样算出半平方差？', question:'这对样点应该分到哪个距离组？'},
  group:{label:'距离组', title:'为什么按距离分组？', question:'这一组怎样变成一个经验点？'},
  point:{label:'经验点', title:'一个经验点从哪里来？', question:'为什么要给这些经验点拟合模型？'},
  fit:{label:'拟合', title:'为什么要拟合理论曲线？', question:'拟合出的变程意味着什么？'},
  range:{label:'变程', title:'距离多远时相关性消失？', question:'改变变程，固定距离的协方差怎样变？'},
} as const;
export type VariogramFocus=keyof typeof variogramPlans;
export function isVariogramFocus(x:unknown):x is VariogramFocus {
  return typeof x==='string' && Object.hasOwn(variogramPlans,x);
}
export function planVariogramProps(raw?:Props) {
  const focus=isVariogramFocus(raw?.focus)?raw.focus:
    raw?.goal==='explore'?'pair':raw?.goal==='calculate'?'fit':undefined;
  if(!focus) return raw;
  return {...raw,focus,study:{scene:'smooth',auto:focus==='fit',...record(raw?.study)}};
}
function variogramFocus(q:string):VariogramFocus|undefined {
  if(/变程|协方差|空间相关/.test(q)) return 'range';
  if(/拟合|理论模型/.test(q)) return 'fit';
  if(/经验点|经验半变异|经验.*一个点/.test(q)) return 'point';
  if(/分组|距离组|组宽/.test(q)) return 'group';
  if(/半平方差|样点对|两个样点|点对/.test(q)) return 'pair';
}
export function resolveVariogramTurn(args:Props,turn:TeachingTurn) {
  const raw=record(args.props);
  if(args.props!==undefined && !raw) return args;
  const {previous,question,pinned}=turn;
  const prior=previous && 'range' in previous ? previous : undefined;
  const focus=isVariogramFocus(raw?.focus)?raw.focus:variogramFocus(question);
  const inherit=previous?.study && raw?.inherit!==false && !/换一组|重新采样|新实验|换数据/.test(question) &&
    (pinned || raw?.inherit===true || (prior?.focus && focus) || /沿用|刚才|继续|上图|这些样点|改成|改为|调到|这对|这一组/.test(question));
  if(!inherit || !previous?.study) return focus?{...args,props:{...raw,focus}}:args;
  const patch=record(raw?.study);
  const study:Props=mergeStudy(previous.study,patch);
  const next=focus??prior?.focus??'pair';
  if(raw?.range!==undefined && record(patch?.manual)?.range===undefined)
    study.manual={...record(study.manual),range:raw.range};
  if(next==='fit' && prior?.focus!=='fit' && patch?.auto===undefined) study.auto=true;
  // A question about the fitted range must not silently revert to the manual curve.
  if(next==='range' && prior?.focus==='fit' && prior.study?.auto && !patch && raw?.range===undefined &&
     /拟合.*变程|自动.*变程/.test(question)){
    const {auto,bins}=analysisFor(prior.study,prior.width,prior.pair);
    if(auto && auto.partialSill>1e-6 && auto.range>bins[0].h && auto.range<150) study.manual={...auto};
    else return {...args,props:{...prior,focus:'fit'}};
  }
  const replacePair=patch && (['group','scene','count','seed','scale','noise','reduced'] as const)
    .some(k=>patch[k]!==undefined && patch[k]!==previous.study?.[k]);
  return {...args,props:{...prior,pair:replacePair?undefined:prior?.pair,...raw,focus:next,study}};
}

export function experimentSignature(p:ExperimentProps) {
  if('power' in p) return idwSignature(p);
  if(!p.study || !p.focus) return undefined;
  const {scene,seed,count,scale,noise,edits,reduced,manual,auto,group}=p.study;
  return JSON.stringify(['variogram',p.focus,scene,seed,count,scale,noise,!!reduced,Object.entries(edits).sort(),
    group,p.width,p.pair,manual,auto,p.distance]);
}

export function resolveGnssTurn(args:Props,turn:TeachingTurn) {
  const raw=record(args.props);
  if((args.props!==undefined && !raw) || (raw?.mode && raw.mode!=='gnss_trilateration_dop')) return args;
  const {question:q,gnss}=turn;
  const focus=isGnssFocus(raw?.focus)?raw.focus:
    /[GHT]DOP|精度因子/i.test(q)?'dop':
    /椭圆|长轴|短轴|主轴/.test(q)?'ellipse':
    /集中|聚簇|扎堆|星位分布|卫星分布/.test(q)?'cluster':
    /不确定区域|测距带|测距有误差|测距误差.*区域/.test(q)?'bands':
    /测距.*(位置|定位)|三边定位|测距交会/.test(q)?'circles':undefined;
  const inherit=gnss && raw?.inherit!==false && !/换一组|新实验|重新开始/.test(q) &&
    (raw?.inherit===true || (gnss.focus && focus) || /沿用|继续|刚才|上图|旋转/.test(q));
  if(!inherit) return focus?{...args,props:{...raw,focus}}:args;
  return {...args,props:{...gnss,...raw,focus:focus??gnss.focus}};
}
