'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const authHost=require('./auth-host.cjs');
const seed='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
function fixture(t){
  const h=authHost();t.after(()=>h.close());
  return {store:h.store,request:(type,fields={})=>h.send({type,request:'42',...fields})};
}
test('本地粘贴无邮箱也能出码，兼容格式，锁定后不能再查看',async t=>{
  const {request,store}=fixture(t);
  for(const key of ['gezd-gnbv gy3q','JBSWY3DPEHPK3PXP','GEZDGNBVGY3TQOJQGE',seed]){
    const out=await request('authQuick',{secret:key});
    assert.match(out.code||'',/^\d{6}$/);
    assert.ok(out.session);assert.equal(out.period,30);assert.equal(out.expires%30000,0);
    assert.equal(out.secret,undefined);assert.equal(out.uri,undefined);
    const fields={session:out.session};
    const refreshed=await request('authRefresh',fields);assert.match(refreshed.code,/^\d{6}$/);
    assert.equal((await request('authReveal',fields)).secret,key.replace(/[- ]/g,'').toUpperCase());
    await request('authLock');
    assert.equal((await request('authReveal',fields)).error,true);
    assert.equal((await request('authQr',fields)).uri,undefined);
  }
  for(const secret of ['123456','bad string','otpauth://hotp/test?secret='+seed,'otpauth://totp/site?secret='+seed+'&digits=7','otpauth://totp/a?secret='+seed+'&secret='+seed]){
    const out=await request('authQuick',{secret});assert.equal(out.error,true);
    assert.ok(!JSON.stringify(out).includes(seed));
  }
  assert.equal(fs.existsSync(store),false);
});
test('保存、重新打开和二维码保留导入参数，清单不含密钥，删除只作用于所选记录',async t=>{
  const {request,store}=fixture(t),address='abc+1@example.invalid';
  const legacy=await request('authBind',{address,label:'旧版',secret:seed});
  assert.equal(legacy.items.length,1);
  const uri='otpauth://totp/Acme:abc%2B1%40example.invalid?secret='+seed+'&issuer=Acme&algorithm=SHA256&digits=8&period=45';
  const q=await request('authQuick',{secret:uri});
  assert.match(q.code||'',/^\d{8}$/);assert.equal(q.expires%45000,0);
  assert.equal((await request('authSave',{session:q.session,label:'演示'})).saved,true);
  await request('authLock');
  const list=await request('authList');
  assert.equal(list.items.length,2);
  assert.ok(!JSON.stringify(list).includes(seed)&&list.items.every(x=>!x.code));
  assert.ok(fs.readdirSync(store).every(name=>!fs.readFileSync(path.join(store,name)).includes(seed)));
  const {id}=list.items.find(x=>x.label==='演示');
  const opened=await request('authOpen',{item:id});
  const session=opened.session;assert.ok(session);
  const result=await request('authQr',{session});
  const u=new URL(result.uri);assert.equal(u.protocol,'otpauth:');assert.equal(u.host,'totp');
  assert.equal(decodeURIComponent(u.pathname),'/Acme:'+address);
  assert.deepEqual(Object.fromEntries(u.searchParams),{secret:seed,issuer:'Acme',algorithm:'SHA256',digits:'8',period:'45'});
  assert.equal((await request('authDelete',{session:'invalid'})).error,true);
  await request('authDelete',{session});
  assert.equal((await request('authRefresh',{session})).error,true);
  const rest=await request('authList');
  assert.deepEqual(rest.items.map(x=>x.label),['旧版']);
  const old=await request('authOpen',{item:rest.items[0].id});
  assert.equal((await request('authReveal',{session:old.session})).secret,seed);
});
test('邮箱只作标识，同一地址每次新建随机密钥，需主动保存',async t=>{
  const {request,store}=fixture(t),address='demo+54@example.invalid';
  assert.equal((await request('authCreate',{address:'abc'})).error,true);
  const a=await request('authCreate',{address});
  const first=(await request('authReveal',{session:a.session})).secret;
  assert.match(first||'',/^[A-Z2-7]{32}$/);
  const b=await request('authCreate',{address});
  const second=(await request('authReveal',{session:b.session})).secret;
  assert.notEqual(first,second);
  assert.equal((await request('authReveal',{session:a.session})).error,true);
  assert.equal(fs.existsSync(store),false);
  const u=new URL((await request('authQr',{session:b.session})).uri);
  assert.ok(decodeURIComponent(u.pathname).endsWith(':'+address));
  assert.equal(u.searchParams.get('secret'),second);
  await request('authSave',{session:b.session,label:'测试服务'});
  assert.equal((await request('authList')).items[0].address,address);
});
