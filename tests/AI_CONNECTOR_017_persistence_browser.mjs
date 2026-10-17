import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import {chromium,devices} from 'playwright';
import {fixture,USER_A,jwt} from './AI_CONNECTOR_001_helpers.mjs';
import {handleConnector} from '../worker/connector/index.js';
import {store} from '../worker/connector/store.js';
import {hash} from '../worker/connector/security.js';

test('Desktop and Android recover an expired login and a lost approval response without repeating login or creating duplicate grants',async()=>{
  const f=fixture();f.env.AV_CONNECTOR_DEV='true';
  const approvalCounts=new Map();
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,f.env.AV_CONNECTOR_ORIGIN);
      if(url.pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end("window.ACMS_CONFIG={supabaseUrl:'https://auth-fixture.supabase.co',supabasePublishableKey:'fixture'};");return;}
      if(url.pathname==='/ai-connector.html'||url.pathname.startsWith('/assets/')){
        res.setHeader('Content-Type',url.pathname.endsWith('.js')?'text/javascript':url.pathname.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile('public'+url.pathname));return;
      }
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const body=Buffer.concat(chunks),request=new Request(url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body}:{})});
      const response=await handleConnector(request,f.env,{authenticate:f.authenticate,dispatch:async()=>Response.json({ok:true})});
      if(url.pathname==='/oauth/approve'){
        const args=JSON.parse(body),count=(approvalCounts.get(args.id)||0)+1;approvalCounts.set(args.id,count);
        assert.equal(args.persistent,true);
        if(count===1){res.destroy();return;}
      }
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
    }catch(error){res.writeHead(500);res.end(error.message);}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=f.env.AV_CONNECTOR_ORIGIN='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  try{
    for(const options of [{viewport:{width:1440,height:900}},devices['Pixel 7']]){
      const context=await browser.newContext(options),user={id:USER_A,email:'mobile-fixture@example.test'};
      await context.addInitScript(session=>sessionStorage.setItem('acms_supabase_session_v2',JSON.stringify(session)),{access_token:jwt(USER_A,-60),refresh_token:'fixture-browser-refresh',expires_at:Math.floor(Date.now()/1000)-60,user});
      let refreshes=0;
      await context.route('https://auth-fixture.supabase.co/**',async route=>{refreshes++;assert.equal(route.request().postDataJSON().refresh_token,'fixture-browser-refresh');await route.fulfill({json:{access_token:jwt(USER_A),refresh_token:'fixture-browser-rotated',expires_in:3600,user}});});
      await context.route('https://client.test/**',route=>route.fulfill({body:'Connected fixture client'}));
      const client=await store(f.env,'/client/create',{redirect_uris:['https://client.test/cb']}),verifier='a'.repeat(50);
      const query=new URLSearchParams({client_id:client.client_id,redirect_uri:client.redirect_uris[0],response_type:'code',resource:base+'/mcp',scope:'arbor:read',state:'mobile-state-fixture-017',code_challenge:await hash(verifier),code_challenge_method:'S256'});
      const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.goto(base+'/oauth/authorize?'+query);await page.locator('#approve:not([disabled])').waitFor();
      const pending=new URL(page.url()).searchParams.get('pending');assert.equal(await page.locator('#persistent').count(),0);
      await page.locator('#approve').click();await page.waitForURL('https://client.test/cb**');
      assert.equal(refreshes,1);assert.equal(approvalCounts.get(pending),2);
      const tokens=await store(f.env,'/exchange',{code:new URL(page.url()).searchParams.get('code'),client_id:client.client_id,redirect_uri:client.redirect_uris[0],resource:base+'/mcp',code_verifier:verifier});
      const resolved=await store(f.env,'/resolve',{token:tokens.access_token,resource:base+'/mcp'});
      assert.equal(resolved.delegation.persistent,true);
      const connections=(await store(f.env,'/connections',{user_id:USER_A})).connections;
      assert.equal(connections.filter(item=>item.client_id===client.client_id).length,1);assert.ok(connections.every(item=>item.expires===null));assert.deepEqual(errors,[]);
      await context.close();
    }
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});
