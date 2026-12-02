import { DurableObject } from "cloudflare:workers";
import { fresh, games, evaluate, validScore } from "./public/engine.js";

function json(data,status=200) {
  return Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
async function authorized(request,env){
  const header=request.headers.get("Authorization")||"";
  if(!env.REFEREE_KEY||!header.startsWith("Bearer "))return false;
  const encode=new TextEncoder();
  const [left,right]=await Promise.all([header.slice(7),encodeURIComponent(env.REFEREE_KEY)].map(
    value=>crypto.subtle.digest("SHA-256",encode.encode(value))));
  return crypto.subtle.timingSafeEqual(left,right);
}
function validate(input){
  if(!input||!Array.isArray(input.names)||input.names.length!==30||
    input.names.some(n=>typeof n!=="string"||!n.trim()||n.trim()!==n||n.length>28)||
    new Set(input.names).size!==30) return false;
  const records=input.records;
  if(!records||typeof records!=="object"||Array.isArray(records))return false;
  for(const [key,value] of Object.entries(records)){
    const id=Number(key);
    if(!Number.isInteger(id)||id<1||id>=games.length||String(id)!==key||!value||
      !Array.isArray(value.ids)||value.ids.length!==2||
      value.ids.some(n=>!Number.isInteger(n)||n<1||n>30)||
      !validScore(value.score,games[id].race))return false;
  }
  const derived=evaluate(records);
  return Object.keys(records).every(id=>derived[id].status==="done");
}
export class Tournament extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.store=ctx.storage;}
  async fetch(request){
    if(request.method==="GET")return json((await this.store.get("state"))||fresh());
    const input=await request.json();
    // A single transaction serializes competing referee tabs and advances the revision once.
    const updated=await this.store.transaction(async tx=>{
      const old=(await tx.get("state"))||fresh();
      if(input.rev!==old.rev)return null;
      const next={version:1,rev:old.rev+1,updatedAt:new Date().toISOString(),
        names:input.names,records:input.records};
      await tx.put("state",next);
      return next;
    });
    return updated?json(updated):json({error:"另一窗口已更新，请核对最新对阵后重试。"},409);
  }
}
export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(!path.startsWith("/api/"))return env.ASSETS.fetch(request);
    if(path==="/api/referee"&&request.method==="POST"){
      return await authorized(request,env)?json({ok:true}):json({error:"裁判口令不正确或尚未配置。"},401);
    }
    if(path!=="/api/state")return json({error:"接口不存在"},404);
    const room=env.TOURNAMENT.get(env.TOURNAMENT.idFromName("singles-2026-12"));
    if(request.method==="GET")return room.fetch(request);
    if(request.method!=="PUT")return json({error:"方法不支持"},405);
    if(!await authorized(request,env))return json({error:"请先使用裁判口令登录。"},401);
    const text=await request.text();
    if(text.length>50000)return json({error:"记录过大"},413);
    let input;try{input=JSON.parse(text)}catch{return json({error:"数据格式错误"},400)}
    if(!Number.isSafeInteger(input?.rev)||input.rev<0||!validate(input))return json({error:"名单、比分或对阵关系无效。"},400);
    return room.fetch("https://tournament.internal/state",{method:"PUT",body:JSON.stringify(input)});
  }
};