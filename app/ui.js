/* Window lifecycle technique adapted from MIT-licensed Webos-EARC-Volume-Overlay.
   See LICENSE-upstream. All Sonos logic and visual design are independent. */
(function(){
'use strict';
var id='org.synnc.sonosvolume', o=document.getElementById('overlay'), timer=null, fade=null, focusTimer=null, preview=false, busy=false, loadingConfig=true, current=null;
function el(x){return document.getElementById(x);}
var designs=['liquid','minimal','mint','amber','classic'],names=['Liquid Glass','Minimal Glass','Vertical Mint','Circular Amber','Sonos Classic'];
var picked='',styleKey='sonos.overlay.style',lastStyleSave=true;
try{var stored=localStorage.getItem(styleKey);if(designs.indexOf(stored)>=0)picked=stored;}catch(ignore){}
function choose(style){
 if(designs.indexOf(style)<0)return;
 picked=style;el('design').value=style;
 try{localStorage.setItem(styleKey,style);lastStyleSave=localStorage.getItem(styleKey)===style;}catch(ignore){lastStyleSave=false;}
 sample();
}
if(picked)el('design').value=picked;
function paint(p,n){
 var design=picked||(designs.indexOf(p.design)>=0?p.design:'liquid'),v=p.mute?0:n;
 el('number').textContent=String(Math.round(n));
 el('fill').style.transform=(design==='minimal'||design==='classic')?'translateX('+(v-100)+'%)':'translateY('+(100-v)+'%)';
 if(design==='amber'){
  el('arc').style.strokeDashoffset=String(295.3097*(1-v/100));
  el('arc').style.visibility=v?'visible':'hidden';
 }
 o.className=design+' '+(p.position==='left'?'left ':'')+(p.mute?'quiet muted ':n===0?'quiet ':n<30?'low ':'')+'show';
}
function sample(){
 if(document.body.className!=='setup')return;
 var c=options(),i=designs.indexOf(c.design);
 el('design').textContent=names[i];
 el('chosen').textContent=names[i]+(picked?(lastStyleSave?' · Saved locally':' · Press Save & enable'):'');
 el('position').textContent=(i===0||i===2?'Centre ':'Bottom ')+c.position;
 if(o.parentNode!==el('stage'))el('stage').appendChild(o);
 c.mute=current&&current.mute;paint(c,current?current.volume:32);
}
function cycle(step){
 var i=designs.indexOf(options().design);
 choose(designs[(i+step+designs.length)%designs.length]);
}
el('design').onclick=function(e){
 var rect=this.getBoundingClientRect();
 cycle(e.detail&&e.clientX<rect.left+rect.width*.25?-1:1);
};
function options(){return {design:el('design').value,ip:el('ip').value.trim(),duration:Number(el('duration').value),position:el('position').value,hideNative:el('hideNative').value==='true'};}
function setHide(v){el('hideNative').value=v?'true':'false';el('hideNative').textContent=v?'On':'Off';}
function setChoices(d,p){el('duration').value=String(d);el('duration').textContent=(d/1000)+' seconds';el('position').value=p;sample();}
function valid(ip){return /^\d{1,3}(\.\d{1,3}){3}$/.test(ip)&&ip.split('.').every(function(n){return +n<=255&&String(+n)===n;});}
function root(command,cb){
 if(!window.PalmServiceBridge)return cb(new Error('Homebrew root service unavailable.'));
 var b=new PalmServiceBridge(),done=false,t=setTimeout(function(){finish(new Error('Homebrew service timeout'));},30000);
 function finish(e,out){if(done)return;done=true;clearTimeout(t);try{b.cancel();}catch(ignore){}cb(e,out);}
 b.onservicecallback=function(raw){try{var r=JSON.parse(raw),out=r.stdoutString||'';if(r.returnValue===false||r.error||out.indexOf('SONOS_OK')<0)return finish(new Error((r.errorText||r.stderrString||out||'Root command failed').slice(0,350)));finish(null,out);}catch(e){finish(e);}};
 try{b.call('luna://org.webosbrew.hbchannel.service/exec',JSON.stringify({command:command}));}catch(e){finish(e);}
}
var locate='set -e\nAPP_DIR=\nfor BASE in /media/developer/apps/usr/palm/applications /media/cryptofs/apps/usr/palm/applications; do\n if [ -f "$BASE/'+id+'/runtime/control.sh" ]; then APP_DIR="$BASE/'+id+'"; break; fi\ndone\n[ -n "$APP_DIR" ] || { echo app-not-found; exit 1; }\n';
function run(args,cb){root(locate+'/bin/sh "$APP_DIR/runtime/control.sh" '+args,cb);}
function setStatus(s,kind){el('status').textContent=s;el('status').className='status '+(kind||'');}
function refresh(){
 if(busy||document.body.className!=='setup')return;
 run('status',function(e,out){
 if(e){setStatus(e.message,'bad');return;}
 var lines=out.split('\n'),running=lines.indexOf('running')>=0,auto=lines.indexOf('autostart')>=0,st=null;
 lines.forEach(function(line){try{var p=JSON.parse(line);if(p.ip&&loadingConfig){el('design').value=picked||(designs.indexOf(p.design)>=0?p.design:'liquid');el('ip').value=p.ip;setChoices(p.duration,p.position);setHide(p.hideNative===true);}if(typeof p.connected==='boolean')st=p;}catch(e){}});
 loadingConfig=false;current=st&&st.connected?st:null;
 sample();el('reading').textContent=current?'Sonos · '+(current.mute?'Muted ('+current.volume+')':current.volume+'%'):'Sample volume · 32';
 setStatus((running?'Service running':'Service disabled')+' · '+(auto?'Auto-start on':'Auto-start off')+(st?(st.connected?' · Sonos connected'+(st.mode?' · '+st.mode:'')+(st.osdError?' · OSD: '+st.osdError:(st.osdHidden?' · LG icons hidden':'')):' · '+st.error):''),current?'good':'');
 });}
function change(action){
 if(busy)return;var c=options();if(action!=='disable'&&(designs.indexOf(c.design)<0||!valid(c.ip)||[1500,2000,3000,4000].indexOf(c.duration)<0||['left','right'].indexOf(c.position)<0)){setStatus('Enter a valid IPv4 address.','bad');return;}
 busy=true;setStatus('Applying…');
 var args=action==='disable'?'disable':'save '+c.ip+' '+c.duration+' '+c.position+' '+String(c.hideNative)+' '+c.design;
 run(args,function(e){if(e||action==='disable'){busy=false;if(e)setStatus(e.message,'bad');else refresh();return;}run(action,function(er){busy=false;if(er)setStatus(er.message,'bad');else refresh();});});
}
function input(passive){if(!window.PalmSystem)return;try{if(PalmSystem.setInputRegion)PalmSystem.setInputRegion([{x:0,y:0,width:passive?0:1920,height:passive?0:1080}]);if(PalmSystem.setKeyMask)PalmSystem.setKeyMask(['KeyMaskDefault']);}catch(e){}}
function mode(passive){if(!window.PalmSystem)return;try{PalmSystem.setWindowProperty('needFocus',passive?'false':'true');PalmSystem.setWindowProperty('_WEBOS_WINDOW_TYPE',passive?'_WEBOS_WINDOW_TYPE_FLOATING':'_WEBOS_WINDOW_TYPE_CARD');}catch(e){}input(passive);}
function activate(){try{if(window.PalmSystem&&PalmSystem.activate)PalmSystem.activate();}catch(e){}}
var lastSequence=null;
function clear(){clearTimeout(timer);clearTimeout(fade);}
var link=null,endpoint='';
function disconnect(){
 endpoint='';if(link){var old=link;link=null;old.abort();}
}
function listen(url,id){
 if(!url||!/^http:\/\/127\.0\.0\.1:\d{1,5}\/[a-f0-9]{48}\/$/.test(url)||!/^\d+-\d+$/.test(id))return;
 disconnect();endpoint=url;
 var xhr=link=new XMLHttpRequest();
 xhr.onload=function(){
  if(link!==xhr)return;link=null;
  if(xhr.status!==200||document.hidden||document.body.className!=='floating')return;
  var data=parse(xhr.responseText);if(typeof data.volume!=='number'||!data.sequence)return;
  show(data,false);
  if(lastSequence===data.sequence)listen(url,lastSequence);
 };
 xhr.onerror=function(){if(link===xhr)link=null;};
 xhr.open('GET',url+id,true);xhr.send();
}
function setup(){var wasPreview=preview;disconnect();clearTimeout(focusTimer);clear();preview=false;document.body.className='setup';o.className='';mode(false);activate();sample();el(wasPreview?'design':'ip').focus();refresh();}
function parse(p){try{if(typeof p==='string')p=JSON.parse(p);}catch(e){p={};}return p&&typeof p==='object'?(p.params||p):{};}
function show(p,test){
 var n=Number(p.volume);if(!isFinite(n)||n<0||n>100)return;
 if(!test&&p.sequence&&p.sequence===lastSequence)return;
 if(!test&&p.sequence){
  if(lastSequence&&p.sequence.split('-')[0]===lastSequence.split('-')[0]&&Number(p.sequence.split('-')[1])<Number(lastSequence.split('-')[1]))return;
  lastSequence=p.sequence;
 }
 clear();var already=document.body.className==='floating'&&o.className.indexOf('show')>=0&&!document.hidden;
 preview=test===true;document.body.className='floating';if(!already)mode(true);
 if(o.parentNode!==document.body)document.body.appendChild(o);
 paint(p,n);
 if(!already){activate();input(true);}
 if(!already)focusTimer=setTimeout(function(){if(document.body.className==='floating'){try{PalmSystem.setWindowProperty('needFocus','false');}catch(e){}input(true);}},60);
 var duration=[1500,2000,3000,4000].indexOf(Number(p.duration))>=0?Number(p.duration):2000;
 timer=setTimeout(function(){o.className=o.className.replace('show','');fade=setTimeout(function(){if(preview)setup();else{input(true);fade=setTimeout(function(){disconnect();window.close();},6500);}},180);},duration);
 if(!test&&p.channel)listen(p.channel,p.sequence);
}
function relaunch(p){p=parse(p);if(typeof p.volume==='number'){if(preview)return;if(document.body.className!=='setup'||document.hidden)show(p,false);}else setup();}
el('hideNative').onclick=function(){setHide(!options().hideNative);};
el('duration').onclick=function(){var c=options(), ds=[1500,2000,3000,4000];setChoices(ds[(ds.indexOf(c.duration)+1)%ds.length],c.position);};el('position').onclick=function(){var c=options();setChoices(c.duration,c.position==='right'?'left':'right');};
el('enable').onclick=function(){change('enable');};el('start').onclick=function(){change('start');};el('disable').onclick=function(){change('disable');};el('refresh').onclick=refresh;
el('test').onclick=function(){var c=options();show({design:c.design,volume:current?current.volume:32,mute:current?current.mute:false,duration:c.duration,position:c.position},true);};
document.addEventListener('keydown',function(e){if(document.body.className!=='setup')return;if(e.keyCode===461||e.keyCode===27){e.preventDefault();window.close();return;}
 if(document.activeElement===el('design')&&[13,37,39].indexOf(e.keyCode)>=0){e.preventDefault();e.stopPropagation();if(!e.repeat)cycle(e.keyCode===37?-1:1);return;}
 if(['INPUT','SELECT'].indexOf(document.activeElement.tagName)>=0&&(e.keyCode===37||e.keyCode===39))return;
 if([37,38,39,40].indexOf(e.keyCode)<0)return;if(document.activeElement.tagName==='SELECT'&&(e.keyCode===38||e.keyCode===40))return;
 var nodes=Array.prototype.slice.call(document.querySelectorAll('input,select,button')),i=nodes.indexOf(document.activeElement);i=(i+((e.keyCode===37||e.keyCode===38)?-1:1)+nodes.length)%nodes.length;nodes[i].focus();e.preventDefault();
});
document.addEventListener('visibilitychange',function(){if(document.hidden){disconnect();if(document.body.className==='setup')window.close();}});
window.webOSRelaunch=function(params){var p=parse(params);relaunch(Object.keys(p).length?p:(window.PalmSystem?PalmSystem.launchParams:{}));return true;};
document.addEventListener('webOSRelaunch',function(e){if(e.detail!==undefined)relaunch(e.detail);},true);
var p=parse(window.PalmSystem?PalmSystem.launchParams:{});if(typeof p.volume==='number')show(p,false);else setup();
setInterval(refresh,3500);
}());
