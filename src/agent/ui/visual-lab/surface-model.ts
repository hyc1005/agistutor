import {DEFAULT_GEOSTAT_SAMPLES as samples,estimateIDW} from '../../../geostat-math.ts';
export {samples};
export const values=samples.map(s=>s.z);
export const lo=Math.min(...values),hi=Math.max(...values);
export const levels=Array.from({length:8},(_,i)=>lo+2+i*3);
export function field(power:number,n:number, points=samples){
  const data=new Float64Array((n+1)**2);
  for(let y=0;y<=n;y++) for(let x=0;x<=n;x++)
    data[y*(n+1)+x]=estimateIDW(x*100/n,100-y*100/n,points,power).value;
  return {data,n};
}

// Split each cell on the same diagonal to resolve saddle crossings consistently.
export function contours({data,n}:ReturnType<typeof field>, thresholds=levels){
  const paths=thresholds.map(()=>'');
  const labels:{x:number,y:number,z:number}[]=[];
  const used=new Set<number>();
  const point=(a:number,b:number,z:number)=>{
    const f=(z-data[a])/(data[b]-data[a]);
    const x=(1-f)*(a%(n+1))+f*(b%(n+1));
    const y=(1-f)*Math.floor(a/(n+1))+f*Math.floor(b/(n+1));
    return (x*360/n).toFixed(2)+' '+(y*360/n).toFixed(2);
  };
  function triangle(a:number,b:number,c:number){
    const min=Math.min(data[a],data[b],data[c]),max=Math.max(data[a],data[b],data[c]);
    for(let k=0;k<thresholds.length;k++){
      const z=thresholds[k];
      if(z<=min||z>max)continue;
      const ab=(data[a]<z)!==(data[b]<z),bc=(data[b]<z)!==(data[c]<z);
      const start=ab?point(a,b,z):point(a,c,z);
      paths[k]+='M'+start+'L'+(bc?point(b,c,z):point(c,a,z));
      if(thresholds===levels&&k%2===0&&!used.has(z)){
        const [x,y]=start.split(' ').map(Number);
        if(x<16||x>344||y<30||y>330)continue;
        if(samples.some(s=>Math.abs(s.x*3.6-x)<38&&Math.abs((100-s.y)*3.6-6-y)<20))continue;
        if(labels.some(l=>Math.hypot(l.x-x,l.y-y)<36))continue;
        labels.push({x,y,z});
        used.add(z);
      }
    }
  }
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const a=y*(n+1)+x,b=a+n+1;
    triangle(a,a+1,b+1);
    triangle(a,b,b+1);
  }
  return {paths,labels};
}
