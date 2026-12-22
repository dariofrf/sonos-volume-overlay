'use strict';
const assert=require('assert'),http=require('http'),events=require('../app/runtime/events');
function xml(v,m){return '<e:propertyset><e:property><LastChange>&lt;Event xmlns=&quot;urn:schemas-upnp-org:metadata-1-0/RCS/&quot;&gt;&lt;InstanceID val=&quot;0&quot;&gt;&lt;Volume channel=&quot;LF&quot; val=&quot;99&quot;/&gt;&lt;Volume val=&quot;'+v+'&quot; channel=&quot;Master&quot;/&gt;&lt;Mute channel=&quot;Master&quot; val=&quot;'+m+'&quot;/&gt;&lt;/InstanceID&gt;&lt;/Event&gt;</LastChange></e:property></e:propertyset>';}
assert.deepStrictEqual(events.parse(xml(31,0)),{volume:31,mute:false});
assert.deepStrictEqual(events.parse(xml(50,1)),{volume:50,mute:true});
assert.deepStrictEqual(events.parse(xml(104,1)),{mute:true});
assert.deepStrictEqual(events.parse('<bad/>'),{});
let callback,subscription,seen=[],active=false,unsubscribe=false,done=false;
const server=http.createServer((req,res)=>{
 if(req.method==='SUBSCRIBE'){assert.equal(req.url,'/MediaRenderer/RenderingControl/Event');callback=new URL(req.headers.callback.slice(1,-1));res.writeHead(200,{SID:'uuid:mock',TIMEOUT:'Second-300'});res.end();}
 else if(req.method==='UNSUBSCRIBE'){unsubscribe=true;res.end();}else{res.writeHead(400);res.end();}
});
function notify(seq,v,m,path){return new Promise((resolve,reject)=>{
 const r=http.request({hostname:callback.hostname,port:callback.port,path:path||callback.pathname,method:'NOTIFY',headers:{NT:'upnp:event',NTS:'upnp:propchange',SID:'uuid:mock',SEQ:seq}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});r.on('error',reject);r.end(xml(v,m));
});}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
server.listen(0,'127.0.0.1',async()=>{
 try{
 subscription=events.subscribe('127.0.0.1',p=>seen.push(p),s=>active=s,server.address().port);
 for(let i=0;i<100&&!active;i++)await delay(20);
 assert(active);assert.equal(await notify(0,32,0),200);assert.equal(await notify(1,33,1),200);
 assert.equal(await notify(1,99,1),200);assert.equal(await notify(0,99,1),200);
 assert.equal(await notify(2,99,1,'/wrong'),412);
 await delay(50);assert.deepStrictEqual(seen,[{volume:32,mute:false},{volume:33,mute:true}]);
 subscription.close();for(let i=0;i<50&&!unsubscribe;i++)await delay(20);assert(unsubscribe);
 done=true;console.log('PASS: GENA subscribe, real HTTP NOTIFY, volume/mute, channel filtering, duplicate/stale rejection, callback token, unsubscribe.');
 }catch(e){console.error(e);process.exitCode=1;}finally{if(!done&&subscription)subscription.close();server.close();}
});
