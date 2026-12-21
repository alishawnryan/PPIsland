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
function applyDimensions(values){
  for(const key of Dimensions.fields){
    document.documentElement.style.setProperty('--ui-'+sizeControls[key][1],values[key]+'px');
    const [min,max]=Dimensions.limits[key];
    $('#slide-'+key)?.style.setProperty('--pct',100*(values[key]-min)/(max-min)+'%');
  }
  dock.classList.toggle('short',values.height<242);
  dock.classList.toggle('narrow',values.width<460||innerWidth<480);
}
function sizeSummary(){
  if(sizePanel.hidden)return;
  const rect=dock.getBoundingClientRect();
  readout.textContent=Math.round(rect.width)+' × '+Math.round(rect.height)+' px';
  const limited=rect.width+1<draft.width||rect.height+1<draft.height;
  sizeHint.textContent=limited?'当前窗口已自动适配':'菜单高度 '+Number((rect.height/6).toFixed(1))+' px · 1/6';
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
    try{sizes=Dimensions.read(JSON.parse(localStorage.getItem(sizeStorage)))||sizes}catch{}
    draft=sizes.current;
  }
  applyDimensions(draft);
}
function listSizes(){
  const presets=$('#presets');
  presets.replaceChildren();
  for(const p of [...Dimensions.builtins,...sizes.custom]){
    const group=document.createElement('div');
    const choice=document.createElement('button');
    choice.textContent=p.name;
    choice.title=p.name+' · '+p.width+' × '+p.height+' px';
    choice.setAttribute('aria-pressed',String(Dimensions.equal(p,draft)));
    choice.addEventListener('click',()=>{
      sizeName.value=sizes.custom.includes(p)?p.name:'';
      setDraft(p);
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
  draft=Dimensions.pick(values);
  for(const key of Dimensions.fields){
    $('#val-'+key).value=draft[key];
    $('#slide-'+key).value=draft[key];
  }
  applyDimensions(draft);listSizes();sizeSummary();
}
function openSizes(){
  closeSchedule();
  if(desktop)settingsPage('appearance');
  if(!sizePanel.hidden){closeSizes();return}
  revision++;
  pausedHover();
  if(mode!=='open')openPage('music');
  sizePanel.hidden=false;
  trigger('sizes').setAttribute('aria-expanded','true');
  sizeName.value='';setDraft(sizes.current);
  if(!reduce.matches)sizePanel.animate([
    {opacity:0,transform:'translateY(10px) scale(.97)'},
    {opacity:1,transform:'none'}
  ],{duration:190,easing:'cubic-bezier(.17,.79,.26,1)'});
}
function closeSizes(){
  if(writing)return;
  sizePanel.hidden=true;
  if(desktop)stopRecording();
  trigger('sizes').setAttribute('aria-expanded','false');
  draft=sizes.current;applyDimensions(draft);
  if(body.classList.contains('keys'))trigger('sizes').focus({preventScroll:true});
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
  $('#sizeFields').append(field);
  const number=$('#val-'+key),slider=$('#slide-'+key);
  const update=value=>{
    if(!Number.isInteger(value)||value<min||value>max){sizeHint.textContent=label+'范围 '+min+' – '+max+' px';return}
    if(number.valueAsNumber!==value)number.value=value;
    slider.value=value;
    draft={...draft,[key]:value};
    applyDimensions(draft);sizeSummary();
    const presets=[...Dimensions.builtins,...sizes.custom];
    $$('#presets [aria-pressed]').forEach((b,i)=>b.setAttribute('aria-pressed',String(Dimensions.equal(presets[i],draft))));
  };
  number.addEventListener('input',()=>update(number.valueAsNumber));
  slider.addEventListener('input',()=>update(+slider.value));
}
sizePanel.querySelector('[data-do=savePreset]').addEventListener('click',async()=>{
  if(!$('#sizeForm').reportValidity())return;
  const name=sizeName.value.trim()||(draft.width+' × '+draft.height);
  if(Dimensions.builtins.some(p=>p.name===name)){sizeHint.textContent='请使用新的预设名称';return}
  const custom=[...sizes.custom.filter(p=>p.name!==name),{...draft,name}];
  if(await persist({current:draft,custom})){
    listSizes();sizeHint.textContent='已保存并应用「'+name+'」';
    sizeName.value='';$('#presets').scrollLeft=$('#presets').scrollWidth;
  }
});
sizePanel.querySelector('[data-do=resetSize]').addEventListener('click',()=>{
  sizeName.value='';setDraft(Dimensions.builtins[0]);
});
$('#sizeForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(await persist({current:draft,custom:sizes.custom})){closeSizes();flash('已应用 '+draft.width+' × '+draft.height+' px')}
});
window.addEventListener('resize',()=>{applyDimensions(draft);sizeSummary()});
initSizes();
