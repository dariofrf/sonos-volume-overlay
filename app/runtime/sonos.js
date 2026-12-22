'use strict';
var http=require('http');
var pool=new http.Agent({keepAlive:true,maxSockets:2,maxFreeSockets:2,timeout:5000});
var service='urn:schemas-upnp-org:service:RenderingControl:1';
function validIP(ip){
  return typeof ip==='string' && /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) && ip.split('.').every(function(n){return +n<=255 && String(+n)===n;});
}
function soap(ip,action,cb,port){
  if(!validIP(ip)||['GetVolume','GetMute'].indexOf(action)<0) return cb(new Error('Invalid address/action'));
  var body='<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:'+action+' xmlns:u="'+service+'"><InstanceID>0</InstanceID><Channel>Master</Channel></u:'+action+'></s:Body></s:Envelope>';
  var done=false, timer, req;
  function finish(e,v){if(done)return;done=true;clearTimeout(timer);cb(e,v);}
  req=http.request({hostname:ip,port:port||1400,path:'/MediaRenderer/RenderingControl/Control',method:'POST',agent:pool,headers:{'Content-Type':'text/xml; charset="utf-8"','SOAPACTION':'"'+service+'#'+action+'"','Content-Length':Buffer.byteLength(body)}},function(res){
    var xml='';res.setEncoding('utf8');
    res.on('data',function(chunk){xml+=chunk;if(xml.length>65536){req.destroy();finish(new Error('Response too large'));}});
    res.on('error',finish);
    res.on('end',function(){
      if(res.statusCode!==200)return finish(new Error('Sonos HTTP '+res.statusCode));
      var tag=action==='GetVolume'?'CurrentVolume':'CurrentMute';
      var match=new RegExp('<(?:[\\w.-]+:)?'+tag+'(?:\\s[^>]*)?>\\s*(\\d+)\\s*</(?:[\\w.-]+:)?'+tag+'>').exec(xml);
      if(!match)return finish(new Error('Missing '+tag));
      var value=Number(match[1]);
      if(value<0||value>(action==='GetVolume'?100:1))return finish(new Error('Invalid '+tag));
      finish(null,value);
    });
  });
  timer=setTimeout(function(){req.destroy();finish(new Error('Sonos timeout'));},1600);
  req.on('error',finish); req.end(body);
}
function getState(ip,cb,port){
 var count=0,ended=false,state={};
 function result(key,e,v){if(ended)return;if(e){ended=true;cb(e);return;}state[key]=key==='mute'?!!v:v;if(++count===2){ended=true;cb(null,state);}}
 soap(ip,'GetVolume',function(e,v){result('volume',e,v);},port);
 soap(ip,'GetMute',function(e,v){result('mute',e,v);},port);
}
module.exports={validIP:validIP,getState:getState,soap:soap};
