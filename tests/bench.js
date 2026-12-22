const fs=require('fs'),vm=require('vm'),http=require('http'),assert=require('assert'),path=require('path');
const dir=path.resolve(process.argv[2]||'app/runtime');
let now=10000,launches=[],writes=0,reads=0,queue=[],evt;
function advance(end){
 while(queue.length){queue.sort((a,b)=>a.t-b.t);if(queue[0].t>end)break;
 const a=queue.shift();now=a.t;if(!a.cancelled)a.fn();}
 now=end;
}
let v=20;
const fakes={
 './channel':{open:()=>({url:()=>'',ready:()=>false,send:()=>false,close(){}})},
 fs:{readFileSync(){reads++;return '{"ip":"192.0.2.10","duration":2000,"position":"right"}'},writeFileSync(){writes++},renameSync(){}},
 child_process:{execFile(cmd,args,opts,cb){if(cmd.includes('luna-send'))launches.push([now,JSON.parse(args[3]).params.volume]);cb(null,'{"returnValue":true}');}},
 './sonos':{getState(ip,cb){cb(null,{volume:v,mute:false})}},
 './events':{subscribe(ip,onEvent,onState){evt=onEvent;onState(true);return {close(){}}}},
 './osd':{live:{owned:()=>false}}
};
vm.runInNewContext(fs.readFileSync(dir+'/watcher.js','utf8'),{require:n=>fakes[n],__dirname:dir,console,Date:{now:()=>now},process:{on(){}},setTimeout(fn,ms){let a={fn,t:now+ms};queue.push(a);return a},clearTimeout(a){if(a)a.cancelled=true}});
evt({volume:v});advance(11000);writes=reads=0;
for(let i=0;i<40;i++){advance(11000+i*25);evt({volume:++v});}
advance(12500);assert.equal(launches[0][0],11000);assert.equal(launches.at(-1)[1],60);
console.log({launches:launches.length,writes,reads,lastDelay:launches.at(-1)[0]-11975});
let connections=0;
const server=http.createServer((req,res)=>{req.resume();res.end(req.headers.soapaction.includes('Volume')?'<CurrentVolume>32</CurrentVolume>':'<CurrentMute>0</CurrentMute>')});
server.on('connection',()=>connections++);
server.listen(0,'127.0.0.1',async()=>{try{
 const speaker=require(dir+'/sonos.js');
 for(let i=0;i<50;i++)await new Promise((ok,fail)=>speaker.getState('127.0.0.1',(e,s)=>e?fail(e):ok(s),server.address().port));
 console.log({requests:100,connections});
}finally{server.close()}});
