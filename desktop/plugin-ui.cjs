'use strict';
// Compile shell, fallbacks and optional script slots in dependency order. The
// desktop resolves slots only from verified enabled packages, never via eval.
const fs=require('node:fs'),path=require('node:path'),{Script}=require('node:vm');
module.exports=function pack({scripts,css,html,read}){
  const source=scripts.slice(),root=path.join(__dirname,'obj','plugins');
  const write=(id,name,value)=>{
    const dest=path.join(root,id);
    fs.mkdirSync(dest,{recursive:true});fs.writeFileSync(path.join(dest,name),value);
  };
  function slot(id,name,code,off=''){
    if(!code?.length)throw Error('Empty plugin '+id+' '+name);
    write(id,name,code);return '/*@slot:'+id+':'+name+'*/'+off+'/*@end*/';
  }
  function split(i,id,name,off=''){
    source[i]=slot(id,name+'.js',scripts[i],off);
  }
  if(!scripts[31].includes('function shareAction')||!scripts[28].includes('const lockAuth')||!scripts[19].includes('function desktopAction'))throw Error('Check shell composition order');
  // QR is needed by either sharing or the offline authenticator.
  source[0]=slot('share','qr.js',scripts[0])+slot('auth','code.js','if(!ppHas("share")){\n'+scripts[0]+'\n}');
  split(1,'music','timeline');split(2,'music','playback');split(3,'music','transport');
  source[4]=scripts[4].replace(/const modules=\[[^\]]+\];/,"const modules=['music','mail','search','todo','share','auth','home','memory','translate',...ppProfile.active];");
  source[5]=source[5].replace("el.style.setProperty('--tab-color'","if(!el)continue;el.style.setProperty('--tab-color'");
  source[8]=source[8].replace("let visibleModules=Object.keys(toolsList);",()=>read('plugin-start.js'));
  source[9]=source[9].replace('function openPage(name,options={}){',"function openPage(name,options={}){\n  if(!ppAvailable(name))return;")
    .replace('function toggleSearch(){',"function toggleSearch(){if(!ppHas('search'))return;");
  split(10,'music','music',"const following=true,seek=$('#seek');let controlled=false,scrubbing=false;function updateProgress(){}function renderSources(){}function tick(){}");
  split(11,'music','follow',"let liveKey='',refreshPlayback;function startFollow(){startDesktop()}");
  split(13,'mail','mail',"let mailId=null,mailView='list';const accounts=new Map(),mails=[];function mailUnread(){return 0}function renderInbox(){}function bindMail(){}function clearMailFields(){}function mailAction(){return false}");
  const taskIndex=scripts[14].indexOf('const inMinutes=');
  source[14]=slot('search','results.js',scripts[14].slice(0,taskIndex),'function renderResults(){}function moveSearch(){}')+'\n'+
    slot('todo','tasks.js',scripts[14].slice(taskIndex),"const tasks=[],taskText=$('#taskText'),taskTime=$('#taskTime');function renderTasks(){}function checkTask(){}");
  split(15,'todo','calendar',"const calendarPanel=$('#schedule');function closeSchedule(){}function resetReminder(){}");
  split(16,'share','transfer',"let fileMode='pick',picks=[],dragTimer,floating=null,swallowClick=false;function renderFiles(){}function releaseSample(){}function endDrag(){}");
  source[17]=scripts[17].replace("Object.keys(toolsList).map(id=>", "Object.keys(toolsList).filter(ppHas).map(id=>");
  source[18]=scripts[18].replace(/  refreshPlayback=async[\s\S]+?(?=  function fitHost)/,s=>slot('music','connect.js',s))
    .replace("case 'dragEnter':","case 'dragEnter':if(!ppHas('share'))break;")
    .replace("case 'dropped':","case 'dropped':if(!ppHas('share'))break;")
    .replace("case 'dragLeave':","case 'dragLeave':if(!ppHas('share'))break;")
    .replace("case 'sample':case 'reply':","case 'sample':case 'reply':if(!desktopLink)break;")
    .replace('ready:!!desktopLink','ready:true');
  const programs=scripts[19],search=programs.indexOf('const knownIcons'),common=programs.indexOf('function desktopAction');
  source[19]=programs.slice(0,search)+slot('search','programs.js',programs.slice(search,common),
    "const programsById=new Map();bridge.addEventListener('message',({data:m})=>{if(m.type==='tip')flash(m.text);if(m.type==='dialogClosed')nativeDialog=false});")+'\n'+programs.slice(common);
  source[23]=scripts[23].replace('const home=normalizeLayout(data?.home,widgetNames);',()=>read('plugin-order.js')+'\n  const home=normalizeLayout(data?.home,widgetNames);')
    .replace("$('#moduleList').innerHTML=order.map","$('#moduleList').innerHTML=order.filter(id=>home||ppAvailable(id)).map")
    .replace('const order=layoutData[layoutMode].order;',"const order=layoutData[layoutMode].order.filter(id=>layoutMode!=='menu'||ppAvailable(id));")
    .replace('order,enabled:order.slice()','order:layoutData[layoutMode].order,enabled:order.slice()')
    .replace('layoutData=next;', "layoutData=next;if(write&&changedGroup==='menu')try{localStorage.setItem('pp.plugins.hidden',JSON.stringify(next.menu.order.filter(id=>ppHas(id)&&!next.menu.enabled.includes(id))))}catch{}");
  split(24,'home','cities');split(25,'home','worldtime');split(26,'home','world-clock');
  scripts[27]=scripts[27].replace("next?when(next):'点此添加事项'","!ppHas('todo')?'点此安装待办':next?when(next):'点此添加事项'")
    .replace("if(id==='agendaTile'){","if(id==='agendaTile'){if(!ppHas('todo')){nativeSend('storeOpen',{previous:ppPrevious});return}");
  split(27,'home','home',"let homeMinute=0;function homeActive(){return false}function renderHome(){}");
  split(28,'auth','auth','function lockAuth(){}');
  source[30]=scripts[30].replace("const settingsTabs=",()=>read('plugin-keys.js')+'\nconst settingsTabs=')
    .replace("['modules','modules','板块']","['modules','modules','插件']")
    .replace("if(m.type==='transferSettings')","if(ppHas('share')&&m.type==='transferSettings')")
    .replace("function settingsPage(key){","function settingsPage(key){if(key==='network'&&!ppHas('share'))return;");
  const qr=scripts[31].match(/const qrZoom=[\s\S]*?document.body.append\(qrZoom\);/)[0];
  const close=scripts[31].match(/function closeZoom\(\)\{[\s\S]+?\n\}/)[0];
  const shared=scripts[31].slice(scripts[31].indexOf("window.addEventListener('keydown'"));
  source[31]=qr+'\n'+close+'\n'+slot('share','sharing.js',scripts[31].replace(qr,'').replace(close,'').replace(shared,''),
    "function shareAction(a){if(a==='enlarge'){closeZoom();return true}return false}")+'\n'+
    shared.replace("if(e.ctrlKey","if((ppHas('share')||ppHas('memory'))&&e.ctrlKey");
  const extras=scripts[32],tr=extras.indexOf("  const input=$('#trInput')"),listener=extras.indexOf("  let previous=''");
  const mem=extras.slice(extras.indexOf('  const memList='),tr).replace(/  const active=name[^\n]*\n/,'');
  const translate=extras.slice(tr,listener);
  const events=extras.slice(listener)
    .replace(/      case 'memoryChanged':[\s\S]*?(?=      case 'shortcuts':)/,s=>slot('memory','messages.js',s))
    .replace(/      case 'translate':[\s\S]*?(?=\n    \}\n  \}\);)/,s=>slot('translate','messages.js',s));
  source[32]="(()=>{const active=name=>mode==='open'&&page===name&&sizePanel.hidden;\n"+
    slot('memory','memory.js',mem,'let dirty=false,request=0;function recent(){}')+'\n'+
    slot('translate','translate.js',translate,'function shortcuts(){}function state(){}')+'\n'+events
      .replace("if(previous==='translate')","if(ppHas('translate')&&previous==='translate')")
      .replace("if(previous==='memory')","if(ppHas('memory')&&previous==='memory')")
      .replace("if(next==='translate')","if(ppHas('translate')&&next==='translate')");
  source[33]=scripts[33].replace("    default:return '';", "    default:return inlineValue(first,toolsList[first]||'PP 灵动岛',first==='pluginHub'?'添加插件':'');");
  split(37,'music','heart');
  source.push(read('plugin-controls.js'));
  for(const [id,name] of [['mail','mail'],['share','pictures'],['music','song-heart'],['home','home'],['home','world-clock']]){
    const style=read(name+'.css');
    if(!css.includes(style))throw Error('Missing style '+name);
    css=css.replace(style,()=>slot(id,name+'.css',style));
  }
  for(const i of [9,18])source[i]=source[i].replaceAll('paintTrack(currentSong().duration);',"if(ppHas('music'))paintTrack(currentSong().duration);");
  source[11]=source[11].replace("let liveKey='',refreshPlayback;","let liveKey='',refreshPlayback,liveSong={cues:[]},playing=false,elapsed=0;");
  source[30]=source[30].replace("$('#snipButton').title=",()=> "if(ppHas('share'))$('#snipButton').title=");
  const js="const ppProfile=/*@profile*/null;const ppHas=id=>ppProfile.active.includes(id),ppAvailable=id=>ppHas(id)||!ppProfile.active.length&&id==='pluginHub';\n"+source.join('\n');
  new Script(js);
  html=html.replace('<article class="page extra" id="memory"',()=>read('plugin-hub.html')+'\n    <article class="page extra" id="memory"');
  return {'index.html':html,'island.js':js,'island.css':css+'\n'+read('plugin-controls.css')+'\n/*@extensions*/'};
};
