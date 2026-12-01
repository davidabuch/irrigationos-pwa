import {timingSafeEqual} from 'node:crypto';export function authorized(header,password){if(typeof password!=='string'||password.length<8||typeof header!=='string'||!header.startsWith('Basic '))return false;const expected=Buffer.from('irrigation:'+password);const supplied=Buffer.from(header.slice(6),'base64');return supplied.length===expected.length&&timingSafeEqual(supplied,expected)}
import {createHmac,randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
export const SESSION_SECONDS=180*24*60*60;
export function deviceSessions(password,path,now=Date.now){
 const key=typeof password==='string'&&password.length>=8?password:null;
 const digest=token=>createHmac('sha256',key).update('irrigation-device:'+token).digest('hex');
 let records={};
 if(path){try{records=JSON.parse(readFileSync(path,'utf8'));if(!records||Array.isArray(records)||typeof records!=='object')throw Error('Invalid session store')}catch(e){if(e.code!=='ENOENT')throw e}}
 const save=next=>{if(path){writeFileSync(path+'.tmp',JSON.stringify(next),{mode:0o600});renameSync(path+'.tmp',path)}records=next};
 const tokenFrom=header=>{const matches=(header||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith('__Host-irrigation_device='));if(matches.length!==1)return null;const token=matches[0].slice('__Host-irrigation_device='.length);return /^[a-f0-9]{64}$/.test(token)?token:null};
 const cookie=(token,age)=>'__Host-irrigation_device='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
 return {
  valid(header){const t=tokenFrom(header);return !!(key&&t&&Number.isFinite(records[digest(t)])&&records[digest(t)]>now())},
  issue(){if(!key)throw Error('Session unavailable');const t=randomBytes(32).toString('hex');const next=Object.fromEntries(Object.entries(records).filter(([,expiry])=>expiry>now()));next[digest(t)]=now()+SESSION_SECONDS*1000;save(next);return cookie(t,SESSION_SECONDS)},
  revoke(header){const t=tokenFrom(header);if(key&&t){const next={...records};delete next[digest(t)];save(next)}return cookie('',0)}
 };
}
