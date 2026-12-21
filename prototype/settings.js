'use strict';
const sizeStorage='pp-island.sizes.v1';
const sizeControls={width:['宽度','w'],height:['高度','h'],radius:['圆角','r'],top:['顶部距离','y']};
// Fit whole rows above the menu even when a custom height is applied.
const minRowHeight={inbox:42,results:34,tasks:32};
const fitLists=new ResizeObserver(entries=>{
  for(const {target,contentRect:{height}} of entries){
    const min=minRowHeight[target.id];
    if(height>=min)target.style.setProperty('--item-h',height/Math.floor(height/min)+'px');
  }
});
for(const id of Object.keys(minRowHeight))fitLists.observe($('#'+id));
const readout=$('#sizeReadout'), sizeHint=$('#sizeNote'), sizeName=$('#sizeName');
let sizes=Dimensions.initial(),draft=sizes.current,writing=false,revision=0;
const shapeNames={edge:'一条杠',compact:'极简',open:'展开'};
const hasShapes=!!$('#dockSettings');
let sizeScope='all',liveBox=null,localStorageHasLayout=false;
const sizeShape=()=>hasShapes?draft.display:'open';
function shapeBox(s,shape,scope){
  return shape==='open'?s.sections[scope]||s:s[shape];
}
function applyDimensions(values){
  const target=shapeBox(values,'open',!sizePanel.hidden&&sizePanel.dataset.section==='appearance'&&sizeShape()==='open'?sizeScope:page);
  const root=document.documentElement.style;
  for(const key of Dimensions.fields){
    const suffix=sizeControls[key][1];
    root.setProperty('--ui-'+suffix,target[key]+'px');
    for(const shape of ['compact','edge'])root.setProperty('--'+shape+'-'+suffix,values[shape][key]+'px');
  }
  for(const shape of ['open','edge','compact']){
    root.setProperty('--'+shape+'-stroke',(shape==='open'?target:values[shape]).stroke+'px');
  }
  const from=values.display==='edge'?values.edge:values.compact;
  root.setProperty('--bridge',Math.max(0,target.top-from.top)+'px');
  root.setProperty('--bridge-width',from.width+'px');
  liveBox=target;
  dock.classList.toggle('short',target.height<242);
  dock.classList.toggle('narrow',target.width<460||innerWidth<480);
}
function syncPageLayout(){
  if(sizePanel.hidden&&liveBox!==(draft.sections[page]||draft))applyDimensions(draft);
}
function sizeSummary(){
  if(sizePanel.hidden)return;
  const shape=sizeShape(),box=shapeBox(draft,shape,sizeScope);
  readout.textContent=box.width+' × '+box.height+' px';
  sizeHint.textContent=shape==='open'?(sizeScope==='all'?'通用布局 · 菜单 '+Number((box.height/6).toFixed(1))+' px':
    (toolsList[sizeScope]+(draft.sections[sizeScope]?' · 独立尺寸':' · 跟随通用'))):'三种样式一起保存';
}
function editPreview(){
  if(!hasShapes||sizePanel.hidden)return;
  if(sizeShape()==='open'){
    const id=sizeScope==='all'?page:sizeScope;
    if(mode!=='open'||page!==id)openPage(id);
  }else if(mode!==sizeShape()){
    cancelPeek();pausedHover();mode=sizeShape();draw();
  }
}
function showShapeFields(){
  const shape=sizeShape(),box=shapeBox(draft,shape,sizeScope);
  if(hasShapes){
    for(const b of $$('#shapePicker button'))b.setAttribute('aria-pressed',String(b.dataset.shape===shape));
    $('#scopePicker').hidden=shape!=='open';
    for(const b of $$('#scopePicker [data-scope]')){
      b.setAttribute('aria-pressed',String(b.dataset.scope===sizeScope));
      b.classList.toggle('overridden',!!draft.sections[b.dataset.scope]);
    }
    $('#inheritSize').disabled=!draft.sections[sizeScope];
    $('#val-stroke').value=box.stroke;
    $('#val-stroke').style.setProperty('--pct',box.stroke*25+'%');
    $('#strokeValue').textContent=box.stroke+' px';
  }
  for(const key of Dimensions.fields){
    const [min,max]=Dimensions.ranges[shape][key];
    const label=shape==='edge'&&key==='height'?'粗细':sizeControls[key][0];
    $('label[for=val-'+key+']').textContent=label;
    const slide=$('#slide-'+key);
    slide.setAttribute('aria-label',label+'滑块');
    for(const field of [$('#val-'+key),slide]){
      field.min=min;field.max=max;field.value=box[key];
    }
    slide.style.setProperty('--pct',(box[key]-min)*100/(max-min)+'%');
  }
  sizeSummary();
}
function updateShape(key,value){
  const shape=sizeShape(),change={[key]:value};
  if(shape!=='open')draft={...draft,[shape]:{...draft[shape],...change}};
  else if(sizeScope==='all')draft={...draft,...change};
  else{
    const value={...Dimensions.box(shapeBox(draft,'open',sizeScope)),...change};
    draft={...draft,sections:{...draft.sections,[sizeScope]:value}};
    $('#inheritSize').disabled=false;
    $('#scopePicker [data-scope='+sizeScope+']').classList.add('overridden');
  }
  if(hasShapes&&key==='top')stopShell();
  applyDimensions(draft);editPreview();sizeSummary();
  const presets=[...Dimensions.builtins,...sizes.custom];
  $$('#presets [aria-pressed]').forEach((b,i)=>b.setAttribute('aria-pressed',String(Dimensions.equal(presetValues(presets[i]),draft))));
}
if(hasShapes){
  const icons=Object.keys(toolsList).map(id=>'<button type="button" data-scope="'+id+'" title="'+toolsList[id]+'" aria-label="'+toolsList[id]+'尺寸">'+icon(id)+'</button>').join('');
  $('#presets').insertAdjacentHTML('beforebegin',
    '<div id="shapePicker" role="group" aria-label="默认展示"><span>默认展示</span>'+
    Object.entries(shapeNames).map(([key,name])=>'<button type="button" data-shape="'+key+'"><i></i>'+name+'</button>').join('')+'</div>'+
    '<div id="scopePicker" hidden role="group" aria-label="展开布局"><button type="button" data-scope="all">通用</button>'+icons+
    '<button type="button" id="inheritSize" title="取消当前板块的独立尺寸">跟随通用</button></div>');
  $('#sizeFields').insertAdjacentHTML('beforeend','<div id="strokeRow"><label for="val-stroke">描边</label><input id="val-stroke" type="range" min="0" max="4" step="1"><output id="strokeValue" for="val-stroke"></output></div>');
  $('#val-stroke').oninput=e=>{updateShape('stroke',e.target.valueAsNumber);e.target.style.setProperty('--pct',e.target.valueAsNumber*25+'%');$('#strokeValue').textContent=e.target.value+' px'};
  $('#shapePicker').onclick=e=>{
    const key=e.target.closest('button')?.dataset.shape;if(!key)return;
    draft={...draft,display:key};sizeScope='all';
    showShapeFields();applyDimensions(draft);editPreview();listSizes();
  };
  $('#scopePicker').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.id==='inheritSize')delete draft.sections[sizeScope];else sizeScope=b.dataset.scope;
    showShapeFields();applyDimensions(draft);editPreview();listSizes();
  };
}
function initSizes(){
  if(following&&!desktop){
    const before=revision;
    fetch('layout',{cache:'no-store'}).then(r=>r.json()).then(data=>{
      if(before!==revision)return;
      sizes=Dimensions.read(data)||sizes;draft=sizes.current;
      applyDimensions(draft);
    }).catch(()=>{});
  }else{
    try{const saved=Dimensions.read(JSON.parse(localStorage.getItem(sizeStorage)));if(saved){sizes=saved;localStorageHasLayout=true}}catch{}
    draft=sizes.current;
  }
  applyDimensions(draft);
}
// Built-in proportions adapt to the selected default. Named presets restore
// the entire appearance, including the default and independent module sizes.
function presetValues(p){
  return Dimensions.builtins.includes(p)?{...p,display:draft.display}:p;
}
function listSizes(){
  const presets=$('#presets');
  presets.replaceChildren();
  for(const p of [...Dimensions.builtins,...sizes.custom]){
    const group=document.createElement('div');
    const choice=document.createElement('button');
    choice.textContent=p.name;
    const style=Dimensions.pick(presetValues(p)),box=shapeBox(style,style.display,'all');
    choice.title=p.name+' · '+shapeNames[style.display]+' · '+box.width+' × '+box.height+' px';
    choice.setAttribute('aria-pressed',String(Dimensions.equal(presetValues(p),draft)));
    choice.addEventListener('click',()=>{
      sizeName.value=sizes.custom.includes(p)?p.name:'';
      setDraft(presetValues(p));editPreview();
    });
    group.append(choice);
    if(sizes.custom.includes(p)){
      const remove=document.createElement('button');
      remove.innerHTML=icon('close');remove.className='removeSize';
      remove.title='删除预设 '+p.name;remove.setAttribute('aria-label',remove.title);
      remove.addEventListener('click',async()=>{
        const next={current:sizes.current,custom:sizes.custom.filter(item=>item.name!==p.name)};
        if(await persist(next)){
          if(sizeName.value===p.name)sizeName.value='';
          listSizes();sizeHint.textContent='已删除预设';
        }
      });
      group.append(remove);
    }
    presets.append(group);
  }
}
function setDraft(values){
  draft=Dimensions.pick(values);sizeScope='all';
  showShapeFields();applyDimensions(draft);listSizes();
}
function openSizes(){
  closeSchedule();
  if(desktop)settingsPage('appearance');
  if(!sizePanel.hidden){closeSizes();return}
  revision++;
  pausedHover();
  if(mode!=='open')openPage('music');
  sizePanel.style.setProperty('--settings-top',(dock.offsetTop+dock.offsetHeight+10)+'px');
  sizePanel.hidden=false;
  $('#dockSettings')?.setAttribute('aria-expanded','true');
  trigger('sizes').setAttribute('aria-expanded','true');
  sizeName.value='';setDraft(sizes.current);
  if(hasShapes)editPreview();
  if(!reduce.matches)sizePanel.animate([
    {opacity:0,transform:'translateY(10px) scale(.97)'},
    {opacity:1,transform:'none'}
  ],{duration:190,easing:'cubic-bezier(.17,.79,.26,1)'});
}
function closeSizes(){
  if(writing)return;
  sizePanel.hidden=true;
  $('#dockSettings')?.setAttribute('aria-expanded','false');
  if(desktop)stopRecording();
  trigger('sizes').setAttribute('aria-expanded','false');
  draft=sizes.current;applyDimensions(draft);
  if(hasShapes&&!drag&&!nativeDialog){
    if(maxed||sizes.current.display!=='open')rest(true);
    else if(mode!=='open'||!visibleModules.includes(page))openPage(visibleModules[0]);
  }
  if(body.classList.contains('keys')&&mode==='open')($('#dockSettings')||trigger('sizes')).focus({preventScroll:true});
}
async function persist(next){
  if(writing)return false;
  const valid=Dimensions.read(next);
  if(!valid){sizeHint.textContent='请检查尺寸，预设最多保存 24 组';return false}
  writing=true;
  try{
    if(following&&!desktop)await postLocal('layout',valid);
    else localStorage.setItem(sizeStorage,JSON.stringify(valid));
    sizes=valid;
    return true;
  }catch{sizeHint.textContent='保存失败，请检查本地存储权限';return false}
  finally{writing=false}
}
for(const [key,[min,max]] of Object.entries(Dimensions.limits)){
  const label=sizeControls[key][0],field=document.createElement('div');
  field.className='sizeField';
  field.innerHTML='<label for="val-'+key+'">'+label+'</label>'+
    '<div><input id="val-'+key+'" type="number" min="'+min+'" max="'+max+'" step="1" required inputmode="numeric"><small>px</small></div>'+
    '<input aria-label="'+label+'滑块" id="slide-'+key+'" type="range" min="'+min+'" max="'+max+'" step="1">';
  $('#sizeFields').insertBefore(field,$('#strokeRow'));
  const number=$('#val-'+key),slider=$('#slide-'+key);
  const update=value=>{
    const [low,high]=Dimensions.ranges[sizeShape()][key];
    if(!Number.isInteger(value)||value<low||value>high){sizeHint.textContent=field.querySelector('label').textContent+'范围 '+low+' – '+high+' px';return}
    if(number.valueAsNumber!==value)number.value=value;
    slider.value=value;slider.style.setProperty('--pct',(value-low)*100/(high-low)+'%');
    updateShape(key,value);
  };
  number.addEventListener('input',()=>update(number.valueAsNumber));
  slider.addEventListener('input',()=>update(+slider.value));
}
sizePanel.querySelector('[data-do=savePreset]').addEventListener('click',async()=>{
  if(!$('#sizeForm').reportValidity())return;
  const box=shapeBox(draft,sizeShape(),sizeScope);
  const name=sizeName.value.trim()||(shapeNames[sizeShape()]+' '+box.width+' × '+box.height);
  if(Dimensions.builtins.some(p=>p.name===name)){sizeHint.textContent='请使用新的预设名称';return}
  const custom=[...sizes.custom.filter(p=>p.name!==name),{...draft,name}];
  if(await persist({current:draft,custom})){
    listSizes();sizeHint.textContent='已保存并应用「'+name+'」';
    sizeName.value='';$('#presets').scrollLeft=$('#presets').scrollWidth;
  }
});
sizePanel.querySelector('[data-do=resetSize]').addEventListener('click',()=>{
  sizeName.value='';setDraft(Dimensions.builtins[0]);editPreview();
});
$('#sizeForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(await persist({current:draft,custom:sizes.custom})){closeSizes();if(!maxed&&sizeShape()!=='edge')flash('已应用 · '+shapeNames[sizeShape()])}
});
window.addEventListener('resize',()=>{applyDimensions(draft);sizeSummary()});
initSizes();
