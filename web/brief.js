"use strict";
function comparePools(rows){
 if(!Array.isArray(rows)||!rows.length)return null;
 const mover=[...rows].sort((a,b)=>b.change-a.change||b.volume-a.volume)[0];
 const volume=[...rows].sort((a,b)=>b.volume-a.volume||b.liquidity-a.liquidity)[0];
 const rank=1+rows.filter(p=>p.volume>mover.volume).length;
 return {mover,volume,rank,total:rows.length,thin:mover.liquidity<25000};
}
if(typeof module!=="undefined")module.exports={comparePools};
if(typeof window!=="undefined"){
 const $=id=>document.getElementById(id);
 const usd=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:2});
 const pct=n=>(n>0?"+":"")+n.toLocaleString("en-US",{maximumFractionDigits:2})+"%";
 const pair=r=>r.pair+(r.dex?" · "+r.dex:"");
 let state,signal;
 const tag=()=>state.source==="cg"?"COINGECKO API":state.source==="live"?"DEX SCREENER":state.source==="import"?"IMPORTED / NOT VERIFIED":"SAMPLE DATA / NOT LIVE";
 function show(e){
  state=e.detail;signal=comparePools(state.list);
  $("brief-export").disabled=!signal;
  $("brief-title").textContent=!signal?"No pools match this view":signal.rank===1?"One pool leads both metrics":"The price leader is not the volume leader";
  $("brief-summary").textContent=!signal?"Clear the filter to run a comparison.":signal.rank===1?pair(signal.mover)+" leads this view on both 24h price change and trading volume.":pair(signal.mover)+" posts the highest return, but ranks "+signal.rank+" of "+signal.total+" on 24h volume.";
  $("brief-scope").textContent=tag()+(state.fetchedAt?"  ·  "+state.fetchedAt.toISOString().slice(11,16)+" UTC":"");
  $("brief-thin").textContent=signal?(signal.thin?"Price leader is below $25K liquidity":"Price leader is at or above $25K liquidity"):"No pool to compare";
  for(const k of ["mover","volume"]){const r=signal?.[k];
   $("brief-"+k+"-name").textContent=r?pair(r):"—";
   $("brief-"+k+"-change").textContent=r?pct(r.change):"—";
   $("brief-"+k+"-change").className=r?(r.change<0?"negative":"positive"):"";
   $("brief-"+k+"-volume").textContent=r?usd.format(r.volume):"—";
   $("brief-"+k+"-liquidity").textContent=r?usd.format(r.liquidity):"—";
  }
 }
 function shorten(ctx,s,width){if(ctx.measureText(s).width<=width)return s;let t=s;while(t.length&&ctx.measureText(t+"…").width>width)t=Array.from(t).slice(0,-1).join("");return t+"…";}
 function renderCard(){
  const c=document.createElement("canvas");c.width=1280;c.height=720;const g=c.getContext("2d");const s=signal;
  const bg=g.createLinearGradient(0,0,1280,720);bg.addColorStop(0,"#102039");bg.addColorStop(.6,"#0a111d");bg.addColorStop(1,"#121933");g.fillStyle=bg;g.fillRect(0,0,1280,720);
  const tx=(t,x,y,size,color,weight=600,max=1140)=>{g.font=weight+" "+size+"px system-ui, sans-serif";g.fillStyle=color;g.fillText(shorten(g,t,max),x,y);};
  g.fillStyle="#64f4b8";g.fillRect(56,54,35,4);
  tx("GAINERCHECK / SOLANA TERMINAL",103,64,20,"#64f4b8",750);
  tx("Momentum Brief",56,134,54,"#f3f7ff",800);
  tx(s.rank===1?"One pool leads both price and volume":"The price leader is not the volume leader",56,183,29,"#b7c8e8",650);
  tx(s.total+" pools compared · "+(state.fetchedAt?state.fetchedAt.toISOString().slice(0,16).replace("T"," ")+" UTC · ":"")+tag(),56,225,18,"#9eb2d2",650);
  const card=(r,x,label)=>{g.fillStyle="#122035";g.fillRect(x,276,558,306);g.strokeStyle="#344768";g.strokeRect(x,276,558,306);
    tx(label,x+25,319,20,"#9eb7f4",750,500);
    tx(pair(r),x+25,367,27,"#f3f7ff",750,500);
    tx(pct(r.change),x+25,429,47,r.change>=0?"#64f4b8":"#ff8ba0",750,500);
    tx("24h volume   "+usd.format(r.volume),x+25,487,24,"#e7efff",700,500);
    tx("Liquidity      "+usd.format(r.liquidity),x+25,533,24,"#e7efff",700,500);
  };
  card(s.mover,56,"PRICE LEADER");card(s.volume,666,"VOLUME LEADER");
  tx("Price leader: volume rank "+s.rank+" / "+s.total+"  ·  "+(s.thin?"Below $25K liquidity":"At least $25K liquidity"),56,634,23,"#9eb7f4",700);
  tx("Snapshot of the displayed pools. Not a market-wide ranking or trade recommendation.",56,676,18,"#9eb2d2",500);
  return c;
 }
 $("brief-export").addEventListener("click",()=>{
  if(!signal)return;
  renderCard().toBlob(blob=>{if(!blob){$("brief-status").textContent="Could not create the image.";return;}const a=document.createElement("a"),href=URL.createObjectURL(blob);a.href=href;a.download="gainercheck-momentum-"+(state.source==="sample"?"sample":new Date().toISOString().slice(0,10))+".png";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),10000);$("brief-status").textContent="Your market brief is ready.";}, "image/png");
 });
 window.addEventListener("poolview",show);
 window.refreshTerminal();
}