/* Assembly Lab: isolated paired experiments. Uses the existing DES engine. */
'use strict';
importScripts('engine.js?v=20261215e');
const {Engine,clone,prepare}=self.ACSim;
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const sd=a=>a.length>1?Math.sqrt(a.reduce((v,x)=>v+(x-mean(a))**2,0)/(a.length-1)):null;
function variants(input,id){
  const v=[{key:'base',label:'อ้างอิง (ไม่แก้ไข)',config:clone(input)}];
  function add(key,label,edit){const c=clone(input);edit(c);if(JSON.stringify(c)!==JSON.stringify(input))v.push({key,label,config:c});}
  input.stations.forEach((s,i)=>add('ct-'+i,`S${String(i+1).padStart(2,'0')} ลด CT 10%`,c=>{c.stations[i].ct=Math.max(1,s.ct*.9);}));
  const s=input.stations[id],code=`S${String(id+1).padStart(2,'0')}`;
  if(s.type!=='robot')add('people',`${code} เพิ่มคน 1`,c=>{c.stations[id].workers=Math.min(8,s.workers+1);});
  if(s.type!=='manual')add('machine',`${code} เพิ่มเครื่อง 1`,c=>{c.stations[id].machines=Math.min(8,s.machines+1);});
  if(s.type==='hybrid'&&s.workers<8&&s.machines<8)add('pair',`${code} เพิ่มคนและเครื่องอย่างละ 1`,c=>{c.stations[id].workers++;c.stations[id].machines++;});
  add('ct20',`${code} ลด CT 20%`,c=>{c.stations[id].ct=Math.max(1,s.ct*.8);});
  return v;
}
function guard(input){const c=prepare(input);if(!(c.duration>0))throw Error('เวลาผลิตสุทธิต้องมากกว่า 0');const bound=c.stations.reduce((a,s)=>a+Math.ceil(c.duration/(s.actualCT||s.ct))* (s.type==='robot'?s.machines:s.type==='manual'?s.workers:Math.min(s.workers,s.machines)),0);if(bound>100000)throw Error('ขนาดงานทดลองสูงเกินขีดจำกัดของชุดวิเคราะห์ (100,000 รอบงานโดยประมาณต่อการรัน) กรุณาลดเวลาหรือจำนวนทรัพยากร');}
function sample(input,seed){const c=clone(input);c.seed=seed;guard(c);const e=new Engine(c);const s=e.run();if(!s.finished||s.started!==s.good+s.scrap+s.wip)throw Error('สมดุลชิ้นงานไม่ผ่าน');return {seed,good:s.good,throughput:s.throughput,wip:s.wip,lead:s.lead,nominal:s.bottleneck,demand:s.demand,scrap:s.scrap};}
self.onmessage=ev=>{try{const {input,id,reps}=ev.data;if(!input||input.stations?.length!==8||!Number.isInteger(id)||id<0||id>7||![1,5,10].includes(reps))throw Error('ข้อมูลการทดลองไม่ถูกต้อง');const vs=variants(input,id);vs.forEach(v=>guard(v.config));const seeds=Array.from({length:reps},(_,i)=>(Number(input.seed)+i)>>>0);const rows=[];let done=0;for(const v of vs){const samples=seeds.map(seed=>{const s=sample(v.config,seed);self.postMessage({type:'progress',done:++done,total:vs.length*reps});return s;});const base=rows[0]?.samples||samples;const gains=samples.map((s,i)=>s.good-base[i].good);rows.push({key:v.key,label:v.label,config:v.config,samples,good:mean(samples.map(s=>s.good)),gain:mean(gains),gainSD:sd(gains),gainMin:Math.min(...gains),gainMax:Math.max(...gains),throughput:mean(samples.map(s=>s.throughput).filter(Number.isFinite)),wip:mean(samples.map(s=>s.wip)),lead:mean(samples.map(s=>s.lead).filter(Number.isFinite)),leadN:samples.filter(s=>Number.isFinite(s.lead)).length,targetHits:samples.filter(s=>s.good>=s.demand).length});}self.postMessage({type:'result',rows,seeds});}catch(e){self.postMessage({type:'error',message:String(e.message||e)});}};
