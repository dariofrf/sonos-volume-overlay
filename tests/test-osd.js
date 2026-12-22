const assert=require('assert'),create=require('../app/runtime/osd').create;
const key='com.webos.surfacemanager.volumeOSD';
let value=true,saved,changes=[],available=true,failSet=false;
const osd=create((method,data)=>{
 if(method==='getConfigs')return {returnValue:true,configs:available?{[key]:value}:{}};
 if(failSet)return {returnValue:false};
 value=data.configs[key];changes.push(value);return {returnValue:true};
},{exists:()=>saved!==undefined,write:v=>{saved=v;},read:()=>saved,remove:()=>{saved=undefined;}});
osd.hide();assert.equal(value,false);assert.equal(saved,true);
osd.hide();assert.deepStrictEqual(changes,[false]);
value=true;osd.hide();assert.equal(value,false);osd.restore();assert.equal(value,true);assert.equal(saved,undefined);
value=false;osd.hide();osd.restore();assert.equal(value,false);
available=false;assert.throws(()=>osd.hide(),/unavailable/);assert.equal(saved,undefined);
available=true;value=true;failSet=true;assert.throws(()=>osd.hide(),/not applied/);assert.equal(value,true);assert.equal(saved,undefined);
console.log('PASS: native OSD hide, original state restoration, no ownership of externally hidden OSD, unavailable key and rejected write.');
