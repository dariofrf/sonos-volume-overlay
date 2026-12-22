'use strict';
// Local UPnP GENA subscription, scoped to the configured speaker and a random path.
var http=require('http'),net=require('net'),crypto=require('crypto'),validIP=require('./sonos').validIP;
function decode(s){return s.replace(/&(?:lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi,function(x){var table={'&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&amp;':'&'};if(table[x])return table[x];var n=x.charAt(2)==='x'?parseInt(x.slice(3,-1),16):parseInt(x.slice(2,-1),10);return n>=0&&n<=65535?String.fromCharCode(n):x;});}
function parse(xml){
 var m=/<(?:[\w.-]+:)?LastChange\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?LastChange>/i.exec(xml);
 if(!m)return {};
 var inner=m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/,'$1');
 if(inner.indexOf('<')<0)inner=decode(inner);
 var inst=/<(?:[\w.-]+:)?InstanceID\b[^>]*\bval\s*=\s*["']0["'][^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?InstanceID>/i.exec(inner);
 if(!inst)return {};
 var result={}, re=/<(?:[\w.-]+:)?(Volume|Mute)\b([^>]*)\/?\s*>/gi,t;
 while((t=re.exec(inst[1]))){
  var ch=/\bchannel\s*=\s*["']([^"']+)["']/i.exec(t[2]), v=/\bval\s*=\s*["'](\d+)["']/i.exec(t[2]);
  if(!ch||ch[1].toLowerCase()!=='master'||!v)continue;
  var n=Number(v[1]);if(t[1].toLowerCase()==='volume'&&n<=100)result.volume=n;
  if(t[1].toLowerCase()==='mute'&&n<=1)result.mute=!!n;
 }
 return result;
}
function subscribe(ip,onEvent,onState,port){
 var server=null,sid=null,timer=null,closed=false,request=null,probe=null,token='/sonos-'+crypto.randomBytes(16).toString('hex'),lastSeq=null,active=false;
 port=port||1400;
 function setActive(v){if(active!==v){active=v;onState(v);}}
 function schedule(fn,ms){clearTimeout(timer);if(!closed)timer=setTimeout(fn,ms);}
 function requestEvent(method,h,cb){
  var done=false,t,req=http.request({hostname:ip,port:port,path:'/MediaRenderer/RenderingControl/Event',method:method,headers:h,agent:false},function(res){
   res.resume();res.on('end',function(){finish(res.statusCode===200?null:new Error(method+' HTTP '+res.statusCode),res.headers);});res.on('error',finish);
  });
  function finish(e,v){if(done)return;done=true;clearTimeout(t);if(request===req)request=null;cb(e,v);}
  t=setTimeout(function(){req.destroy();finish(new Error(method+' timeout'));},2500);
  req.on('error',finish);request=req;req.end();
 }
 function renew(){
  if(closed)return;
  var h=sid?{SID:sid,TIMEOUT:'Second-300'}:{CALLBACK:'<http://'+server.address().address+':'+server.address().port+token+'>',NT:'upnp:event',TIMEOUT:'Second-300'};
  requestEvent('SUBSCRIBE',h,function(e,headers){
   if(closed)return;
   if(e||!headers.sid){sid=null;lastSeq=null;setActive(false);schedule(renew,15000);return;}
   if(sid!==headers.sid)lastSeq=null;
   sid=headers.sid;setActive(true);
   var timeout=/second-(\d+)/i.exec(headers.timeout||'');var seconds=timeout?Number(timeout[1]):300;
   schedule(renew,Math.max(5000,Math.min(240000,seconds*700)));
  });
 }
 function handle(req,res){
  if(closed||req.method!=='NOTIFY'||req.url!==token||req.socket.remoteAddress!==ip||req.headers.nt!=='upnp:event'||req.headers.nts!=='upnp:propchange'||(sid&&req.headers.sid!==sid)){res.statusCode=412;res.end();return;}
  var body='',size=0;req.setEncoding('utf8');req.on('data',function(chunk){size+=chunk.length;if(size>131072)req.destroy();else body+=chunk;});
  req.on('error',function(){});
  req.on('end',function(){
   res.statusCode=200;res.end();
   if(closed)return;
   var seq=Number(req.headers.seq);
   if(isFinite(seq)&&seq>=0&&seq<=4294967295){if(lastSeq!==null&&((seq-lastSeq)>>>0)>=2147483648)return;if(lastSeq===seq)return;lastSeq=seq;}
   var data=parse(body);if(typeof data.volume==='number'||typeof data.mute==='boolean')onEvent(data);
  });
 }
 function connect(){
  if(closed||!validIP(ip))return;
  probe=net.connect({host:ip,port:port});
  probe.setTimeout(1800);
  probe.once('timeout',function(){probe.destroy(new Error('Route timeout'));});
  probe.once('error',function(){if(!closed)schedule(connect,15000);});
  probe.once('connect',function(){
   var local=probe.localAddress;probe.destroy();probe=null;if(closed)return;
   server=http.createServer(handle);server.setTimeout(2500);server.on('error',function(){setActive(false);if(server)try{server.close();}catch(e){}server=null;schedule(connect,15000);});
   server.listen(0,local,renew);
  });
 }
 connect();
 return {close:function(){
  closed=true;clearTimeout(timer);if(probe)probe.destroy();if(request)request.destroy();
  if(sid){var r=http.request({hostname:ip,port:port,path:'/MediaRenderer/RenderingControl/Event',method:'UNSUBSCRIBE',headers:{SID:sid},agent:false},function(res){res.resume();});r.on('error',function(){});r.setTimeout(1000,function(){r.destroy();});r.end();}
  if(server)server.close();setActive(false);
 }};
}
module.exports={parse:parse,subscribe:subscribe};
