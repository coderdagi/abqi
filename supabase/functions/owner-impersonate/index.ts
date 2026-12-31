/** owner-impersonate — ONLY fixed owner signs in as teacher/student/parent.
 * start: audit, set app_metadata impersonated_by+expiry on target, return one-time magiclink token_hash (no email).
 * exit: impersonated session or owner clears metadata, audit. DB is_staff() is false while claim active,
 * so payment approval + teacher verification decisions are blocked. Owner target always refused. */
import { createClient } from 'jsr:@supabase/supabase-js@2'
const ORIGINS=new Set(['https://abqi.org.et','https://www.abqi.org.et','http://localhost:5173','http://127.0.0.1:5173'])
const cors=(o:string|null)=>({'Access-Control-Allow-Origin':o&&ORIGINS.has(o)?o:'https://abqi.org.et','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type',Vary:'Origin'})
const json=(o:string|null,s:number,b:Record<string,unknown>)=>new Response(JSON.stringify(b),{status:s,headers:{...cors(o),'Content-Type':'application/json','Cache-Control':'no-store'}})
Deno.serve(async(req)=>{
 const origin=req.headers.get('origin')
 if(req.method==='OPTIONS')return new Response(null,{headers:cors(origin)})
 if(req.method!=='POST')return json(origin,405,{error:'Method not allowed'})
 const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}})
 const token=(req.headers.get('authorization')??'').replace(/^Bearer\s+/i,'')
 if(!token)return json(origin,401,{error:'Sign in required'})
 const {data:cd,error:ce}=await admin.auth.getUser(token)
 if(ce||!cd.user)return json(origin,401,{error:'Sign in required'})
 const caller=cd.user
 let body:Record<string,unknown>;try{body=await req.json()}catch{return json(origin,400,{error:'Invalid request'})}
 const action=String(body.action??'start')
 const audit=async(a:string,actor:string,target:string,detail:Record<string,unknown>={})=>{await admin.from('admin_audit_log').insert({actor_id:actor,action:a,target_id:target,detail})}
 if(action==='exit'){
   const meta=(caller.app_metadata??{}) as Record<string,unknown>
   const by=typeof meta.impersonated_by==='string'?meta.impersonated_by:null
   const {data:cp}=await admin.from('profiles').select('role').eq('id',caller.id).maybeSingle()
   if(!by&&cp?.role!=='owner')return json(origin,403,{error:'Not impersonating'})
   const targetId=by?caller.id:String(body.user_id??'')
   if(!/^[0-9a-f-]{36}$/i.test(targetId))return json(origin,400,{error:'Invalid user'})
   const {data:tu}=await admin.auth.admin.getUserById(targetId)
   const tm={...((tu?.user?.app_metadata??{}) as Record<string,unknown>)};delete tm.impersonated_by;delete tm.impersonation_expires
   await admin.auth.admin.updateUserById(targetId,{app_metadata:tm})
   await audit('impersonation_ended',by??caller.id,targetId,{via:'web'})
   return json(origin,200,{ok:true})
 }
 if(action!=='start')return json(origin,400,{error:'Unknown action'})
 const {data:cp}=await admin.from('profiles').select('role,is_disabled').eq('id',caller.id).maybeSingle()
 if(!cp||cp.is_disabled||cp.role!=='owner'){await audit('blocked_impersonation',caller.id,caller.id,{});return json(origin,403,{error:'Owner only'})}
 const targetId=String(body.user_id??'')
 if(!/^[0-9a-f-]{36}$/i.test(targetId)||targetId===caller.id)return json(origin,400,{error:'Invalid user'})
 const {data:target}=await admin.from('profiles').select('id,email,name,role,additional_roles,username,is_disabled,must_change_password').eq('id',targetId).maybeSingle()
 if(!target)return json(origin,404,{error:'User not found'})
 if(target.role==='owner')return json(origin,403,{error:'Owner cannot be impersonated or changed'})
 const held=[target.role,...(Array.isArray(target.additional_roles)?target.additional_roles:[])]
 if(!held.some(r=>['learner','parent','teacher'].includes(r)))return json(origin,403,{error:'Only teacher, student or parent'})
 if(target.must_change_password)return json(origin,403,{error:'User must set their password first'})
 if(target.is_disabled)return json(origin,403,{error:'Account is disabled'})
 const {data:tu}=await admin.auth.admin.getUserById(targetId)
 const email=tu?.user?.email||target.email
 if(!email)return json(origin,400,{error:'User has no sign-in email'})
 const expires=new Date(Date.now()+30*60_000).toISOString()
 const tm={...((tu?.user?.app_metadata??{}) as Record<string,unknown>),impersonated_by:caller.id,impersonation_expires:expires}
 const {error:ue}=await admin.auth.admin.updateUserById(targetId,{app_metadata:tm})
 if(ue)return json(origin,500,{error:'Could not start'})
 const {data:link,error:le}=await admin.auth.admin.generateLink({type:'magiclink',email})
 const tokenHash=link?.properties?.hashed_token
 if(le||!tokenHash)return json(origin,500,{error:'Could not sign in as user'})
 await audit('impersonation_started',caller.id,targetId,{via:'web',roles:held,expires})
 return json(origin,200,{token_hash:tokenHash,target:{id:targetId,name:target.name,role:target.role,roles:held,username:target.username},expires})
})
