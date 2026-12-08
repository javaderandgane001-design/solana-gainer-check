const url="https://pro-api.coingecko.com/api/v3/onchain/networks/solana/trending_pools?duration=24h";
const make=(body,status=200)=>Response.json(body,{status,headers:{"cache-control":"private, no-store"}});
export function transform(data){
 const rows=[],seen=new Set();for(const p of data?.data??[]){
  const a=p?.attributes, id=p?.id;
  if(typeof id!=="string"||!/^solana_[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(id)||seen.has(id))continue;
  const v=[a?.price_change_percentage?.h24,a?.volume_usd?.h24,a?.reserve_in_usd];
  if(typeof a?.name!=="string"||!a.name.trim()||v.some(x=>x==null||String(x).trim()===""||!Number.isFinite(Number(x)))||Number(v[1])<0||Number(v[2])<0)continue;
  seen.add(id);rows.push({pair:a.name.trim().slice(0,100),change:Number(v[0]),volume:Number(v[1]),liquidity:Number(v[2]),url:"https://www.geckoterminal.com/solana/pools/"+id.slice(7)});
  if(rows.length===10)break;
 }return rows;
}
export function createMarket(fetcher=(...args)=>globalThis.fetch(...args),now=Date.now){
 let cached=null,pending=null,backoff=0;
 return async function market(request,env={}){
  if(request.method!=="GET")return make({error:"method"},405);
  if(!request.headers.get("oai-authenticated-user-id"))return make({error:"private"},401);
  if(env.SGC_REVIEWER_MODE==="1")return make({error:"reviewer_market_only"},403);
  const key=getKey(env);
  if(!key)return make({error:"not_configured"},503);
  if(key==="COINGECKO_PRO_API_KEY")return make({error:"placeholder_key"},503);
  if(!/^[\x21-\x7e]+$/.test(key))return make({error:"key_format"},503);
  if(cached&&now()-Date.parse(cached.asOf)<60000)return make(cached);
  if(now()<backoff)return make({error:"rate_limited"},429);
  pending??=(async()=>{const res=await cgFetch(fetcher,url,key);
    if(res.status===429){backoff=now()+60000;return {failure:"rate_limited",status:429};}
    if(!res.ok)return {failure:providerStatus(res.status,"trending"),status:502};
    const rows=transform(await res.json());if(!rows.length)return {failure:"empty",status:502};
    cached={rows,asOf:new Date(now()).toISOString()};return cached;
  })().catch(()=>({failure:"upstream",status:502})).finally(()=>{pending=null;});
  const value=await pending;return value.failure?make({error:value.failure},value.status):make(value);
 };
}

const mintPattern=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const SOL="So11111111111111111111111111111111111111112";
export const USDC="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export function comparePools(payload,mint,quote){
 const baseId="solana_"+mint, quoteId="solana_"+quote;
 const entries=Array.isArray(payload?.data)?payload.data:[];
 const byPool=new Map();
 for(const p of entries){
  if(p?.relationships?.base_token?.data?.id!==baseId||p?.relationships?.quote_token?.data?.id!==quoteId)continue;
  const [row]=transform({data:[p]});if(!row||byPool.has(p.id))continue;
  const dexId=p.relationships?.dex?.data?.id;row.address=p.id.slice(7);row.dex=typeof dexId==="string"?dexId.slice(0,80):"Unknown";
  byPool.set(p.id,row);
 }
 const rows=[...byPool.values()].sort((a,b)=>b.volume-a.volume);
 const total=rows.reduce((s,r)=>s+r.volume,0);
 return {rows,scanned:entries.length,up:rows.filter(r=>r.change>0).length,down:rows.filter(r=>r.change<0).length,flat:rows.filter(r=>r.change===0).length,range:rows.length>=2?Math.max(...rows.map(r=>r.change))-Math.min(...rows.map(r=>r.change)):null,topShare:rows.length>=2&&total>0?rows[0].volume/total*100:null};
}
const providerStatus=(status,scope)=>{
 console.warn("CoinGecko "+scope+" HTTP "+status);
 return status===401?"provider_key_rejected":status===403?"provider_access_denied":"upstream";
};
const getKey=env=>typeof env.COINGECKO_PRO_API_KEY==="string"?env.COINGECKO_PRO_API_KEY.trim():"";
const connectionKind=e=>{
 const text=typeof e?.message==="string"?e.message:"";
 if(e?.name==="AbortError"||e?.name==="TimeoutError")return "provider_timeout";
 if(e?.name==="SyntaxError")return "invalid_response";
 if(/bad.*header|invalid.*header|bytestring|invalid character|latin-1/i.test(text))return "key_format";
 if(/illegal invocation|incorrect this/i.test(text))return "fetch_binding";
 if(/disallowed|not allowed|unsupported.*fetch|network policy|blocked by/i.test(text))return "host_policy";
 if(/connect|network|dns|resolve|tls|socket/i.test(text))return "network_error";
 return e?.name==="TypeError"?"fetch_type_error":"network_error";
};
async function cgFetch(fetcher,url,key){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),8000);
 try{
  return await fetcher(url,{headers:{accept:"application/json","x-cg-pro-api-key":key},redirect:"manual",signal:controller.signal});
 }finally{clearTimeout(timer);}
}

