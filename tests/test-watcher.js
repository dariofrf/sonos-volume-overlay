'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
let poll,eventCb,activeCb,launches=[],callbacks=[],timers=[],fakeState={volume:32,mute:false};
const config={ip:'192.0.2.10',duration:2000,position:'right',design:'amber',hideNative:false};
const fakes={
 './channel':{open:()=>({url:()=>'',ready:()=>false,send:()=>false,close(){}})},
 fs:{readFileSync:()=>JSON.stringify(config),writeFileSync(){},renameSync(){}},
 child_process:{execFile(cmd,args,opts,cb){if(cmd.includes('luna-send')){launches.push(JSON.parse(args[3]).params);callbacks.push(cb);}else cb(null,'ok');}},
 './sonos':{getState(ip,cb){poll=cb;}},
 './events':{subscribe(ip,onEvent,onState){eventCb=onEvent;activeCb=onState;return {close(){}};}},
 './osd':{live:{owned:()=>false}}
};
let now=10000;const context={require:n=>fakes[n],__dirname:'/fake',console:{error(){},log(){}},Date:{now:()=>now},JSON,String,Number,process:{on(){},exit(){}},setTimeout(fn,ms){timers.push({fn,ms});return timers.length;},clearTimeout(){}};
vm.runInNewContext(fs.readFileSync(require.resolve('../app/runtime/watcher.js'),'utf8'),context);
poll(null,fakeState);assert.equal(launches.length,0);
activeCb(true);eventCb({volume:33});assert.equal(launches.length,1);assert.equal(launches[0].volume,33);assert.equal(launches[0].design,'amber');
eventCb({volume:34});eventCb({volume:35});assert.equal(launches.length,1);
callbacks.shift()(null,'{"returnValue":true}');assert.equal(launches.length,1);now+=50;timers.find(x=>x.ms===50).fn();assert.equal(launches[1].volume,35);
callbacks.shift()(new Error('transient'));let retry=timers.find(x=>x.ms===140);assert(retry);now+=140;retry.fn();assert.equal(launches[2].volume,35);
callbacks.shift()(null,'{"returnValue":true}');
now+=100;eventCb({mute:true});assert.equal(launches[3].mute,true);assert.notEqual(launches[3].sequence,launches[0].sequence);
console.log('PASS: initial silence, immediate event launch, coalescing latest update, retry failed launch, mute, unique launch ID.');
