import {rawFetch} from './raw-http.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from '../server.mjs';
import {commissioningCreate} from '../commissioning.mjs';

test('commissioning route enforces authentication and edit boundaries', async () => {
  const password = 'test1234';
  let name = 'Old';
  let calls = 0;
  let unavailable = false;
  const fetcher = async (url, options) => {
    calls++;
    assert.equal(url.pathname, '/core/api/irrigationos/commissioning/names');
    assert.equal(options.headers.Authorization, 'Bearer private-token');
    assert.equal(options.redirect, 'error');
    if (unavailable) throw Error('offline');
    if (options.method === 'GET') return Response.json({zones: [
      {property_id:'p', zone_id:'z', controller_slot:1, area_slot:1, display_name:name},
    ]});
    const edit = JSON.parse(options.body);
    if (edit.expected_name !== name) return new Response(null, {status:409});
    name = edit.display_name;
    return Response.json({display_name:name});
  };
  const server = createServer({password, url:'http://supervisor/core', token:'private-token', fetcher});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = 'http://127.0.0.1:' + server.address().port + '/api/commissioning/names';
    const auth = {Authorization:'Basic '+Buffer.from('irrigation:'+password).toString('base64')};
    const login=await rawFetch(new URL('/api/login',url),{method:'POST',headers:{'Content-Type':'application/json','Sec-Fetch-Site':'same-origin','X-IrrigationOS-Edit':'1'},body:JSON.stringify({password})});
    assert.equal(login.status,204);
    const headers = {Cookie:login.headers.get('set-cookie').split(';')[0], 'Content-Type':'application/json', 'Sec-Fetch-Site':'same-origin', 'X-IrrigationOS-Edit':'1'};
    const edit = {property_id:'p', zone_id:'z', expected_name:'Old', display_name:'New'};
    const post = (body, h=headers) => rawFetch(url,{method:'POST',headers:h,body:JSON.stringify(body)});
    assert.equal((await rawFetch(url)).status,401);
    assert.equal((await post(edit, {})).status,401);
    assert.equal((await post(edit, {...headers,'Sec-Fetch-Site':'cross-site'})).status,403);
    assert.equal((await post({...edit,runtime_seconds:60})).status,400);
    assert.equal((await post({...edit,display_name:' '})).status,400);
    assert.equal(calls,0);
    assert.equal((await post(edit)).status,200);
    assert.equal((await post(edit)).status,409);
    const readback = await rawFetch(url,{headers:auth});
    assert.equal(readback.headers.get('cache-control'),'no-store');
    assert.equal((await readback.json()).zones[0].display_name,'New');
    unavailable=true;
    assert.equal((await post({...edit,expected_name:'New'})).status,503);
    assert.equal(name,'New');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('creation rejects invalid input before upstream request', async () => {
  const server=createServer({password:'test1234',fetcher:async()=>{assert.fail('unexpected upstream request')}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const url='http://127.0.0.1:'+server.address().port+'/api/commissioning/create';
    const login=await rawFetch(new URL('/api/login',url),{method:'POST',headers:{'Content-Type':'application/json','Sec-Fetch-Site':'same-origin','X-IrrigationOS-Edit':'1'},body:JSON.stringify({password:'test1234'})});
    assert.equal(login.status,204);
    const headers={Cookie:login.headers.get('set-cookie').split(';')[0],'Content-Type':'application/json','Sec-Fetch-Site':'same-origin','X-IrrigationOS-Edit':'1'};
    for(const input of [{area_slot:0,display_name:'Garden'},{area_slot:4,display_name:' '},{area_slot:4,display_name:'Garden',runtime_seconds:30}]){
      assert.equal((await rawFetch(url,{method:'POST',headers,body:JSON.stringify(input)})).status,400);
    }
  } finally {await new Promise(resolve=>server.close(resolve))}
});

test('creation transport checks identity and propagates conflict', async () => {
  const input={area_slot:4,display_name:'Garden'};
  const profile={property_id:'property.primary',zone_id:'zone.4',controller_slot:1,area_slot:4,display_name:'Garden'};
  const config={url:'http://supervisor/core',token:'fixture',fetcher:async(url,options)=>{
    assert.equal(url.pathname,'/core/api/irrigationos/commissioning/create');
    assert.equal(options.method,'POST');
    assert.deepEqual(JSON.parse(options.body),input);
    return Response.json(profile);
  }};
  assert.deepEqual(await commissioningCreate(config,input),{status:200,body:profile});
  assert.equal((await commissioningCreate({...config,fetcher:async()=>Response.json({...profile,area_slot:5})},input)).status,503);
  assert.equal((await commissioningCreate({...config,fetcher:async()=>new Response(null,{status:409})},input)).status,409);
  assert.equal((await commissioningCreate({...config,fetcher:async()=>{throw Error('offline')}},input)).status,503);
});
