'use strict';
const Dimensions=(()=>{
  const limits={width:[360,860],height:[222,480],radius:[12,48],top:[0,60]};
  const builtins=[
    {name:'舒展',width:536,height:258,radius:30,top:12},
    {name:'紧凑',width:456,height:228,radius:26,top:10},
    {name:'宽屏',width:640,height:288,radius:34,top:16}
  ];
  const fields=Object.keys(limits);
  const pick=s=>Object.fromEntries(fields.map(k=>[k,s[k]]));
  const equal=(a,b)=>fields.every(k=>a[k]===b[k]);
  const valid=s=>s&&fields.every(k=>Number.isInteger(s[k])&&s[k]>=limits[k][0]&&s[k]<=limits[k][1]);
  const initial=()=>({current:pick(builtins[0]),custom:[]});
  function read(input){
    if(!valid(input?.current)||!Array.isArray(input.custom)||input.custom.length>24)return null;
    const names=new Set(builtins.map(p=>p.name));
    const custom=[];
    for(const p of input.custom){
      if(!valid(p)||typeof p.name!=='string'||p.name.length>18||!p.name.trim()||names.has(p.name.trim()))return null;
      const name=p.name.trim();
      names.add(name);custom.push({...pick(p),name});
    }
    return {current:pick(input.current),custom};
  }
  return {limits,builtins,pick,equal,fields,valid,initial,read};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Dimensions;
