import { createClient } from "npm:@supabase/supabase-js@2";
const ORIGIN = "https://defengaoshou.github.io";
const VOICE = "de-DE-KatjaNeural";
const BUCKET = "wortstudio-tts";
const cors = {"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
function error(status:number, message:string){return new Response(JSON.stringify({error:message}),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}})}
function audio(data:Blob|ArrayBuffer){return new Response(data,{headers:{...cors,"Content-Type":"audio/mpeg","Cache-Control":"private, no-store"}})}
const escapeXml=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]!));
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return error(405,"Method not allowed");
 try{
 const url=Deno.env.get("SUPABASE_URL")||"", anon=Deno.env.get("SUPABASE_ANON_KEY")||"", service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
 const key=Deno.env.get("AZURE_SPEECH_KEY")||"",region=Deno.env.get("AZURE_SPEECH_REGION")||"";
 if(!url||!anon||!service||!key||! /^[a-z0-9]+$/.test(region))return error(503,"语音服务尚未配置");
 const authorization=req.headers.get("Authorization")||"";
 if(!authorization.startsWith("Bearer "))return error(401,"请登录");
 const client=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await client.auth.getUser(authorization.slice(7));
 if(authError||!user)return error(401,"登录已失效");
 const {data:profile,error:profileError}=await client.from("profiles").select("active").eq("user_id",user.id).maybeSingle();
 if(profileError||!profile?.active)return error(403,"账号不可用");
 const raw=await req.text();
 if(raw.length>4000)return error(413,"内容过长");
 let input;try{input=JSON.parse(raw)}catch{return error(400,"无效请求")}
 const text=typeof input.text==="string"?input.text.normalize("NFC").trim().replace(/\s+/g," "):"";
 const level=typeof input.level==="string"?input.level:"";
 if(!text||text.length>500||!/[A-Za-zÄÖÜäöüß0-9]/.test(text)||/[\u0000-\u001f\u007f]/.test(text))return error(400,"朗读文本无效");
 if(!["A1","A2","B1","B2","C1","C2","B1_GOETHE"].includes(level))return error(400,"课程无效");
 const {data:isAdmin}=await client.rpc("wortstudio_my_is_admin");
 if(isAdmin!==true){
  const {data:enrollment,error:e1}=await client.from("enrollments").select("active,valid_until").eq("user_id",user.id).eq("level",level).maybeSingle();
  const {data:course,error:e2}=await client.from("courses").select("published").eq("level",level).maybeSingle();
  if(e1||e2||!course?.published||!enrollment?.active||(enrollment.valid_until&&new Date(enrollment.valid_until).getTime()<=Date.now()))return error(403,"课程未授权");
 }
 const privileged=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("v1|"+VOICE+"|"+text));
 const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
 const path=hash+".mp3";
 const cached=await privileged.storage.from(BUCKET).download(path);
 if(cached.data&&!cached.error)return audio(cached.data);
 const {data:reserved,error:budgetError}=await privileged.rpc("wortstudio_reserve_tts",{p_user:user.id,p_chars:text.length+30});
 if(budgetError)return error(503,"语音额度配置未完成");
 if(reserved!==true)return error(429,"新音频生成额度已用完，已缓存音频仍可播放");
 const ssml='<speak version="1.0" xml:lang="de-DE"><voice name="'+VOICE+'">'+escapeXml(text)+'</voice></speak>';
 const result=await fetch("https://"+region+".tts.speech.microsoft.com/cognitiveservices/v1",{method:"POST",headers:{"Ocp-Apim-Subscription-Key":key,"Content-Type":"application/ssml+xml","X-Microsoft-OutputFormat":"audio-24khz-48kbitrate-mono-mp3","User-Agent":"Deutsch-Wortstudio"},body:ssml,signal:AbortSignal.timeout(18000)});
 if(!result.ok)return error(result.status===429?429:502,"德语语音服务暂不可用");
 const mp3=await result.arrayBuffer();
 if(!mp3.byteLength||mp3.byteLength>2097152)return error(502,"音频响应异常");
 await privileged.storage.from(BUCKET).upload(path,mp3,{contentType:"audio/mpeg",upsert:false});
 return audio(mp3);
 }catch{return error(502,"德语语音暂时不可用，请稍后重试")}
});
