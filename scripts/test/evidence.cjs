const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
function item(){return {hidden:false,children:[],dataset:{},style:{},handlers:{},setAttribute(k,v){this[k]=v;},addEventListener(k,v){this.handlers[k]=v;},append(...v){this.children.push(...v);},replaceChildren(){this.children=[];},focus(){this.focused=true;}};}
const els=new Map(),el=id=>{if(!els.has(id))els.set(id,item());return els.get(id);};
const buttons=["sol","jup","custom"].map(m=>Object.assign(item(),{dataset:{market:m}}));
el("evidence-form").querySelectorAll=()=>buttons;
const requests=[];
const fixture={rows:[{pair:"TEST / SOL",dex:"fixture",url:"https://www.geckoterminal.com/solana/pools/fixture",change:.75,liquidity:40000,volume:800}],asOf:"2026-12-08T12:30:00Z",up:1,down:0,flat:0,range:null,topShare:null,scanned:3};
let available=true,two=false;
const series={state:"ready",lastShare:85,median:60,delta:25,cohort:[{address:"Abcdefg123",dex:"test",url:"https://www.geckoterminal.com/solana/pools/fixture"}],days:Array.from({length:8},(_,i)=>({date:"2026-12-0"+(i+1),share:i===7?85:60}))};
vm.runInNewContext(fs.readFileSync("web/evidence.js","utf8"),{document:{getElementById:el,createElement:item,createElementNS:item,querySelector:()=>null},fetch:async url=>{requests.push(url);return {ok:available,json:async()=>!available?{error:"not_configured"}:url.includes("history=1")?{history:series}:two?{...fixture,rows:[fixture.rows[0],fixture.rows[0]],up:2,topShare:50,range:0}:fixture};},Intl,Date,Math,URLSearchParams,AbortController});
function tick(){return new Promise(resolve=>setImmediate(resolve));}
(async()=>{
 await tick();assert.match(requests[0],/mint=So111.*quote=usdc/);assert.equal(el("evidence-results").hidden,false);
 assert.match(el("evidence-status").textContent,/Only one pool/);assert.equal(el("ev-share").textContent,"—");
 assert.equal(el("evidence-rows").children[0].children[0].children[0].href,fixture.rows[0].url);
 buttons[1].handlers.click();await tick();assert.match(requests.at(-1),/mint=JUPy.*quote=sol/);
 assert.equal(buttons[1]["aria-pressed"],"true");assert.equal(el("evidence-market-name").textContent,"JUP / SOL");
 buttons[2].handlers.click();assert.equal(el("evidence-mint").focused,true);assert.equal(el("evidence-results").hidden,true);
 el("evidence-mint").value="CustomMint";el("evidence-quote").value="usdc";available=false;
 el("evidence-form").handlers.submit({preventDefault(){}});await tick();assert.match(requests.at(-1),/mint=CustomMint&quote=usdc/);
 assert.match(el("evidence-status").textContent,/isn’t connected/);assert.equal(el("evidence-results").hidden,true);
 el("evidence-retry").handlers.click();await tick();assert.match(requests.at(-1),/mint=CustomMint/);
 available=true;two=true;buttons[0].handlers.click();await tick();
 assert.equal(el("baseline-load").disabled,false);
 await el("baseline-load").handlers.click();await tick();
 assert.match(requests.at(-1),/history=1/);assert.equal(el("baseline-results").hidden,false);
 assert.match(el("baseline-status").textContent,/25.0 percentage points above/);
 assert.equal(el("baseline-chart").children[0].role,"img");
 assert.equal(el("baseline-days").children.length,8);
 buttons[2].handlers.click();assert.equal(el("baseline-results").hidden,true);
 console.log("Open SOL, switch to JUP, verify source link, submit and retry custom market: passed");
})().catch(e=>{console.error(e);process.exitCode=1;});
