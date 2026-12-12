import fs from 'node:fs'
import { createClient } from '@supabase/supabase-js'
const env={}
for (const l of fs.readFileSync('.env.upload.local','utf8').split(/\r?\n/)){const m=l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);if(m)env[m[1]]=m[2]}
const sb=createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}})
const {data:ps,error}=await sb.from('records').select('id,data').eq('kind','projects')
console.log(error?.message, ps?.map(p=>[p.id,p.data.name,(p.data.members||[]).length,p.data.joinCode?'jc':'']))
for(const p of ps||[]){const {count}=await sb.from('records').select('*',{count:'exact',head:true}).eq('data->>projectId',p.id);console.log(p.id,count)}
const {data:us}=await sb.from('records').select('id,data').eq('kind','users');console.log(us.map(u=>[u.id,u.data.name,u.data.role]))
