'use strict';
// Only change the documented runtime configd key; never modify system files.
var fs=require('fs'),exec=require('child_process').execFileSync;
var key='com.webos.surfacemanager.volumeOSD';
function create(call,backup){
 function read(){var r=call('getConfigs',{configNames:[key]});var v=r.configs&&r.configs[key];if(r.returnValue!==true||typeof v!=='boolean')throw new Error('Native OSD setting unavailable');return v;}
 function set(v){var c={};c[key]=v;var r=call('setConfigs',{configs:c});if(r.returnValue!==true||read()!==v)throw new Error('Native OSD setting not applied');}
 function hide(){
  if(backup.exists()){if(read())set(false);return;}
  var old=read();
  if(!old)return; // don't take ownership of another app's setting
  backup.write(old);
  try{set(false);}catch(e){try{restore();}catch(ignore){}throw e;}
 }
 function restore(){
  if(!backup.exists())return;
  var old=backup.read();if(typeof old!=='boolean')throw new Error('Invalid OSD backup');
  if(read()!==old)set(old);
  backup.remove();
 }
 return {hide:hide,restore:restore,owned:backup.exists};
}
var file='/tmp/sonos-volume-overlay-osd-original.json';
var live=create(function(method,data){
 var out=exec('/usr/bin/luna-send',['-n','1','luna://com.webos.service.config/'+method,JSON.stringify(data)],{timeout:2500,encoding:'utf8'});
 return JSON.parse(out);
},{exists:function(){return fs.existsSync(file);},write:function(v){fs.writeFileSync(file,JSON.stringify(v),{mode:384,flag:'wx'});},read:function(){return JSON.parse(fs.readFileSync(file,'utf8'));},remove:function(){fs.unlinkSync(file);}});
module.exports={create:create,live:live};
if(require.main===module){try{if(process.argv[2]==='hide')live.hide();else if(!process.argv[2]||process.argv[2]==='restore')live.restore();else throw new Error('Invalid OSD action');console.log('OSD operation completed');}catch(e){console.error(e.message);process.exitCode=1;}}
