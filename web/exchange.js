"use strict";
const intervals=new Set([15,60,240,1440]);
function normalizeOHLC(payload){
 if(!payload||!Array.isArray(payload.error)||payload.error.length||!payload.result)return [];
 const entries=Object.entries(payload.result).filter(([k,v])=>k!=="last"&&Array.isArray(v));
 if(entries.length!==1)return [];
 const seen=new Set(),out=[];
 for(const row of entries[0][1]){
  if(!Array.isArray(row)||row.length<7||[0,1,2,3,4,6].some(i=>row[i]==null||String(row[i]).trim()===""))continue;
  const [t,o,h,l,c,,v]=row.map(Number);
  if(![t,o,h,l,c,v].every(Number.isFinite)||t<=0||l<=0||o<l||o>h||c<l||c>h||v<0||seen.has(t))continue;
  seen.add(t);out.push({t,o,h,l,c,v});
 }
 return out.sort((a,b)=>a.t-b.t);
}
if(typeof module!=="undefined")module.exports={normalizeOHLC};
if(typeof window!=="undefined"){
 const el=id=>document.getElementById(id),canvas=el("candles"),frame=el("candle-frame"),ctx=canvas.getContext("2d");
 const money=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
 const vol=new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:2});
 const css={rise:"#54e6ac",fall:"#ff7894",grid:"#26354e",text:"#a3b8d8",light:"#dce8ff"};
 const pct=x=>(x>0?"+":"")+x.toFixed(2)+"%";
 let period=60,data=[],pointer=-1,view=[],gate=0,loader=null;
 const cached=new Map();
 const time=t=>new Date(t*1000).toISOString().slice(0,16).replace("T"," ")+" UTC";
 function readout(c){
  el("ohlc").textContent=c?"O "+money.format(c.o)+"    H "+money.format(c.h)+"    L "+money.format(c.l)+"    C "+money.format(c.c)+"    V "+vol.format(c.v)+" SOL":"Waiting for real market data";
 }
 function paint(){
  const w=Math.floor(frame.clientWidth),h=Math.floor(frame.clientHeight);if(w<50||h<50)return;
  const scale=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);}
  ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,w,h);
  const left=9,right=w-65,top=14,main=h-78,volTop=h-67,bottom=h-27;
  const count=w<450?43:w<800?62:84;view=data.slice(-count);
  if(!view.length){readout(null);return;}
  const lo=Math.min(...view.map(r=>r.l)),hi=Math.max(...view.map(r=>r.h)),pad=Math.max((hi-lo)*.10,hi*.001);
  const min=lo-pad,max=hi+pad,y=p=>top+(max-p)/(max-min)*(main-top);
  const step=(right-left)/view.length,x=i=>left+(i+.5)*step;
  ctx.font="10px ui-monospace, monospace";ctx.fillStyle=css.text;ctx.textBaseline="middle";
  for(let i=0;i<=5;i++){const p=min+(max-min)*i/5,py=y(p);ctx.strokeStyle=css.grid;ctx.beginPath();ctx.moveTo(left,py);ctx.lineTo(right,py);ctx.stroke();ctx.fillText(money.format(p),right+8,py);}
  for(let i=0;i<5;i++){const j=Math.round((view.length-1)*i/4),xx=x(j);ctx.strokeStyle=css.grid;ctx.beginPath();ctx.moveTo(xx,top);ctx.lineTo(xx,bottom);ctx.stroke();const d=time(view[j].t);const label=period<=60?d.slice(11,16):d.slice(5,10);ctx.fillText(label,Math.max(left,Math.min(right-34,xx-12)),h-12);}
  ctx.strokeStyle=css.grid;ctx.beginPath();ctx.moveTo(left,volTop);ctx.lineTo(right,volTop);ctx.stroke();ctx.fillText("VOL",right+8,volTop+8);
  const vMax=Math.max(1,...view.map(r=>r.v)),cw=Math.max(2,Math.min(11,step*.68));
  view.forEach((c,i)=>{ctx.fillStyle=ctx.strokeStyle=c.c>=c.o?css.rise:css.fall;const xx=x(i);
   ctx.beginPath();ctx.moveTo(xx,y(c.h));ctx.lineTo(xx,y(c.l));ctx.stroke();
   ctx.fillRect(xx-cw/2,y(Math.max(c.o,c.c)),cw,Math.max(1.3,Math.abs(y(c.o)-y(c.c))));
   ctx.globalAlpha=.42;const vh=c.v/vMax*(bottom-volTop-3);ctx.fillRect(xx-cw/2,bottom-vh,cw,vh);ctx.globalAlpha=1;
  });
  const last=view.at(-1),ly=y(last.c);ctx.strokeStyle="#68dbbf";ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(left,ly);ctx.lineTo(right,ly);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle="#245d54";ctx.fillRect(right+2,ly-8,61,16);ctx.fillStyle="#e6fff5";ctx.fillText(money.format(last.c),right+7,ly);
  const target=pointer>=0?view[Math.min(pointer,view.length-1)]:last;
  if(pointer>=0){const xx=x(Math.min(pointer,view.length-1));ctx.strokeStyle="#bbc9e6";ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(xx,top);ctx.lineTo(xx,bottom);ctx.stroke();ctx.setLineDash([]);}
  readout(target);el("candle-stamp").textContent=(pointer<0?"Latest closed candle: ":"Selected candle: ")+time(target.t);
 }
 async function load(p,force=false){
  if(!intervals.has(p))return;
  period=p;pointer=-1;const token=++gate;loader?.abort();
  for(const b of document.querySelectorAll("[data-period]"))b.setAttribute("aria-pressed",String(+b.dataset.period===p));
  const overlay=el("candle-overlay");overlay.hidden=false;overlay.textContent="Loading market history…";el("spot-price").textContent="—";el("spot-delta").textContent="Awaiting candles";el("spot-delta").className="";el("candle-stamp").textContent="";data=[];paint();
  try{
   const entry=cached.get(p);
   if(!force&&entry&&Date.now()-entry.at<60000){data=entry.rows;}
   else{
    loader=new AbortController();const bc=loader;
    const timeout=setTimeout(()=>bc.abort(),11500);let r,parsed;
    try{r=await fetch("https://api.kraken.com/0/public/OHLC?pair=SOLUSD&interval="+p,{signal:bc.signal,credentials:"omit",referrerPolicy:"no-referrer"});if(!r.ok)throw Error();parsed=normalizeOHLC(await r.json()).slice(0,-1);}finally{clearTimeout(timeout);}
    if(token!==gate)return;
    if(parsed.length<2)throw Error();data=parsed;cached.set(p,{at:Date.now(),rows:data});
   }
   const last=data.at(-1),prior=data.at(-2),d=(last.c/prior.c-1)*100;
   el("spot-price").textContent="$"+money.format(last.c);
   el("spot-delta").textContent=pct(d)+" vs prior close";el("spot-delta").className=d<0?"negative":"positive";
   overlay.hidden=true;paint();
  }catch{if(token===gate){data=[];overlay.hidden=false;overlay.textContent="Kraken candle data is unavailable. Use Refresh to try again.";readout(null);}}
 }
 canvas.addEventListener("pointermove",e=>{if(!view.length)return;const z=e.clientX-canvas.getBoundingClientRect().left;pointer=Math.max(0,Math.min(view.length-1,Math.floor((z-9)/(canvas.clientWidth-74)*view.length)));paint();});
 canvas.addEventListener("pointerleave",()=>{pointer=-1;paint();});
 canvas.addEventListener("keydown",e=>{if(!view.length||!["ArrowLeft","ArrowRight"].includes(e.key))return;e.preventDefault();pointer=Math.max(0,Math.min(view.length-1,(pointer<0?view.length-1:pointer)+(e.key==="ArrowLeft"?-1:1)));paint();});
 for(const b of document.querySelectorAll("[data-period]"))b.addEventListener("click",()=>load(+b.dataset.period));
 el("candle-reload").addEventListener("click",()=>load(period,true));
 new ResizeObserver(paint).observe(frame);
 window.addEventListener("poolview",e=>{const s=e.detail,box=el("watch-list");box.replaceChildren();
  el("watch-source").textContent=s.source==="sample"?"SAMPLE DATA":s.source==="live"?"DEX SCREENER":s.source==="cg"?"COINGECKO":"IMPORTED DATA";
  if(!s.list.length){const p=document.createElement("p");p.className="description";p.textContent="No matching pools.";box.append(p);}
  for(const r of s.list){const b=document.createElement("button");b.type="button";b.className="watch-row";b.dataset.pool=String(s.all.indexOf(r));b.setAttribute("aria-pressed","false");const n=document.createElement("span"),m=document.createElement("small"),d=document.createElement("span");n.textContent=r.pair;m.textContent=(r.dex?r.dex+" · ":"")+vol.format(r.volume)+" USD vol";m.className="watch-meta";n.append(m);d.textContent=pct(r.change);d.className=r.change<0?"negative":"positive";b.append(n,d);b.addEventListener("click",()=>el("focus-title").scrollIntoView({block:"nearest",behavior:"smooth"}));box.append(b);}
  const selected=document.querySelector(".pair-pick[aria-pressed=true]");if(selected){const current=[...box.children].find(b=>b.dataset.pool===selected.dataset.pool);current?.setAttribute("aria-pressed","true");}
 });
 window.refreshTerminal();load(60);
}