export function createEvidence(fetcher=(...args)=>globalThis.fetch(...args),now=Date.now){
 const cache=new Map(),historyCache=new Map();let backoff=0;
 return async function evidence(request,env={}){
  if(request.method!=="GET")return make({error:"method"},405);
  const reviewer=env.SGC_REVIEWER_MODE==="1";
  if(!reviewer&&!request.headers.get("oai-authenticated-user-id"))return make({error:"private"},401);
  const params=new URL(request.url).searchParams;
  const mint=params.get("mint")??"", quote=params.get("quote")==="sol"?SOL:USDC;
  if(!mintPattern.test(mint)||mint===quote)return make({error:"invalid_pair"},400);
  if(reviewer&&!((mint===SOL&&quote===USDC)||(mint==="JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"&&quote===SOL)))return make({error:"reviewer_market_only"},403);
  const key=getKey(env);
  if(!key)return make({error:"not_configured"},503);
  if(key==="COINGECKO_PRO_API_KEY")return make({error:"placeholder_key"},503);
  if(!/^[\x21-\x7e]+$/.test(key))return make({error:"key_format"},503);
  const id=(reviewer?"review:":"owner:")+mint+":"+quote,t=now(),existing=cache.get(id);
  async function answer(v){
   if(v.status!==200||params.get("history")!=="1")return make(v.data,v.status);
   if(t<backoff)return make({error:"rate_limited"},429);
   const cohort=v.data.rows.slice(0,5);
   const end=Math.floor(t/86400000)*86400;
   if(cohort.length<2)return make({history:{state:"too_few",cohort}});
   const hId=(reviewer?"review:":"owner:")+end+":"+cohort.map(r=>r.address).join(",");
   let entry=historyCache.get(hId);
   if(!entry||t-entry.time>=(reviewer?900000:300000)){
    if(historyCache.size>=64)historyCache.delete(historyCache.keys().next().value);
    entry={time:t,promise:Promise.all(cohort.map(async row=>{
     const u="https://pro-api.coingecko.com/api/v3/onchain/networks/solana/pools/"+row.address+"/ohlcv/day?limit=8&before_timestamp="+(end-1)+"&currency=usd&include_empty_intervals=true";
     const response=await cgFetch(fetcher,u,key);
     if(response.status===429){backoff=now()+60000;throw Error("rate_limited");}
     if(!response.ok)throw Error(providerStatus(response.status,"history"));
     const data=await response.json();
     if(!Array.isArray(data?.data?.attributes?.ohlcv_list))throw Error("invalid_response");
     return data;
    })).then(data=>({data}))
       .catch(e=>{
       const kind=["rate_limited","provider_key_rejected","provider_access_denied","invalid_response","upstream"].includes(e.message)?e.message:connectionKind(e);
       console.warn("CoinGecko history "+kind);return {error:kind};
      })};
    historyCache.set(hId,entry);
   }
   const got=await entry.promise;
   if(got.error){if(!reviewer&&historyCache.get(hId)===entry)historyCache.delete(hId);return make({error:got.error},got.error==="rate_limited"?429:502);}
   return make({history:{...dailyConcentration(cohort,got.data,end),cohort}});
  }
  if(existing&&t-existing.time<(reviewer?300000:60000))return await answer(await existing.promise);
  if(t<backoff)return make({error:"rate_limited"},429);
  if(cache.size>=64)cache.delete(cache.keys().next().value);
  const promise=(async()=>{
   const res=await cgFetch(fetcher,"https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/"+mint+"/pools?page=1",key);
   if(res.status===429){backoff=now()+60000;return {data:{error:"rate_limited"},status:429};}
   if(res.status===404)return {data:{...comparePools(null,mint,quote),asOf:new Date(now()).toISOString()},status:200};
   if(!res.ok)return {data:{error:providerStatus(res.status,"snapshot")},status:502};
   const payload=await res.json();
   if(!Array.isArray(payload?.data))return {data:{error:"invalid_response"},status:502};
   return {data:{...comparePools(payload,mint,quote),asOf:new Date(now()).toISOString(),reviewer},status:200};
  })().catch(e=>{
   const kind=connectionKind(e);
   console.warn("CoinGecko snapshot "+kind);return {data:{error:kind},status:502};
  });
  cache.set(id,{time:t,promise});
  const v=await promise;
  if(!reviewer&&v.status!==200&&cache.get(id)?.promise===promise)cache.delete(id);
  return await answer(v);
 };
}


// A day is comparable only if every member of the same cohort has a valid
// observation at the same UTC boundary and the combined volume is positive.
export function dailyConcentration(cohort,payloads,end){
 const day=86400;
 const maps=cohort.map((_,i)=>{
  const source=payloads[i]?.data?.attributes?.ohlcv_list, volumes=new Map();
  if(!Array.isArray(source))return volumes;
  for(const v of source){
   if(!Array.isArray(v)||!Number.isInteger(v[0])||!Number.isFinite(v[5])||v[5]<0)continue;
   if(volumes.has(v[0]))volumes.set(v[0],null);
   else volumes.set(v[0],v[5]);
  }return volumes;
 });
 const days=Array.from({length:8},(_,i)=>{
  const timestamp=end-(8-i)*day,date=new Date(timestamp*1000).toISOString().slice(0,10);
  const values=maps.map(m=>m.get(timestamp));
  if(cohort.length<2||values.some(v=>!Number.isFinite(v)))return {date,share:null};
  const total=values.reduce((a,b)=>a+b,0);
  if(!Number.isFinite(total)||total<=0)return {date,share:null};
  const max=Math.max(...values),index=values.indexOf(max);
  return {date,share:max/total*100,leader:cohort[index].address};
 });
 const prior=days.slice(0,7).map(d=>d.share).filter(v=>v!==null).sort((a,b)=>a-b);
 const last=days.at(-1);
 const median=prior.length===7?prior[3]:null;
 return {state:median!==null&&last.share!==null?"ready":"insufficient",days,priorDays:prior.length,median,lastShare:last.share,delta:median!==null&&last.share!==null?last.share-median:null};
}
