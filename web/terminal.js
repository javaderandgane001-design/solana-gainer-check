"use strict";
const get = id=>document.getElementById(id);
const cash = new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:2});
const change=n=>(n>0?"+":"")+n.toLocaleString("en-US",{maximumFractionDigits:2})+"%";
let state=null,selected=null;
function cls(n){return n>0?"positive":n<0?"negative":"";}
function svg(tag,attrs={},str){
 const node=document.createElementNS("http://www.w3.org/2000/svg",tag);
 for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
 if(str!==undefined)node.textContent=str;
 return node;
}
function paintFocus(){
 const r=selected;
 for(const [key,val] of Object.entries({"focus-title":r?.pair||"Select a pool","focus-tag":r?(r.liquidity<25000?"THIN LIQUIDITY":"POOL METRICS"):"—","focus-move":r?change(r.change):"—","focus-volume":r?cash.format(r.volume):"—","focus-liq":r?cash.format(r.liquidity):"—"}))get(key).textContent=val;
 get("focus-move").className=r?cls(r.change):"";
 const link=get("focus-link");link.hidden=!r?.url;if(r?.url)link.href=r.url;else link.removeAttribute("href");
 document.querySelectorAll("[data-pool]").forEach(b=>{const active=state.all[Number(b.dataset.pool)]===r;b.setAttribute("aria-pressed",String(active));b.closest("tr")?.classList.toggle("selected",active);});
}
function paintChart(){
 const pane=get("plot");pane.replaceChildren();const rows=state?.list??[];
 if(!rows.length){const p=document.createElement("p");p.className="description";p.style.padding="1rem";p.textContent="No pools to plot.";pane.append(p);return;}
 const w=Math.max(250,Math.floor(pane.clientWidth||300)),h=Math.max(165,Math.floor(pane.clientHeight||220)), left=57,right=w-21,top=20,bottom=h-28;
 const l=n=>Math.log10(Math.max(n,1));let xmin=Math.min(0,...rows.map(r=>r.change)),xmax=Math.max(0,...rows.map(r=>r.change));
 if(xmin===xmax){xmin-=1;xmax+=1;}const pad=(xmax-xmin)*.08;xmin-=pad;xmax+=pad;
 let ymin=Math.floor(Math.min(...rows.map(r=>l(r.liquidity)))),ymax=Math.ceil(Math.max(...rows.map(r=>l(r.liquidity))));if(ymin===ymax)ymax++;
 const x=n=>left+(n-xmin)/(xmax-xmin)*(right-left),y=n=>bottom-(l(n)-ymin)/(ymax-ymin)*(bottom-top);
 const chart=svg("svg",{viewBox:"0 0 "+w+" "+h,role:"group","aria-label":"Select a pool by price change and liquidity"});
 for(let i=0;i<=4;i++){const v=xmin+(xmax-xmin)*i/4,px=x(v);chart.append(svg("line",{x1:px,x2:px,y1:top,y2:bottom,class:"gridline"}));chart.append(svg("text",{x:px,y:bottom+15,"text-anchor":"middle",class:"axis-label"},change(v)));}
 for(let i=0;i<=4;i++){const v=10**(ymin+(ymax-ymin)*i/4),py=y(v);chart.append(svg("line",{x1:left,x2:right,y1:py,y2:py,class:"gridline"}));chart.append(svg("text",{x:left-7,y:py+3,"text-anchor":"end",class:"axis-label"},cash.format(v)));}
 if(xmin<0&&xmax>0)chart.append(svg("line",{x1:x(0),x2:x(0),y1:top,y2:bottom,stroke:"#637695","stroke-dasharray":"3 4"}));
 for(const r of rows){const b=svg("circle",{cx:x(r.change),cy:y(r.liquidity),r:6,class:"dot "+(r.change>=0?"up":"down"),role:"button",tabindex:"0","data-pool":state.all.indexOf(r),"aria-label":r.pair+", "+change(r.change)+", "+cash.format(r.liquidity)+" liquidity"});
 b.append(svg("title",{},r.pair+" | "+change(r.change)+" | "+cash.format(r.liquidity)+" liquidity"));b.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select(r);}});chart.append(b);}
 pane.append(chart);
}
function select(r){if(r){selected=r;paintFocus();}}
document.addEventListener("click",e=>{const b=e.target.closest?.("[data-pool]");if(b&&state)select(state.all[Number(b.dataset.pool)]);});
window.addEventListener("poolview",e=>{
 const old=state?.all;state=e.detail;
 if(old!==state.all||!state.list.includes(selected))selected=state.list[0]??null;
 const tape=get("tape");tape.replaceChildren();
 for(const row of state.list){const item=document.createElement("span"),b=document.createElement("b");item.append(row.pair);b.textContent=change(row.change);b.className=cls(row.change);item.append(b);tape.append(item);}
 get("market-stamp").textContent=state.source==="sample"?"DEMO WORKSPACE":state.fetchedAt?"SNAPSHOT / "+state.fetchedAt.toISOString().slice(11,16)+" UTC":"IMPORTED DATASET";
 paintChart();paintFocus();
});
new ResizeObserver(()=>{if(state){paintChart();paintFocus();}}).observe(get("plot"));
window.refreshTerminal();
