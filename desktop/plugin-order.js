  const all=Object.keys(toolsList),preferred=ppProfile.legacy?ppPrevious:ppProfile.active;
  const order=validOrder(data?.menu?.order||preferred,all);
  let hidden=[];
  try{hidden=JSON.parse(localStorage.getItem('pp.plugins.hidden'))||[]}catch{}
  let chosen=order.filter(id=>ppAvailable(id)&&(!Array.isArray(hidden)||!hidden.includes(id)));
  if(!chosen.length)chosen=order.filter(ppAvailable);
  data={...data,menu:{order,enabled:chosen}};
