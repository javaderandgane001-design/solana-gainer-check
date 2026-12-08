import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../dist/server/index.js",import.meta.url),"utf8");
const {default:worker}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
const port=Number(process.env.PORT??8787);
createServer(async(req,res)=>{
 try{
  const request=new Request("http://127.0.0.1:"+port+req.url,{method:req.method,headers:{"oai-authenticated-user-id":"local-preview"}});
  const response=await worker.fetch(request,{COINGECKO_PRO_API_KEY:process.env.COINGECKO_PRO_API_KEY,SGC_REVIEWER_MODE:process.env.SGC_REVIEWER_MODE});
  res.writeHead(response.status,Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500).end();}
}).listen(port,"127.0.0.1",()=>console.log("Local preview: http://127.0.0.1:"+port));
