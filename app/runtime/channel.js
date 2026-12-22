'use strict';
// A pending GET is both a readiness signal and an acknowledgement of the previous update.
var http=require('http'),crypto=require('crypto');
exports.open=function(onChange){
 var token='/'+crypto.randomBytes(24).toString('hex')+'/',port=0,pending=null,latest=null,alarm=null,closed=false;
 function drop(){
  var r=pending;pending=null;if(r){r.writeHead(204);r.end();}
 }
 function deliver(){
  if(!pending||!latest)return;
  var r=pending;pending=null;sent=latest.sequence;
  r.writeHead(200,{'Content-Type':'application/json'});r.end(JSON.stringify(latest));
 }
 var sent=null;
 var server=http.createServer(function(req,res){
  if(closed||req.method!=='GET'||req.url.indexOf(token)!==0||!/^\d+-\d+$/.test(req.url.slice(token.length))){
   res.writeHead(404);res.end();return;
  }
  res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cache-Control','no-store');
  drop();pending=res;
  res.on('close',function(){if(pending===res)pending=null;});
  var id=req.url.slice(token.length);
  if(alarm&&sent===id&&latest&&id!==latest.sequence)alarm.refresh&&alarm.refresh();
  if(latest&&id===latest.sequence){clearTimeout(alarm);alarm=null;latest=null;}
  deliver();onChange();
 });
 server.on('error',function(){port=0;drop();});
 server.setTimeout(30000);
 server.listen(0,'127.0.0.1',function(){if(!closed)port=server.address().port;});
 return {
  url:function(){return port?'http://127.0.0.1:'+port+token:'';},
  send:function(data,failed){
   if(!pending&&!alarm)return false;
   latest=data;
   if(!alarm)alarm=setTimeout(function(){
    var missed=latest;latest=null;alarm=null;drop();if(missed&&!closed)failed(missed);
   },220);
   deliver();return true;
  },
  ready:function(){return !!(pending||alarm);},
  close:function(){closed=true;clearTimeout(alarm);drop();server.close();}
 };
};
