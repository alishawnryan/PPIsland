'use strict';
// Shared presentation only. Each host supplies its own data, events and file handling.
const fs=require('node:fs'),path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const replace=(source,from,to)=>{
  if(!source.match)throw Error('No source');
  const result=source.replace(from,typeof to==='function'?to:()=>to);
  if(source===result)throw Error('Missing template hook '+from);
  return result;
};
function state(source){
  let state=replace(source,/\/\/ Use each menu slot[\s\S]*?const pausedHover=/,src('motion.js')+'\n'+src('fullscreen.js')+'\nconst pausedHover=');
  state=replace(state,/    for\(const effect of panelEffects\.values\(\)\)effect\.cancel\(\);\s+panelEffects\.clear\(\);/,"    if(effective!=='compact'||reduce.matches||drag||lastShell!=='open'&&!shellTrack)finishPanelMotion();");
  state=replace(state,"dock.style.setProperty('--slot',slot)","nav.style.setProperty('--slot',slot);syncMoonWheel(slot)");
  // Keep the visible music subview intact while it travels back to the note.
  state=replace(state,'  dock.dataset.detail=detail;',"  if(page==='music')dock.dataset.detail=detail;");
  state=replace(state,/  \$\('#line'\)\.hidden=[\s\S]*?if\(detail==='sources'\)renderSources\(\);/,
    block=>"  if(page==='music'){\n"+block.replace(/^/gm,'  ')+"\n  }");
  state=replace(state,"  detail='';page=name;mode='open';",
    "  const reversing=page!==name&&panelEffects.has($('#'+name));\n  detail=name==='music'&&reversing?dock.dataset.detail:'';\n  page=name;mode='open';");
  state=replace(state,"if(name==='mail'){mailId=", "if(name==='mail'&&(!reversing||options.mailId!=null)){mailId=");
  state=replace(state,"if(name==='search') renderResults();","if(name==='search'&&!reversing) renderResults();");
  state=replace(state,"  if(page==='share'&&['code','busy','check'].includes(fileMode))return;","  if(page==='share'&&['code','busy','check'].includes(fileMode)||nativeDialog||!qrZoom.hidden)return;");
  state=replace(state,"  if(name!==page)editing=false;","  if(name!==page){editing=false;closeZoom()}");
  state=replace(state,"  $('#windowBar').hidden=", "  updateShell();\n  $('#windowBar').hidden=");
  state=replace(state,"editing=false;detail='';page='music';mode=maxed?",
    "editing=false;resumeFold=!lock;\n  if(maxed||scene!=='music'||reduce.matches||drag||mode!=='open'&&!shellTrack){detail='';page=visibleModules[0]}\n  mode=maxed?");
  state=replace(state,"  openPage('music',{hover:true});\n}", "  if(!reopenFold()&&!peekEdge())openPage('music',{hover:true});\n}");
  state=replace(state,'function leaveIsland(){','function leaveIsland(){\n  if(leaveEdge())return;');
  state=replace(state,'function rest(lock=true){','function rest(lock=true){\n  cancelPeek();');
  state=replace(state,'function openPage(name,options={}){','function openPage(name,options={}){\n  cancelPeek();');
  // DOM pointerleave and a native leave can refer to the same exit.
  state=replace(state,"clearTimeout(hoverOut);dock.classList.remove('departing')","clearTimeout(hoverOut);hoverOut=null");
  state=replace(state,"hoverBlock=false;hovered=false;pausedHover();","hoverBlock=false;hovered=false;\n  if(hoverOut)return;");
  state=replace(state,"  dock.classList.add('departing');\n  hoverOut=setTimeout(()=>{","  hoverOut=setTimeout(()=>{\n    hoverOut=null;");
  state=replace(state,'  },reduce.matches?40:240);','  },reduce.matches?30:52);');
  state=replace(state,'},360);','},105);');
  state=replace(state,'  if(hoverBlock||mode===\'open\')return;', "  if(hoverBlock||mode==='open'||!sizePanel.hidden)return;");
  state=replace(state,"const slot=Object.keys(toolsList).indexOf(page);","const slot=visibleModules.indexOf(page);nav.classList.toggle('noSlot',slot<0);");
  state=replace(state,"if(!reopenFold()&&!peekEdge())openPage('music',{hover:true});","if(!reopenFold()&&!peekEdge())openPage(visibleModules[0],{hover:true});");
  state=replace(state,"function openPage(name,options={}){","function openPage(name,options={}){\n  if(page==='auth'&&name!==page)lockAuth();");
  state=replace(state,"function rest(lock=true){","function rest(lock=true){\n  if(page==='auth')lockAuth();");
  state=replace(state,"  mail:'点击邮件查看详情，也可以按邮箱筛选',","  mail:'点击邮箱地址切换账号，滚动列表查看更早的邮件',auth:desktop?'输入密钥即可生成动态码，点数字复制':'输入 demo 体验虚构动态码',");
  state=replace(state,"  const effective=drag", "  syncPageLayout();\n  const effective=drag");
  state=replace(state,"  $('#collapse').inert=effective!=='open';","  $('#collapse').inert=$('#dockSettings').inert=effective!=='open';");
  state=replace(state,"mode=maxed?'edge':scene==='music'?'compact':'idle';","mode=restingShape(lock);\n  if(mode==='open')page=visibleModules[0];");
  state=replace(state,'  if(leaveEdge())return;', "  if(leaveEdge())return;\n  if(!maxed&&sizes.current.display==='open'){hovered=false;hoverBlock=false;pausedHover();return}");
  state=replace(state,'function notify(type,obj) {',"function notify(type,obj) {\n  if(maxed){indicators();return}");
  return state;
}
function eventsFor(events){
  events=replace(events,"function unfold() {\n  openPage('music');","function unfold() {\n  openPage(visibleModules[0]);");
  events=replace(events,"  if(detail){detail='';draw();return}","  if(dismissSearch())return;\n  if(detail){detail='';draw();return}");
  events=replace(events,"if(page==='search'&&mode==='open')rest();else openPage('search',{select:true});","toggleSearch();");
  events=replace(events,"reduce.matches=body.classList.toggle('reduced');","reduce.matches=body.classList.toggle('reduced');\n      if(reduce.matches){finishPanelMotion();stopShell();darken()}paintTrack(currentSong().duration);");
  events=events.replace(".replaceAll('url(#','url(#mini-')",`.replaceAll('url(#','url(#mini-').replaceAll('href="#','href="#mini-')`);
  events=replace(events,"if(desktop)mode='compact';","if(desktop||localStorageHasLayout){mode=restingShape(false);page=visibleModules[0]}");
  return events;
}
function symbols(source){
  const enriched=replace(source,"share:'互传'};","share:'互传',auth:'2FA',home:'主页'};\nlet visibleModules=Object.keys(toolsList);");
  return replace(enriched,"const toolsList = ",src('symbols.js')+'\nconst toolsList = ');
}
function musicEffects(source){
  let script=replace(source,"dock.style.setProperty('--progress',(elapsed/song.duration*100).toFixed(2)+'%');","paintTrack(song.duration);");
  return replace(script,"player.style.setProperty('--sung'", "$('#line').style.setProperty('--sung'");
}
function lighting(html){
  html=replace(html,'<button class="icon" data-do="collapse" id="collapse"', '<button class="icon" data-do="sizes" id="dockSettings" title="设置" aria-label="打开设置" aria-controls="sizePanel" aria-expanded="false"><i data-icon="settings"></i></button><button class="icon" data-do="collapse" id="collapse"');
  html=replace(html,'<article id="music"', '<div id="expanded"><article id="music"');
  html=replace(html,'<div id="dropTarget">','<article id="auth" class="page" aria-label="2FA"></article><article id="home" class="page" aria-label="主界面"></article></div><div id="dropTarget">');
  let surface=replace(html,'<div class="tint"></div>','<div class="tint"></div><div id="reflectedLight" aria-hidden="true"></div>');
  return replace(surface,'<span id="wave"></span>','<span id="wave" aria-hidden="true"><i id="playedTrack"><i id="flowLight"></i></i></span>');
}
function tasks(text){
  // Rendering or opening a tab is not an edit. Preserve records written by
  // different versions, even when this build cannot display them.
  let t=text.slice(text.indexOf('const apps='));
  t=replace(t,'let lastId=3;','const unknownTasks=[];let taskStoreReady=true;let lastId=3;');
  t=replace(t,'if(Array.isArray(stored))for','if(stored!==null&&!Array.isArray(stored))taskStoreReady=false;\n    if(Array.isArray(stored))for');
  t=replace(t,'tasks.push(t);\n      }\n    }\n  }catch{}','tasks.push(t);\n      }else unknownTasks.push(t);\n    }\n  }catch{taskStoreReady=false}');
  t=replace(t,'function renderTasks(){\n  if(desktop){',"function saveTaskEdit(){\n  if(desktop){\n    if(!taskStoreReady){flash('原待办数据无法读取，已保留原文件');return}");
  t=replace(t,'JSON.stringify(tasks)','JSON.stringify(tasks.concat(unknownTasks))');
  t=replace(t,'  const todo=tasks.filter','}\nfunction renderTasks(){\n  const todo=tasks.filter');
  return t.replaceAll('renderTasks();','saveTaskEdit();renderTasks();');
}
module.exports={tasks,replace,state,eventsFor,symbols,musicEffects,lighting};
