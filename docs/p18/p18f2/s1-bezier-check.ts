// Isolated S1 CPU prototype: precomputed cubic controls versus current CPU route function at equal linear anchor progress.
// Fixed 0.5 screen px and 1 degree limits are in EXPERIMENT-PROTOCOL.md; this does not exercise a Webview renderer.
import { readFileSync } from 'node:fs';
import { bezierCommands, type Side } from '../../../src/shared/edgeRoute';
type Cmd = { c:string; p:number[] }; type Route={id:string;cmds:Cmd[]};
const data=JSON.parse(readFileSync(process.argv[2],'utf8')).probes['snapshot.mjs'];
const a=new Map<string,Route>(data.symbol.routes.filter((r:Route)=>r.cmds).map((r:Route)=>[r.id,r]));
const b=new Map<string,Route>(data.file.routes.filter((r:Route)=>r.cmds).map((r:Route)=>[r.id,r]));
const zoom=data.symbol.geometry.viewport.zoom;
const side=(x:number,y:number,cx:number,cy:number):Side|null=>{
  const dx=cx-x,dy=cy-y;if(Math.abs(dx)>1e-8&&Math.abs(dy)<1e-8)return dx>0?'right':'left';
  if(Math.abs(dy)>1e-8&&Math.abs(dx)<1e-8)return dy>0?'bottom':'top';return null;
};
const value=(p:number[],t:number)=>{const u=1-t;return [u*u*u*p[0]+3*u*u*t*p[2]+3*u*t*t*p[4]+t*t*t*p[6],u*u*u*p[1]+3*u*u*t*p[3]+3*u*t*t*p[5]+t*t*t*p[7]]};
const flatten=(r:Route)=>[...r.cmds[0].p,...r.cmds[1].p];
const progress=[0,.1,.25,.5,.75,.9,1], errors:number[]=[], angular:number[]=[];
let shared=0,cubic=0,ambiguousSide=0,endpointModelMismatch=0,eligible=0,failed=0;
const examples:unknown[]=[];
for(const [id,r] of a){const z=b.get(id);if(!z)continue;shared++;
 if(r.cmds.length!==2||z.cmds.length!==2||r.cmds[0].c!=='M'||r.cmds[1].c!=='C'||z.cmds[0].c!=='M'||z.cmds[1].c!=='C')continue;cubic++;
 const x=flatten(r),y=flatten(z),sp=side(x[0],x[1],x[2],x[3]),tp=side(x[6],x[7],x[4],x[5]);
 if(!sp||!tp||sp!==side(y[0],y[1],y[2],y[3])||tp!==side(y[6],y[7],y[4],y[5])){ambiguousSide++;continue;}
 const route=(p:number[])=>bezierCommands(p[0],p[1],sp,p[6],p[7],tp).cmds.flatMap(c=>c.p);
 if([x,y].some(p=>route(p).some((n,i)=>Math.abs(n-p[i])>1e-6))){endpointModelMismatch++;continue;}
 eligible++;let worst=0,worstAngle=0;
 for(const k of progress){const p=x.map((v,i)=>v+(y[i]-v)*k), ref=route(p);for(let j=0;j<=128;j++){const q=value(p,j/128),r=value(ref,j/128);worst=Math.max(worst,Math.hypot(q[0]-r[0],q[1]-r[1])*zoom)}
  const aa=Math.atan2(p[7]-p[5],p[6]-p[4]),bb=Math.atan2(ref[7]-ref[5],ref[6]-ref[4]);worstAngle=Math.max(worstAngle,Math.abs(Math.atan2(Math.sin(aa-bb),Math.cos(aa-bb)))*180/Math.PI);
 }
 errors.push(worst);angular.push(worstAngle);if(worst>.5||worstAngle>1){failed++;if(examples.length<8)examples.push({id,maxErrorPx:worst,maxAngleDeg:worstAngle})}
}
const q=(v:number[],p:number)=>v.length?[...v].sort((x,y)=>x-y)[Math.min(v.length-1,Math.floor(p*v.length))]:null;
console.log(JSON.stringify({zoom,shared,cubic,ambiguousSide,endpointModelMismatch,eligible,failed,maxErrorPx:q(errors,1),p95ErrorPx:q(errors,.95),maxAngleDeg:q(angular,1),examples,note:'fixed viewport zoom; linear anchor interpolation only; not actual transition frames, stroke width, labels, topology changes or lifecycle'},null,2));
