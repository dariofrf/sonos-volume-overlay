const vm=require('vm'),fs=require('fs');
let event,volume=20;
const fakes={
 fs:{readFileSync:()=>JSON.stringify({ip:'192.0.2.10',duration:2000,position:'right'}),writeFileSync(){},renameSync(){}},
 child_process:{execFile(cmd,args,opts,cb){if(cmd.includes('luna-send'))console.log(args[3]);setImmediate(()=>cb(null,'{"returnValue":true}'));}},
 './sonos':{getState(ip,cb){cb(null,{volume,mute:false})}},
 './events':{subscribe(ip,onEvent,onState){event=onEvent;onState(true);return {close(){}}}},
 './channel':require('../app/runtime/channel')
};
const ctx={require:n=>fakes[n],__dirname:'/fake',console,Date,process,setTimeout,clearTimeout};
vm.runInNewContext(fs.readFileSync(require.resolve('../app/runtime/watcher.js'),'utf8'),ctx);
process.stdin.on('data',d=>{
 if(d.toString().trim()==='burst'){let t=setInterval(()=>{event({volume:++volume});if(volume===60){clearInterval(t);setTimeout(()=>console.log(JSON.stringify({direct:ctx.direct,launch:ctx.launchCount,miss:ctx.misses})),350);}},25);}
 else event({volume:++volume});
});
