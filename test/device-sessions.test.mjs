import {rawFetch} from './raw-http.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {deviceSessions,SESSION_SECONDS} from '../auth.mjs';
import {createServer} from '../server.mjs';
test('device sessions persist, expire, revoke and invalidate on password change',()=>{
 const dir=mkdtempSync(join(tmpdir(),'irrigation-'));const path=join(dir,'sessions.json');let time=1000;const clock=()=>time;
 try{let s=deviceSessions('test1234',path,clock);const cookie=s.issue();const token=cookie.split(';')[0];assert.match(cookie,/Secure; HttpOnly; SameSite=Strict; Max-Age=15552000/);assert.equal(s.valid(token),true);s=deviceSessions('test1234',path,clock);assert.equal(s.valid(token),true);assert.equal(deviceSessions('changed1234',path,clock).valid(token),false);assert.equal(s.valid(token+'; '+token),false);assert.equal(s.valid(token+'a'),false);const other=s.issue().split(';')[0];assert.match(s.revoke(token),/Max-Age=0/);s=deviceSessions('test1234',path,clock);assert.equal(s.valid(token),false);assert.equal(s.valid(other),true);time+=SESSION_SECONDS*1000;assert.equal(s.valid(other),false)}finally{rmSync(dir,{recursive:true,force:true})}
});
test('explicit browser login, cached Basic rejection and logout',async()=>{
 const s=createServer({password:'test1234'});await new Promise(r=>s.listen(0,'127.0.0.1',r));try{const u='http://127.0.0.1:'+s.address().port;const Authorization='Basic '+Buffer.from('irrigation:test1234').toString('base64');const nav={'sec-fetch-mode':'navigate','sec-fetch-site':'same-origin',Authorization};const login=await rawFetch(u+'/',{headers:nav});assert.match(await login.text(),/Sign in for 180 days/);const headers={'sec-fetch-site':'same-origin','x-irrigationos-edit':'1','content-type':'application/json'};const body=JSON.stringify({password:'test1234'});assert.equal((await rawFetch(u+'/api/login',{method:'POST',body})).status,403);const r=await rawFetch(u+'/api/login',{method:'POST',headers,body});assert.equal(r.status,204);const Cookie=r.headers.get('set-cookie').split(';')[0];assert.equal((await rawFetch(u+'/api/status',{headers:{Cookie}})).status,200);assert.equal((await rawFetch(u+'/api/logout',{method:'POST',headers:{Cookie}})).status,403);assert.equal((await rawFetch(u+'/api/logout',{method:'POST',headers:{Cookie,...headers}})).status,204);assert.equal((await rawFetch(u+'/api/status',{headers:{Cookie,Authorization,'sec-fetch-site':'same-origin'}})).status,401);assert.match(await (await rawFetch(u+'/',{headers:nav})).text(),/Sign in for 180 days/)}finally{await new Promise(r=>s.close(r))}
});
