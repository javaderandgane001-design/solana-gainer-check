import assert from "node:assert/strict";
import {createMarket,transform} from "./market.mjs";
const p={id:"solana_Czfq3xZZDmsdGdUyrNLtRhGc47cXcZbjLACCEaJxGhVb",attributes:{name:"SOL / USDC",price_change_percentage:{h24:"3.2"},volume_usd:{h24:"400"},reserve_in_usd:"8000"}};
assert.equal(transform({data:[p,p,{...p,id:"eth_abc"}]}).length,1);
assert.equal(transform({data:[{...p,attributes:{...p.attributes,reserve_in_usd:null}}]}).length,0);
let n=0;
const m=createMarket(async (u,o)=>{n++;assert.match(u,/solana\/trending_pools/);assert.equal(o.headers["x-cg-pro-api-key"],"fixture-only");return Response.json({data:[p]});});
const r=new Request("https://example.test/api/coingecko",{headers:{"oai-authenticated-user-id":"test-user"}});
assert.equal((await m(new Request(r.url),{})).status,401);
assert.equal((await m(r,{})).status,503);
for(let i=0;i<2;i++){const a=await m(r,{COINGECKO_PRO_API_KEY:"fixture-only"});assert.equal(a.status,200);const data=await a.text();assert.match(data,/SOL \/ USDC/);assert.ok(!data.includes("fixture-only"));}
assert.equal(n,1);
const blocked=createMarket(async()=>new Response(null,{status:429}));
assert.equal((await blocked(r,{COINGECKO_PRO_API_KEY:"test"})).status,429);
assert.equal((await blocked(r,{COINGECKO_PRO_API_KEY:"test"})).status,429);
console.log("CoinGecko auth, missing secret, response mapping, caching, and rate-limit tests passed");

const {comparePools,createEvidence,SOL,USDC}=await import("./market.mjs");
const q={...p,relationships:{base_token:{data:{id:"solana_"+SOL}},quote_token:{data:{id:"solana_"+USDC}}}};
const q2={...q,id:"solana_FUB6752bwb5sqfEKVxxv6cNZu5qLgJPsXtZGd6ZqYfqP", attributes:{...q.attributes,price_change_percentage:{h24:"-0.8"},volume_usd:{h24:"100"}}};
const reverse={...q,id:"solana_11111111111111111111111111111111",relationships:{base_token:q.relationships.quote_token,quote_token:q.relationships.base_token}};
const v=comparePools({data:[q,q2,q,reverse]},SOL,USDC);
assert.equal(v.rows.length,2);assert.equal(v.up,1);assert.equal(v.down,1);assert.equal(v.range,4);assert.equal(v.topShare,80);assert.equal(v.scanned,4);
assert.equal(comparePools({data:[q]},SOL,USDC).topShare,null);
let evidenceCalls=0;
const evidence=createEvidence(async(url,options)=>{assert.match(url,new RegExp("/solana/tokens/"+SOL+"/pools"));assert.equal(options.headers["x-cg-pro-api-key"],"test-only");evidenceCalls++;return Response.json({data:[q,q2]});});
const er=new Request("https://example.test/api/pool-evidence?mint="+SOL,{headers:{"oai-authenticated-user-id":"test-user"}});
assert.equal((await evidence(new Request(er.url),{})).status,401);
assert.equal((await evidence(er,{})).status,503);
for(let i=0;i<2;i++){let res=await evidence(er,{COINGECKO_PRO_API_KEY:"test-only"});assert.equal(res.status,200);assert.equal((await res.json()).topShare,80);}
assert.equal(evidenceCalls,1);
console.log("Cross-pool evidence: exact base and quote, duplicate exclusion, direction, range, share and caching passed");

const {dailyConcentration}=await import("./market.mjs");
const utcEnd=Date.parse("2026-12-08T00:00:00Z")/1000;
const payload=(volumes)=>({data:{attributes:{ohlcv_list:[...volumes.map((v,i)=>[utcEnd-(8-i)*86400,1,1,1,1,v]),[utcEnd,1,1,1,1,9999]]}}});
const ah=payload([60,60,60,60,60,60,60,85]),bh=payload([40,40,40,40,40,40,40,15]);
const result=dailyConcentration(v.rows,[ah,bh],utcEnd);
assert.equal(result.median,60);
assert.equal(result.delta,25);
assert.equal(result.days.at(-1).date,"2026-12-07");
assert.equal(result.days.at(-1).leader,v.rows[0].address);
const missing=structuredClone(bh);missing.data.attributes.ohlcv_list.shift();
assert.equal(dailyConcentration(v.rows,[ah,missing],utcEnd).delta,null);
assert.equal(dailyConcentration(v.rows,[ah,missing],utcEnd).priorDays,6);
const zero=payload(Array(8).fill(0));
assert.equal(dailyConcentration(v.rows,[zero,zero],utcEnd).lastShare,null);
let hCalls=0;
const endpoint=createEvidence(async url=>{
 if(url.includes("/ohlcv/")){
  hCalls++;assert.match(url,new RegExp("before_timestamp="+(utcEnd-1)));assert.match(url,/include_empty_intervals=true/);
  return Response.json(url.includes(v.rows[0].address)?ah:bh);
 }
 return Response.json({data:[q,q2]});
},()=>utcEnd*1000+42000);
const hr=new Request(er.url+"&history=1",{headers:er.headers});
for(let i=0;i<2;i++)assert.equal((await (await endpoint(hr,{COINGECKO_PRO_API_KEY:"test-only"})).json()).history.delta,25);
assert.equal(hCalls,2);
console.log("8 closed UTC candles, common cohort, gaps, zero totals and historical cache: passed");

const rejected=createEvidence(async()=>new Response(null,{status:401}));
assert.equal((await (await rejected(er,{COINGECKO_PRO_API_KEY:"COINGECKO_PRO_API_KEY"})).json()).error,"placeholder_key");
assert.equal((await (await rejected(er,{COINGECKO_PRO_API_KEY:"test"})).json()).error,"provider_key_rejected");
const denied=createEvidence(async()=>new Response(null,{status:403}));
assert.equal((await (await denied(er,{COINGECKO_PRO_API_KEY:"test"})).json()).error,"provider_access_denied");
const trim=createEvidence(async(_,o)=>{assert.equal(o.headers["x-cg-pro-api-key"],"test");return Response.json({data:[q,q2]});});
assert.equal((await trim(er,{COINGECKO_PRO_API_KEY:" test  "})).status,200);
const cannotFetch=createEvidence(async()=>{throw new TypeError("Illegal invocation");});
assert.equal((await (await cannotFetch(er,{COINGECKO_PRO_API_KEY:"test"})).json()).error,"fetch_binding");
const format=createEvidence(async()=>{throw Error("should not request");});
assert.equal((await (await format(er,{COINGECKO_PRO_API_KEY:"test\nvalue"})).json()).error,"key_format");
let guestCalls=0;
const guest=createEvidence(async()=>{guestCalls++;return Response.json({data:[q,q2]});});
const reviewer={COINGECKO_PRO_API_KEY:"demo-test",SGC_REVIEWER_MODE:"1"};
const unauthed=new Request(er.url);
assert.equal((await guest(unauthed,{COINGECKO_PRO_API_KEY:"demo-test"})).status,401);
assert.equal((await (await guest(unauthed,reviewer)).json()).reviewer,true);
assert.equal((await guest(new Request(er.url.replace(SOL,USDC).replace("&quote=sol","")+"&quote=sol"),reviewer)).status,403);
assert.equal(guestCalls,1);
