(()=>{
 const el=id=>document.getElementById(id);
 const status=el("evidence-status"), results=el("evidence-results"), form=el("evidence-form"), retry=el("evidence-retry");
 if(!form)return;
 const cash=new Intl.NumberFormat("en",{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:2});
 const p=v=>(v>0?"+":"")+v.toLocaleString("en",{minimumFractionDigits:2,maximumFractionDigits:2})+"%";
 const sol="So11111111111111111111111111111111111111112";
 const presets={sol:[sol,"usdc","SOL / USDC"],jup:["JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN","sol","JUP / SOL"]};
 let active, lastMarket=null;
 const providerMessages={
  placeholder_key:"The Value field contains the setting name, not the CoinGecko API key.",
  reviewer_market_only:"This reviewer edition supports SOL / USDC and JUP / SOL.",
  private:"Sign in to open this research workspace.",
  key_format:"The saved key contains extra characters. Copy just the API key from CoinGecko.",
  host_policy:"The host currently cannot connect to CoinGecko.",
  provider_key_rejected:"CoinGecko rejected the API credentials. Check the Analyst key in site settings.",
  provider_access_denied:"CoinGecko denied access. Check the key’s plan and permissions.",
  provider_timeout:"CoinGecko timed out. Try again.",
  network_error:"The server could not reach CoinGecko. Try again.",
  invalid_response:"CoinGecko sent a response this dashboard could not read.",
 };
 let historyJob;
 const baselineButton=el("baseline-load"), baselineStatus=el("baseline-status"), baselineResults=el("baseline-results");
 function resetBaseline(){
  historyJob?.abort();historyJob=null;baselineButton.disabled=true;baselineResults.hidden=true;
  baselineStatus.textContent="Load a market with at least two matching pools to compare its last full UTC day with the prior seven.";
 }
 const pct=v=>v===null?"—":v.toFixed(1)+"%";
 function drawBaseline(history){
  const mount=el("baseline-chart");mount.replaceChildren();
  const svg=(tag,attrs,label)=>{
   const n=document.createElementNS("http://www.w3.org/2000/svg",tag);
   for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
   if(label!=null)n.textContent=label;
   return n;
  };
  const W=560,H=214,L=46,R=25,T=18,B=166;
  const chart=svg("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Largest pool share of volume for each of the last eight full UTC days. Missing values break the chart line."});
  const x=i=>L+i*(W-L-R)/7, y=v=>B-v*(B-T)/100;
  const defs=svg("defs",{}),shade=svg("linearGradient",{id:"baseline-glow",x1:0,x2:0,y1:0,y2:1});
  shade.append(svg("stop",{offset:"0%","stop-color":"#77eac2","stop-opacity":".23"}),svg("stop",{offset:"100%","stop-color":"#77eac2","stop-opacity":"0"}));defs.append(shade);chart.append(defs);
  for(const v of [0,25,50,75,100]){
   chart.append(svg("line",{x1:L,x2:W-R,y1:y(v),y2:y(v),class:"baseline-gridline"}),svg("text",{x:L-8,y:y(v)+4,"text-anchor":"end",class:"baseline-axis"},v+"%"));
  }
  if(history.median!==null)chart.append(svg("line",{x1:L,x2:W-R,y1:y(history.median),y2:y(history.median),class:"baseline-median"}));
  const sections=[];let current=[];
  history.days.forEach((d,i)=>{
   if(d.share===null){if(current.length)sections.push(current);current=[];}
   else current.push({i,y:y(d.share)});
  });
  if(current.length)sections.push(current);
  for(const s of sections){
   if(s.length<2)continue;
   const path=s.map((v,i)=>(i?"L":"M")+x(v.i)+" "+v.y).join(" ");
   chart.append(svg("path",{d:path+" L"+x(s.at(-1).i)+" "+B+" L"+x(s[0].i)+" "+B+" Z",fill:"url(#baseline-glow)"}),svg("path",{d:path,class:"baseline-trend"}));
  }
  history.days.forEach((d,i)=>{
   if(i===0||i===2||i===4||i===7)chart.append(svg("text",{x:x(i),y:B+24,"text-anchor":"middle",class:"baseline-axis"},d.date.slice(5)));
   if(d.share===null)return;
   const dot=svg("circle",{cx:x(i),cy:y(d.share),r:i===7?6:3.4,class:i===7?"baseline-dot latest":"baseline-dot"});
   dot.append(svg("title",{},d.date+" UTC · "+pct(d.share)));chart.append(dot);
  });
  mount.append(chart);
  if(history.median!==null){
   const key=document.createElement("p");key.className="baseline-chart-key";
   key.textContent="Dashed line: prior 7-day median · "+pct(history.median);mount.append(key);
  }
 }
 baselineButton.addEventListener("click",async()=>{
  if(!lastMarket)return;
  historyJob?.abort();const job=new AbortController();historyJob=job;
  baselineButton.disabled=true;baselineResults.hidden=true;baselineStatus.textContent="Loading complete UTC days from CoinGecko…";
  try{
   const [mint,quote]=lastMarket;
   const res=await fetch("/api/pool-evidence?"+new URLSearchParams({mint,quote,history:"1"}),{signal:job.signal});
   const body=await res.json();if(historyJob!==job)return;
   if(!res.ok){baselineStatus.textContent=body.error==="rate_limited"?"CoinGecko rate limit reached. Try again in a minute.":(providerMessages[body.error]??"History is unavailable right now. Try again.");return;}
   const h=body.history;
   if(h.state==="too_few"){baselineStatus.textContent="At least two matched pools are needed.";return;}
   const values=el("baseline-values");values.replaceChildren();
   for(const [name,value] of [["LAST FULL UTC DAY",pct(h.lastShare)],["PRIOR 7-DAY MEDIAN",pct(h.median)],["DIFFERENCE",h.delta===null?"—":(h.delta>0?"+":"")+h.delta.toFixed(1)+" pp"]]){
    const card=document.createElement("div"),label=document.createElement("span"),number=document.createElement("strong");
    label.className="kicker";label.textContent=name;number.textContent=value;card.append(label,number);values.append(card);
   }
   drawBaseline(h);
   const days=el("baseline-days");days.replaceChildren();
   for(const [i,d] of h.days.entries()){
    const cell=document.createElement("div"),lab=document.createElement("time"),track=document.createElement("span"),bar=document.createElement("i"),value=document.createElement("strong");
    cell.className=i===7?"baseline-day latest":"baseline-day";
    lab.dateTime=d.date;lab.textContent=d.date.slice(5);value.textContent=pct(d.share);
    track.className="baseline-track";track.setAttribute("aria-hidden","true");
    if(d.share!==null){bar.style.width=d.share+"%";track.append(bar);}
    cell.append(lab,track,value);days.append(cell);
   }
   const cohort=el("baseline-cohort");cohort.replaceChildren();cohort.append(h.cohort.length+" pools in this comparison: ");
   for(const [i,r] of h.cohort.entries()){
    if(i)cohort.append(" · ");
    const link=document.createElement("a");
    link.href=r.url;link.target="_blank";link.rel="noreferrer";
    link.textContent=r.dex+" ("+r.address.slice(0,4)+"…"+r.address.slice(-4)+")";cohort.append(link);
   }
   baselineResults.hidden=false;
   baselineStatus.textContent=h.state==="ready"?(Math.abs(h.delta)<.05?"The latest full day was in line with the prior median.":("Top-pool share was "+Math.abs(h.delta).toFixed(1)+" percentage points "+(h.delta>0?"above":"below")+" the prior seven-day median.")):"Not enough complete comparable days for a baseline. "+h.priorDays+" of the prior seven are usable; gaps are left blank.";
  }catch(e){if(historyJob===job&&e.name!=="AbortError")baselineStatus.textContent="Could not load pool history. Try again.";}
  finally{if(historyJob===job)baselineButton.disabled=false;}
 });
 function summary(b){
  const n=b.rows.length;
  if(!n)return "No matching pools on the first page. Try another market or quote.";
  if(n===1)return "Only one pool matched. There isn’t enough data to compare moves.";
  const breadth=b.up===n?"All "+n+" matched pools rose.":b.down===n?"All "+n+" matched pools fell.":b.flat===n?"All "+n+" matched pools were flat.":b.up+" of "+n+" matched pools rose; "+b.down+" fell.";
  return breadth+(b.topShare===null?"":" The busiest pool accounted for "+Math.round(b.topShare)+"% of matched volume.");
 }
 async function compare([mint,quote,name]){
  resetBaseline();lastMarket=[mint,quote,name];active?.abort();const current=new AbortController();active=current;
  results.hidden=true;retry.hidden=true;el("evidence-asof").textContent="";
  el("evidence-market-name").textContent=name;
  status.textContent="Loading CoinGecko pool evidence…";status.dataset.state="loading";
  try{
   const params=new URLSearchParams({mint,quote});
   const res=await fetch("/api/pool-evidence?"+params,{signal:current.signal});
   const body=await res.json();if(current!==active)return;
   if(!res.ok){
    status.dataset.state="notice";
    status.textContent=({invalid_pair:"Use a valid Solana mint that differs from the quote token.",not_configured:"CoinGecko live data isn’t connected yet. No results are shown.",rate_limited:"CoinGecko rate limit reached. Try again in a minute."})[body.error]??providerMessages[body.error]??"CoinGecko is temporarily unavailable. Try again.";
    retry.hidden=body.error==="invalid_pair";
    return;
   }
   if(body.reviewer===true){const custom=form.querySelector?.('[data-market="custom"]');if(custom)custom.hidden=true;const cg=el("cg-button");if(cg)cg.hidden=true;}
   const n=body.rows.length;
   el("evidence-asof").textContent="Fetched "+new Date(body.asOf).toISOString().replace("T"," ").slice(0,16)+" UTC · "+n+" matched / "+body.scanned+" scanned";
   status.textContent=summary(body);status.dataset.state=n?"result":"notice";retry.hidden=false;
   if(!n)return;
   el("ev-direction").textContent=body.up+" up · "+body.down+" down"+(body.flat?" · "+body.flat+" flat":"");
   el("ev-range").textContent=body.range===null?"—":body.range.toFixed(2)+" pp";
   el("ev-share").textContent=body.topShare===null?"—":body.topShare.toFixed(1)+"%";
   const rows=el("evidence-rows");rows.replaceChildren();
   const max=Math.max(1,...body.rows.map(r=>Math.abs(r.change)));
   for(const r of body.rows){
    const tr=document.createElement("tr"), cell=document.createElement("td"), link=document.createElement("a"), dex=document.createElement("small");
    link.href=r.url;link.textContent=r.pair;link.target="_blank";link.rel="noreferrer";dex.textContent=r.dex;cell.append(link,dex);tr.append(cell);
    const move=document.createElement("td"), label=document.createElement("span"), track=document.createElement("span"), bar=document.createElement("i");
    move.className="num";label.textContent=p(r.change);label.className=r.change>=0?"positive":"negative";move.append(label);
    track.className="move-track";track.setAttribute("aria-hidden","true");bar.className=r.change<0?"loss":"gain";bar.style.width=(Math.abs(r.change)/max*50)+"%";track.append(bar);move.append(track);tr.append(move);
    for(const value of [cash.format(r.volume),cash.format(r.liquidity)]){const td=document.createElement("td");td.className="num";td.textContent=value;tr.append(td);}
    rows.append(tr);
   }
   results.hidden=false;
   if(n>=2){baselineButton.disabled=false;baselineStatus.textContent="Compare the last full UTC day with the prior seven for these same pools."; }
  }catch(e){if(current===active&&e.name!=="AbortError"){status.dataset.state="notice";status.textContent="Could not load CoinGecko evidence. Try again.";retry.hidden=false;}}
 }
 const buttons=Array.from(form.querySelectorAll("[data-market]"));
 for(const b of buttons)b.addEventListener("click",()=>{
  const key=b.dataset.market, custom=key==="custom";
  for(const x of buttons)x.setAttribute("aria-pressed",String(x===b));
  el("evidence-custom").hidden=!custom;
  if(custom){
   active?.abort();active=null;lastMarket=null;resetBaseline();
   results.hidden=true;retry.hidden=true;el("evidence-asof").textContent="";
   el("evidence-market-name").textContent="Custom pair";
   status.textContent="Choose a mint and quote, then select Compare pools.";
   status.dataset.state="notice";el("evidence-mint").focus();
  }else compare(presets[key]);
 });
 form.addEventListener("submit",e=>{e.preventDefault();if(el("evidence-custom").hidden)return;const mint=el("evidence-mint").value.trim(),q=el("evidence-quote").value;compare([mint,q,(mint===sol?"SOL":mint.slice(0,4)+"…"+mint.slice(-4))+" / "+(q==="sol"?"wSOL":"USDC")]);});
 retry.addEventListener("click",()=>{if(lastMarket)compare(lastMarket);});
 document.querySelector(".market-drawer")?.addEventListener("toggle",e=>{if(e.target.open)window.dispatchEvent(new Event("resize"));});
 document.querySelector('.workspace-bar a')?.addEventListener("click",()=>{const drawer=document.querySelector(".market-drawer");if(drawer)drawer.open=true;});
 compare(presets.sol);
})();
