'use strict';
var fs=require('fs'),execFile=require('child_process').execFile,sonos=require('./sonos'),events=require('./events');
var dir='/var/lib/sonos-volume-overlay',path=dir+'/config.json',statusPath='/tmp/sonos-volume-state/status.json';
var app='org.synnc.sonosvolume',lastIP=null,timer=null,activeUntil=0,queued=null,launching=false,stopped=false,failure=false,lastStatus='';
var lastOsdError='',osdRetry=0,osdApplied=null,osdBusy=false,osdWanted=false,subscription=null,eventActive=false,state={},revision=0,seq=0,polling=false,retryTimer=null,launchAttempts=0, lastEventAt=0, fallbackUntil=0;
var channel=require('./channel').open(function(){if(!stopped)publish();});
var proven=false,direct=0,launchCount=0,misses=0,lastUpdate=null,lastCheck=0,broken=false;
function native(shouldHide){
 osdWanted=shouldHide;
 if(osdBusy||osdApplied===shouldHide&&(!shouldHide||Date.now()-lastCheck<60000))return;
 lastCheck=Date.now();
 if(Date.now()<osdRetry&&shouldHide)return;
 osdBusy=true;
 execFile('/usr/bin/node',[__dirname+'/osd.js',shouldHide?'hide':'restore'],{timeout:10000},function(e,out,err){
  osdBusy=false;
  if(e){osdApplied=null;lastOsdError=String(err||e.message).trim().slice(0,250);osdRetry=Date.now()+15000;console.error('Native OSD:',lastOsdError);}
  else{osdApplied=shouldHide;lastOsdError='';}
  if(!stopped){publish();if(osdWanted!==shouldHide)native(osdWanted);}
  else if(shouldHide)native(false);
  else process.exit(0);
 });
}
var settings=null,readAt=0,nextLaunch=0,launchTimer=null,statusTimer=null,pendingStatus='';
function config(){
 if(!settings||Date.now()-readAt>=1000||Date.now()<readAt){
  try{settings=JSON.parse(fs.readFileSync(path,'utf8'));}catch(e){settings=settings||{ip:'',duration:2000,position:'right'};}
  readAt=Date.now();
 }
 return settings;
}
function status(obj){pendingStatus=JSON.stringify(obj);
 if(statusTimer||pendingStatus===lastStatus||stopped)return;
 statusTimer=setTimeout(function(){
 statusTimer=null;var str=pendingStatus;if(stopped||str===lastStatus)return;try{fs.writeFileSync(statusPath+'.tmp',str,{mode:384});fs.renameSync(statusPath+'.tmp',statusPath);lastStatus=str;}catch(e){}},250);}
function publish(){
 if(typeof state.volume!=='number'||typeof state.mute!=='boolean')return;
 status({connected:!failure,volume:state.volume,mute:state.mute,osdHidden:osdApplied===true,osdError:lastOsdError,mode:(eventActive&&lastEventAt&&Date.now()>fallbackUntil?'Live events':'Fast polling')+' · Direct '+direct+' · Launch '+launchCount+' · Timeout '+misses});
}
function flush(){
 if(stopped||launching||!queued||retryTimer)return;
 if(launchTimer)return;
 var wait=nextLaunch-Date.now();
 if(wait>0&&wait<=50){launchTimer=setTimeout(function(){launchTimer=null;flush();},wait);return;}
 nextLaunch=Date.now()+50;
 launchCount++;var data=queued;queued=null;launching=true;data.channel=channel.url();
 execFile('/usr/bin/luna-send',['-n','1','luna://com.webos.applicationManager/launch',JSON.stringify({id:app,params:data})],{timeout:1800},function(e,out){
  launching=false;if(stopped)return;
  if(e||!/"returnValue"\s*:\s*true/.test(out||'')){
   broken=true;native(false);console.error('Overlay launch failed:',e?e.message:out);
   if(!queued&&data.sequence===lastUpdate&&++launchAttempts<=2)queued=data;
   if(queued){retryTimer=setTimeout(function(){retryTimer=null;flush();},140);}
  }else{launchAttempts=0;broken=false;if(!failure)native(config().hideNative===true);publish();flush();}
 });
}
function accept(partial,c){
 var before=typeof state.volume==='number'&&typeof state.mute==='boolean'?state.volume+':'+state.mute:null;
 if(typeof partial.volume==='number')state.volume=partial.volume;
 if(typeof partial.mute==='boolean')state.mute=partial.mute;
 if(typeof state.volume!=='number'||typeof state.mute!=='boolean')return;
 failure=false;var key=state.volume+':'+state.mute;
 if(before!==null&&before!==key){
  activeUntil=Date.now()+3000;
  var update={volume:state.volume,mute:state.mute,duration:c.duration,position:c.position,design:c.design||"liquid",sequence:String(Date.now())+"-"+(++seq)};
  queued=null;launchAttempts=0;lastUpdate=update.sequence;
  if(!channel.send(update,function(missed){
   if(!stopped&&missed.sequence===lastUpdate){misses++;queued=missed;flush();}
  })){queued=update;flush();}else direct++;
 }
 publish();
}
function reset(ip){
 if(subscription)subscription.close();lastIP=ip;state={};revision++;eventActive=false;proven=false;lastEventAt=0;fallbackUntil=0;broken=false;if(osdApplied===true)native(false);
 subscription=events.subscribe(ip,function(data){if(stopped||lastIP!==ip)return;if(typeof state.volume==='number'&&typeof state.mute==='boolean'&&
 ((typeof data.volume==='number'&&data.volume!==state.volume)||(typeof data.mute==='boolean'&&data.mute!==state.mute)))proven=true;
 revision++;lastEventAt=Date.now();accept(data,config());},function(active){if(stopped||lastIP!==ip)return;eventActive=active;if(!active){lastEventAt=0;proven=false;}publish();});
}
function poll(){
 if(stopped||polling)return;polling=true;
 var c=config();if(c.ip!==lastIP)reset(c.ip);
 var rev=revision;sonos.getState(c.ip,function(e,data){
  polling=false;if(stopped)return;
  if(e&&rev===revision){fallbackUntil=Date.now()+30000;if(!failure)console.error('Sonos:',e.message);failure=true;native(false);status({connected:false,error:e.message});timer=setTimeout(poll,1200);return;}
  if(!e&&rev===revision){if(state.volume!==undefined&&(data.volume!==state.volume||data.mute!==state.mute)){proven=false;fallbackUntil=Date.now()+30000;}accept(data,c);}
  native(c.hideNative===true&&!broken&&!failure&&typeof state.volume==="number");
  publish();timer=setTimeout(poll,eventActive&&lastEventAt&&Date.now()>fallbackUntil?(Date.now()<activeUntil?450:(proven?1250:650)):(Date.now()<activeUntil?130:220));
 });
}
function stop(){stopped=true;channel.close();clearTimeout(statusTimer);clearTimeout(launchTimer);clearTimeout(timer);clearTimeout(retryTimer);if(subscription)subscription.close();osdRetry=0;native(false);if(!osdBusy)process.exit(0);}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
poll();
