// Shared life cycle for signed, self-contained UI extensions.
const ppPrevious=(()=>{
  const fallback=['music','mail','search','todo','share','auth','home'];
  if(!ppProfile.legacy)return [];
  if(ppProfile.hadTools)fallback.push('memory','translate');
  try{
    const saved=JSON.parse(localStorage.getItem('pp-island.modules.v1'));
    if(Array.isArray(saved))return saved;
    if(!Array.isArray(saved?.menu?.enabled))return fallback;
    const previous=saved.menu.enabled.slice();
    if(ppProfile.hadTools&&Array.isArray(saved.menu.order))for(const id of ['memory','translate']){
      if(!saved.menu.order.includes(id)&&!previous.includes(id))previous.push(id);
    }
    return previous;
  }catch{return fallback}
})();
paths.pluginHub='M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6m-3-3h6';
if(!ppProfile.active.length)toolsList.pluginHub='插件广场';
const ppCustom=new Map();
const PPIsland=Object.freeze({register(id,definition){
  if(!ppHas(id)||Object.hasOwn(toolsList,id)||!definition||typeof definition.mount!=='function')return;
  const card=ppProfile.cards.find(p=>p.id===id);
  if(!card||document.getElementById(id))return;
  const panel=document.createElement('article');panel.id=id;panel.className='page';
  panel.setAttribute('aria-label',card.name);document.querySelector('#music').before(panel);
  toolsList[id]=card.name;paths[id]=definition.path||paths.pluginHub;
  ppCustom.set(id,{panel,definition});
}});
/*@extensions*/
let visibleModules=Object.keys(toolsList).filter(ppAvailable);
