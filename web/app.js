"use strict";
const sample = [
["DEMO-A/SOL",27.4,1830,7400],["DEMO-B/USDC",19.2,322000,89500],["DEMO-C/SOL",16.7,72300,58000],["DEMO-D/USDC",12.8,884000,246000],["DEMO-E/SOL",9.6,31200,19000],["DEMO-F/USDC",5.9,173000,67000],["DEMO-G/SOL",3.1,48200,45000],["DEMO-H/USDC",1.8,9600,14500],["DEMO-I/SOL",-2.6,68200,104000],["DEMO-J/USDC",-7.4,15100,23100]
].map(([pair,change,volume,liquidity])=>({pair,change,volume,liquidity}));
const el = id => document.getElementById(id);
const fmt = new Intl.NumberFormat("en-US",{maximumFractionDigits:1,notation:"compact"});
const money = n => "$"+fmt.format(n);
const pct = n => (n>0?"+":"")+String(Math.round(n*100)/100)+"%";
let data=sample, source="sample", sortKey="change", dir=-1, fetchedAt=null;
function validate(pair,c,v,l){const raw=[c,v,l];if(typeof pair!=="string"||!pair.trim()||pair.length>100||raw.some(z=>z===null||z===undefined||String(z).trim()===""))throw Error("Every pool needs a pair name and all three metrics.");const [change,volume,liquidity]=raw.map(Number);if(![change,volume,liquidity].every(Number.isFinite)||volume<0||liquidity<0)throw Error("Price change, volume and liquidity must be valid numbers.");return {pair:pair.trim(),change,volume,liquidity};}
function parse(text){
 if(!text.trim()||text.length>600000)throw Error("Input is empty or too large.");
 if(text.trim().startsWith("{")){
  const obj=JSON.parse(text);if(!Array.isArray(obj.data))throw Error("The JSON file needs a data array.");
  const pools=obj.data.filter(p=>typeof p?.id==="string"&&p.id.startsWith("solana_"));
  if(!pools.length)throw Error("No Solana pool IDs were found in this dataset.");
  return pools.slice(0,10).map(p=>{const a=p.attributes;return validate(a?.name,a?.price_change_percentage?.h24,a?.volume_usd?.h24,a?.reserve_in_usd);});
 }
 const lines=text.trim().replace(/^\uFEFF/,"").split(/\r?\n/).filter(s=>s.trim());
 if(lines.shift()?.toLowerCase().replaceAll(" ","")!=="pair,change24h,volume24h,liquidity")throw Error("Use the exact four CSV column headers in the example.");
 if(!lines.length)throw Error("Add at least one data row.");
 return lines.slice(0,10).map((s,i)=>{const parts=s.split(",");if(parts.length!==4)throw Error("Row "+(i+1)+" must have four columns.");return validate(...parts);});
}
function readDex(payload){
 if(!Array.isArray(payload?.pairs))return [];
 const pairs=new Map();
 for(const p of payload.pairs){
  if(p?.chainId!=="solana"||typeof p.pairAddress!=="string"||!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(p.pairAddress)||pairs.has(p.pairAddress))continue;
  try {const r=validate((p.baseToken?.symbol??"")+" / "+(p.quoteToken?.symbol??""),p.priceChange?.h24,p.volume?.h24,p.liquidity?.usd);
   if(!p.baseToken?.symbol||!p.quoteToken?.symbol)continue;
   pairs.set(p.pairAddress,{...r,url:"https://dexscreener.com/solana/"+p.pairAddress,dex:typeof p.dexId==="string"?p.dexId.slice(0,30):""});
  } catch{}
 }
 return [...pairs.values()].sort((a,b)=>b.liquidity-a.liquidity).slice(0,10);
}
function makeRecap(list, kind, asOf){
 if(!list.length)return "no rows match this filter";
 const mover=list.reduce((a,b)=>b.change>a.change?b:a), busy=list.reduce((a,b)=>b.volume>a.volume?b:a);
 const name=a=>a.pair.toLowerCase().replace(/[^a-z0-9 /_-]/g,"").slice(0,28)||"pool";
 return (kind==="sample"?"demo data only\n\n":(kind==="live"||kind==="cg")&&asOf?(kind==="cg"?"coingecko snapshot ":"dex screener snapshot ")+asOf.toISOString().slice(0,16).replace("T"," ")+" utc\n\n":"")+
 "solana pool check\n\n"+
 "top price move in this list "+name(mover)+" at "+pct(mover.change)+" with "+money(mover.liquidity)+" liquidity\n"+
 "most 24h volume "+name(busy)+" at "+money(busy.volume)+"\n\n"+
 (mover===busy?"one pool leads both metrics":"the biggest price move and the most traded pool were not the same");
}
function render(){
 const list=data.filter(r=>!el("thin").checked||r.liquidity<25000).sort((a,b)=>dir*(a[sortKey]-b[sortKey]));
 el("source").textContent=source==="sample"?"Sample data":source==="live"?"DEX Screener":source==="cg"?"CoinGecko":"Imported data";
 const bestMove=data.reduce((a,b)=>!a||b.change>a.change?b:a,null),bestVol=data.reduce((a,b)=>!a||b.volume>a.volume?b:a,null);
 for(const [id,value] of [["pulse-move",bestMove?.pair||"—"],["pulse-move-val",bestMove?pct(bestMove.change):"—"],["pulse-vol",bestVol?.pair||"—"],["pulse-vol-val",bestVol?money(bestVol.volume):"—"],["pulse-thin",data.filter(r=>r.liquidity<25000).length.toLocaleString("en-US")]])el(id).textContent=value;
 el("count").textContent=list.length+" of "+data.length+" pools shown";
 for(const th of document.querySelectorAll("[data-sort]")){const active=th.dataset.sort===sortKey;if(active)th.setAttribute("aria-sort",dir<0?"descending":"ascending");else th.removeAttribute("aria-sort");th.querySelector("span").textContent=active?(dir<0?"↓":"↑"):"";}
 const rows=el("rows");rows.replaceChildren();
 for(const r of list){const tr=document.createElement("tr");for(const [value,cls] of [[r.pair,"pair"],[pct(r.change),"num "+(r.change>=0?"positive":"negative")],[money(r.volume),"num"],[money(r.liquidity),"num "+(r.liquidity<25000?"thin":"")]]){const td=document.createElement("td");td.textContent=value;td.className=cls;if(cls==="pair"){const b=document.createElement("button");b.className="pair-pick";b.type="button";b.dataset.pool=String(data.indexOf(r));b.textContent=r.pair;b.setAttribute("aria-pressed","false");td.replaceChildren(b);if(r.dex){const info=document.createElement("small");info.textContent=r.dex;td.append(info);}}tr.append(td);}rows.append(tr);}
 if(!list.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=4;td.textContent="No pools match this filter.";tr.append(td);rows.append(tr);}
 el("foot").textContent=source==="sample"?"Sample mode: names and metrics are fictional.":(source==="live"||source==="cg")?"Snapshot: "+fetchedAt.toLocaleString("en-GB",{timeZone:"UTC"})+" UTC · "+(source==="cg"?"CoinGecko":"DEX Screener"):"User-provided data; timestamp and accuracy are not independently verified.";
 const recap=makeRecap(list,source,fetchedAt);el("recap").textContent=recap;el("chars").textContent=recap.length+" / 280";el("copy").disabled=!list.length;window.dispatchEvent(new CustomEvent("poolview",{detail:{all:data,list,source,fetchedAt}}));
}
if(typeof document!=="undefined"){
 el("cg-button").addEventListener("click",async()=>{
  const button=el("cg-button");button.disabled=true;button.textContent="Loading…";
  try{
   const r=await fetch("/api/coingecko",{cache:"no-store",signal:AbortSignal.timeout(12000)});const result=await r.json();
   if(result.error==="not_configured"){el("notice").textContent="CoinGecko is not configured yet. Use Search pools to load DEX Screener data.";return;}
   if(!r.ok||!Array.isArray(result.rows)||!result.rows.length||!Number.isFinite(Date.parse(result.asOf)))throw Error();
   data=result.rows;source="cg";fetchedAt=new Date(result.asOf);el("thin").checked=false;render();el("notice").textContent="CoinGecko trends loaded.";
  }catch{el("notice").textContent="CoinGecko did not return data. Your current results are unchanged.";}
  finally{button.disabled=false;button.textContent="CoinGecko trends";}
 });
 el("live-form").addEventListener("submit",async e=>{
  e.preventDefault();const query=el("live-query").value.trim();
  if(!query){el("notice").textContent="Enter a token symbol, pair, or mint address.";return;}
  const button=el("live-button");button.disabled=true;button.textContent="Loading…";el("notice").textContent="";
  const abort=new AbortController(), deadline=setTimeout(()=>abort.abort(),12000);
  try{
   const res=await fetch("https://api.dexscreener.com/latest/dex/search?q="+encodeURIComponent(query.toUpperCase()==="SOL"?"So11111111111111111111111111111111111111112":query),{signal:abort.signal,credentials:"omit",referrerPolicy:"no-referrer"});
   if(!res.ok)throw new Error("http");
   const next=readDex(await res.json());
   if(!next.length){el("notice").textContent="No matching Solana pools had complete metrics. Your current results are unchanged.";return;}
   data=next;source="live";fetchedAt=new Date();el("thin").checked=false;render();el("notice").textContent="DEX Screener data loaded.";
  }catch{el("notice").textContent="The provider did not respond. Your current results are unchanged; CSV import still works.";}
  finally{clearTimeout(deadline);button.disabled=false;button.textContent="Search pools";}
 });
 for(const button of document.querySelectorAll("[data-key]"))button.addEventListener("click",()=>{if(sortKey===button.dataset.key)dir*=-1;else{sortKey=button.dataset.key;dir=-1;}render();});
 el("thin").addEventListener("change",render);
 el("import").addEventListener("click",()=>{try{data=parse(el("paste").value);source="import";el("thin").checked=false;el("notice").textContent="Dataset loaded.";render();}catch(e){el("notice").textContent=e instanceof SyntaxError?"Invalid JSON.":e.message;}});
 el("reset").addEventListener("click",()=>{data=sample;source="sample";el("thin").checked=false;el("notice").textContent="Sample data loaded.";render();});
 el("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(el("recap").textContent);el("notice").textContent="Note copied.";}catch{const r=document.createRange();r.selectNodeContents(el("recap"));const s=window.getSelection();s.removeAllRanges();s.addRange(r);el("notice").textContent="Note selected. You can copy it manually.";}});window.refreshTerminal=render;render();
}
if(typeof module!=="undefined")module.exports={parse,makeRecap,sample,readDex};
