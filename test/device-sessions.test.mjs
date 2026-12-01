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
test('authenticated root issues cookie, cookie authorizes API, logout revokes',async()=>{
 const s=createServer({password:'test1234'});await new Promise(r=>s.listen(0,'127.0.0.1',r));try{const u='http://127.0.0.1:'+s.address().port;const r=await fetch(u+'/',{headers:{Authorization:'Basic '+Buffer.from('irrigation:test1234').toString('base64')}});assert.equal(r.status,200);const Cookie=r.headers.get('set-cookie').split(';')[0];assert.equal((await fetch(u+'/api/status',{headers:{Cookie}})).status,200);assert.equal((await fetch(u+'/api/logout',{method:'POST',headers:{Cookie}})).status,403);assert.equal((await fetch(u+'/api/logout',{method:'POST',headers:{Cookie,'sec-fetch-site':'same-origin','x-irrigationos-edit':'1'}})).status,204);assert.equal((await fetch(u+'/api/status',{headers:{Cookie}})).status,401)}finally{await new Promise(r=>s.close(r))}
});
