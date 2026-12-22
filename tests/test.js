'use strict';
const assert=require('assert'), http=require('http'), sonos=require('../app/runtime/sonos');
let volume=32,mute=0,mode='ok',requests=[];
const server=http.createServer((req,res)=>{
 let body='';req.on('data',x=>body+=x);req.on('end',()=>{
 requests.push(req.headers.soapaction);
 assert.equal(req.method,'POST');assert.equal(req.url,'/MediaRenderer/RenderingControl/Control');
 assert(body.includes('<Channel>Master</Channel>'));assert(body.includes('<InstanceID>0</InstanceID>'));
 if(mode==='error'){res.writeHead(500);return res.end('bad');}
 const isVolume=req.headers.soapaction.includes('GetVolume');
 const tag=isVolume?'CurrentVolume':'CurrentMute';
 res.end('<s:Envelope><s:Body><u:Response><'+tag+'>'+(isVolume?volume:mute)+'</'+tag+'></u:Response></s:Body></s:Envelope>');
 });
});
server.listen(0,'127.0.0.1',async()=>{
 const port=server.address().port;
 const get=()=>new Promise((resolve,reject)=>sonos.getState('127.0.0.1',(e,v)=>e?reject(e):resolve(v),port));
 try{
 assert(sonos.validIP('192.0.2.10'));assert(!sonos.validIP('192.0.2.10;id'));assert(!sonos.validIP('256.1.1.1'));
 assert.deepStrictEqual(await get(),{volume:32,mute:false});
 volume=75;mute=1;assert.deepStrictEqual(await get(),{volume:75,mute:true});
 volume=101;await assert.rejects(get(),/Invalid CurrentVolume/);
 mode='error';await assert.rejects(get(),/HTTP 500/);
 assert(requests.every(x=>/GetVolume|GetMute/.test(x)));
 console.log('PASS: volume, mute, changes, invalid response, HTTP errors, IP validation; requests read only.');
 }catch(e){console.error(e);process.exitCode=1;}finally{server.close();}
});
