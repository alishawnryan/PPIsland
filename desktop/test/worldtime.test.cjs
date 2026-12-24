'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const api=vm.runInNewContext(src('vendor/clock-cities.js')+'\n'+src('worldtime.js')+'\nWorldTime');
const one=q=>api.search(q)[0];
const clock=(q,iso)=>api.at(one(q),new Date(iso));
test('按中英文城市、国家和 IANA 时区查找，热门城市优先',()=>{
  assert.equal(one('纽约').zone,'America/New_York');
  assert.equal(one('New York').city,'纽约');
  assert.equal(one('los_angeles').city,'洛杉矶');
  assert.equal(one('Europe/London').city,'伦敦');
  assert.equal(one('日本').city,'东京');
  assert.equal(one('北京').zone,'Asia/Shanghai');
  assert.ok(api.search('美国').some(x=>x.city==='芝加哥'));
  assert.equal(api.search('火星').length,0);
  assert.ok(api.search('').length>400);
});
test('同一时刻按各地规则处理夏令时、半小时和四分之一小时时区',()=>{
  assert.equal(clock('纽约','2026-03-08T06:59:00Z').time,'01:59');
  assert.equal(clock('纽约','2026-03-08T07:00:00Z').time,'03:00');
  assert.equal(clock('伦敦','2026-07-01T00:00:00Z').time,'01:00');
  assert.equal(clock('印度','2026-07-01T00:00:00Z').time,'05:30');
  assert.equal(clock('加德满都','2026-07-01T00:00:00Z').time,'05:45');
  assert.equal(clock('东京','2026-12-31T15:00:00Z').time,'00:00');
});
test('年末和国际日期变更线两侧按日历日对比，不按整小时猜测',()=>{
  const now='2026-12-31T10:30:00Z';
  const a=clock('Pacific/Kiritimati',now),b=clock('Pacific/Pago_Pago',now);
  assert.equal(a.ordinal-b.ordinal,2);
  assert.equal(api.difference(b.ordinal-a.ordinal),'前天');
  assert.equal(api.difference(1),'明天');
  assert.equal(api.difference(-1),'昨天');
  assert.equal(api.difference(0),'');
});
test('损坏数据安全回退，排除无效和重复城市，最多五项并保留顺序',()=>{
  const input=['Asia/Tokyo',null,'Asia/Tokyo','__proto__','Asia/Invalid','Europe/London',...Array.from(api.search('美国'),p=>p.id)];
  const ids=Array.from(api.restore(JSON.stringify(input)),x=>x.id);
  assert.deepEqual(ids.slice(0,2),['Asia/Tokyo','Europe/London']);
  assert.equal(ids.length,5);assert.equal(new Set(ids).size,5);
  for(const s of ['{bad','null','{}','123','[{"city":"东京"}]'])assert.equal(api.restore(s).length,0);
});
