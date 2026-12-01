import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from '../server.mjs';
import {once} from 'node:events';
test('public branding assets have correct MIME and dimensions without exposing protected routes',async t=>{
 const server=createServer({password:'test-password'}).listen(0,'127.0.0.1');
 await once(server,'listening');t.after(()=>{server.closeAllConnections();server.close()});
 const base='http://127.0.0.1:'+server.address().port;
 const manifest=await fetch(base+'/manifest.webmanifest');assert.equal(manifest.status,200);const m=await manifest.json();assert.equal(m.icons.length,2);
 for(const [path,size] of [...m.icons.map(i=>[i.src,Number(i.sizes.split('x')[0])]),['/icons/approved-v1/icon-16.png',16],['/icons/approved-v1/icon-32.png',32],['/apple-touch-icon.png?v=approved-v1',180],['/apple-touch-icon-precomposed.png',180]]){
 const r=await fetch(base+path);assert.equal(r.status,200,path);assert.equal(r.headers.get('content-type'),'image/png');const b=Buffer.from(await r.arrayBuffer());assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(b.readUInt32BE(16),size);assert.equal(b.readUInt32BE(20),size);
 }
 const ico=await fetch(base+'/favicon.ico');assert.equal(ico.status,200);assert.equal(ico.headers.get('content-type'),'image/x-icon');assert.equal(Buffer.from(await ico.arrayBuffer()).readUInt32LE(0),65536);
 for(const path of ['/api/status','/api/commissioning/names','/app.js','/icons/unknown.png'])assert.equal((await fetch(base+path)).status,401);
});
