import { supabase } from './supabase'
const KEY='abqi-impersonation'
export interface Impersonation{targetId:string;name:string;role:string;expires:string;ownerAccess:string;ownerRefresh:string}
export function getImpersonation():Impersonation|null{try{const v=JSON.parse(sessionStorage.getItem(KEY)||'null');return v&&new Date(v.expires)>new Date()?v:null}catch{return null}}
export async function signInAs(userId:string){
  const {data:sess}=await supabase.auth.getSession();const owner=sess.session
  if(!owner)throw new Error('Sign in required')
  const {data,error}=await supabase.functions.invoke('owner-impersonate',{body:{action:'start',user_id:userId}})
  if(error||!data?.token_hash)throw new Error(data?.error||error?.message||'Could not sign in as user')
  sessionStorage.setItem(KEY,JSON.stringify({targetId:data.target.id,name:data.target.name,role:data.target.role,expires:data.expires,ownerAccess:owner.access_token,ownerRefresh:owner.refresh_token}))
  const {error:ve}=await supabase.auth.verifyOtp({type:'magiclink',token_hash:data.token_hash})
  if(ve){sessionStorage.removeItem(KEY);throw ve}
  window.location.assign('/dashboard')
}
export async function exitImpersonation(){
  const imp=getImpersonation()
  try{await supabase.functions.invoke('owner-impersonate',{body:{action:'exit'}})}catch{/* restore anyway */}
  sessionStorage.removeItem(KEY)
  if(imp?.ownerAccess&&imp?.ownerRefresh){
    const {error}=await supabase.auth.setSession({access_token:imp.ownerAccess,refresh_token:imp.ownerRefresh})
    if(!error){window.location.assign('/admin/users');return}
  }
  await supabase.auth.signOut({scope:'local'});window.location.assign('/sign-in')
}
