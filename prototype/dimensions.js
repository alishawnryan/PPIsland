'use strict';
const Dimensions=(()=>{
  const limits={width:[360,860],height:[222,480],radius:[12,48],top:[0,60]};
  const builtins=[
    {name:'舒展',width:536,height:258,radius:30,top:12},
    {name:'紧凑',width:456,height:228,radius:26,top:10,
      compact:{width:248,height:38,radius:19,top:10},edge:{width:68,height:5,radius:3,top:2,stroke:1}},
    {name:'宽屏',width:640,height:288,radius:34,top:16,
      compact:{width:356,height:52,radius:26,top:16},edge:{width:120,height:9,radius:5,top:2,stroke:1}}
  ];
  const fields=Object.keys(limits);
  const ranges={
    open:limits,
    compact:{width:[160,360],height:[32,80],radius:[4,40],top:[0,60]},
    edge:{width:[40,320],height:[3,24],radius:[0,12],top:[0,60]}
  };
  const defaults={compact:{width:306,height:46,radius:24,top:12,stroke:0},
    edge:{width:86,height:7,radius:4,top:2,stroke:1}};
  const modules=['music','mail','search','todo','share','auth','home'];
  const validBox=(s,range)=>s&&fields.every(k=>Number.isInteger(s[k])&&s[k]>=range[k][0]&&s[k]<=range[k][1])&&
    (s.stroke===undefined||Number.isInteger(s.stroke)&&s.stroke>=0&&s.stroke<=4);
  const box=s=>({...Object.fromEntries(fields.map(k=>[k,s[k]])),stroke:s.stroke??0});
  function pick(s){
    const sections={};
    for(const key of modules)if(validBox(s.sections?.[key],limits))sections[key]=box(s.sections[key]);
    return {...box(s),display:Object.hasOwn(ranges,s.display)?s.display:'compact',
      compact:validBox(s.compact,ranges.compact)?box(s.compact):{...defaults.compact,top:s.top},
      edge:validBox(s.edge,ranges.edge)?box(s.edge):{...defaults.edge},sections};
  }
  const equal=(a,b)=>JSON.stringify(pick(a))===JSON.stringify(pick(b));
  const valid=s=>validBox(s,limits);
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
  return {limits,ranges,box,builtins,pick,equal,fields,valid,initial,read};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Dimensions;
