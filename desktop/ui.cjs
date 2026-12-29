'use strict';
const fs=require('node:fs'),path=require('node:path'),{Script}=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const trio=name=>ui('study/trio/'+name);
const ui=name=>read('../prototype/'+name);
const design=require('../prototype/study/design.cjs');
const art=require('../prototype/study/art.cjs');
function desktopState(){
  return design.state(ui('preview.js'))
    .replace("if(body.dataset.trio)return trioTransition","if(body.dataset.skin==='liquid')return liquidGlide(el,opening,side,prior,pace);\n  if(body.dataset.trio)return trioTransition")
    .replace('const softOut=',()=>read('panels.js')+'\nconst softOut=')
    .replace(/function indicators\(\)\{[\s\S]*?(?=function draw\()/, 'function indicators(){updateTabs()}\n')
    .replace(/  \$\('#windowBar'\)\.hidden=[\s\S]*?(?=  indicators\(\);)/,'')
    .replace("  dock.dataset.mode=effective;", "  if(dock.dataset.mode!==effective)dock.dataset.mode=effective;")
    .replace("  dock.dataset.scene=scene;", "  if(dock.dataset.scene!==scene)dock.dataset.scene=scene;")
    .replace('for(const el of panels) el.inert=','for(const el of panels) if(el.inert===(effective===\'open\'&&el.id===page))el.inert=')
    .replace("  if(name!==page){editing=false;", "  if(name!==page){if(page==='mail')clearMailFields();editing=false;")
    .replaceAll('#taskText,#taskTime,#query','#taskText,#taskTime,#query,#trInput,#trKey,#trTarget')
    .replace("{editing=true;pausedHover()}","{editing=!(viaHover&&e.target.id==='trInput');pausedHover()}")
    .replace('  closeSchedule();\n  pausedHover(); clearNotice();','  if(page===\'mail\')clearMailFields();\n  closeSchedule();\n  pausedHover(); clearNotice();')
    .replace('    renderTasks();','    if(!options.hover||options.notice)renderTasks();')
    .replace("if(name==='share') renderFiles();","if(name==='share'&&!options.hover) renderFiles();");
}
function desktopFollow(){
  return design.replace(ui('follow.js'),"if(!liveKey&&desktop&&which==='play'){window.chrome.webview.postMessage({type:'openPlayer'});return}",`if(!liveKey&&desktop&&which==='play'){
    if(commandPending)return;
    commandPending=true;transportState();
    try{await desktopLink.request({type:'control',action:'play',title:''},4500)}
    catch{flash('请先点击歌手旁的网易云音乐，打开客户端并选择歌曲')}
    finally{commandPending=false;transportState()}
    return;
  }`).replace("desktop&&!liveKey?'打开网易云音乐'", "desktop&&!liveKey?'后台播放'").replace("点击播放按钮打开网易云音乐","点击上方网易云音乐打开客户端");
}
function build(pack=false){
  // Use the same visuals and transition engine as the interactive study.
  // Only the desktop transport, launcher, settings store and QR service belong here.
  const scripts=[read('vendor/qr/qrcode.js'),read('../music/timeline.js'),read('../music/playback.js'),read('link.js'),
    ui('dimensions.js'),trio('materials.js'),trio('motion.js'),trio('glyphs.js'),
    design.replace(design.symbols(ui('symbols.js')),'function icon(name) {','function baseIcon(name) {')
      .replace("home:'主页'};", "home:'主页',memory:'记忆',translate:'翻译'};")
      .replace('const toolsList =',()=>read('tools-symbols.js')+'\nconst toolsList ='),desktopState(),
    design.musicEffects(ui('music.js')),
    desktopFollow(),read('light.js'),read('mail.js'),design.tasks(ui('tools.js')),ui('calendar.js').replace('  taskTime.innerHTML=',"  if(taskTime.textContent===dayLabel(reminderDate)+' '+hhmm(reminderDate))return;\n  taskTime.innerHTML="),ui('transfer.js').replace("if(page!=='share'||mode!=='open'||e.target.matches('input'))return;", "if(mode!=='open'||!sizePanel.hidden||nativeDialog||recording||!qrZoom.hidden||e.target.closest('input,textarea,[contenteditable]'))return;"),
    design.replace(ui('settings.js').replace("if(mode!=='open')openPage('music');","if(page==='auth')lockAuth();if(mode!=='open')openPage(visibleModules[0]);"),'inbox:42,results:34','inbox:39,results:34'),
    read('client.js'),read('programs.js'),read('themes.js'),read('backdrop.js'),read('screens.js'),read('modules.js'),read('vendor/clock-cities.js'),read('worldtime.js'),read('world-clock.js'),read('home.js'),read('auth.js'),read('updates.js'),read('options.js'),read('sharing.js'),
    read('extras.js'),read('compact.js'),read('navigation-track.js'),read('navigation.js'),read('moon.js'),read('song-heart.js'),ui('study/controls.js').replace(/const baseInbox=[\s\S]*?(?=document.addEventListener\('pointerdown')/,''),
    design.eventsFor(ui('events.js')).replace('if(desktop&&desktopAction(action,val))','if(desktop&&(mailAction(action,val)||desktopAction(action,val)))')
      .replace("if(mode==='open'&&page==='mail'&&mailId!=null){mailId=null;renderInbox();return}", "if(mode==='open'&&page==='mail'&&(mailId!=null||mailView!=='list')){mailAction('mailBack');return}")
      .replace(/case 'read':mails\.filter[^\n]+/,'').replace("case 'mailDemo':newMail();break;",''),ui('study/duo-art.js'),
    trio('art.js'),trio('ornaments.js'),'installTrioMaterials();',read('looks.js'),read('liquid.js')];
  const js=scripts.join('\n');
  new Script(js);
  const css=['shell','panels','companion','moon','layout','polish'].map(n=>ui(n+'.css')).join('\n')
    .replace(/url\("%%WALL[12]%%"\)/g,'none')+'\n'+
    [read('features.css'),ui('study/skin.css'),ui('study/panels.css'),ui('study/stage.css'),read('window.css'),read('mail.css'),read('light.css'),read('themes.css'),read('screens.css'),read('modules.css'),read('updates.css'),ui('study/fullscreen.css'),ui('study/appearance.css'),read('pictures.css'),read('home.css'),read('backdrop.css'),read('moon.css'),read('world-clock.css'),read('navigation.css'),read('song-heart.css'),read('looks.css'),
      trio('skin.css'),trio('panels.css'),read('trio.css'),read('extras.css'),read('liquid.css')].join('\n');
  const html=design.lighting(ui('surface.html')).replace('<body>','<body data-follow data-desktop>')
    .replace('PP 灵动岛 · 月影','PP 灵动岛 · 暮色')
    .replace(/<svg viewBox="0 0 240 240"[\s\S]*?<\/svg>/,art)
    .replace('<article id="music"',()=>read('extras.html')+'\n    <article id="music"')
    .replace('待办事项','待办').replace('添加待办…','添加待办事项')
    .replace('<head>',`<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'">`)
    .replace('<style>%%STYLE%%</style>','<link rel="stylesheet" href="island.css">')
    .replace(/<script>\s*%%SCRIPT%%\s*<\/script>/,'<script src="island.js"></script>')
    .replace(/<div id="fileBody">[\s\S]*?<input id="files"/,()=>read('sharing.html')+'<input id="files"')
    .replace('仅本地演示','同一 Wi-Fi').replace('仅在本地预览','确认后生成分享链接')
    .replace('id="markRead">全部已读</button>','id="markRead">全部已读</button><button class="icon" id="mailSync" data-do="mailSync" title="刷新邮箱" aria-label="刷新邮箱"><i data-icon="refresh"></i></button><button class="icon" id="mailConfig" data-do="mailConfig" title="邮箱管理" aria-label="邮箱管理"><i data-icon="sliders"></i></button>')
    .replace('<div id="letter"', '<div id="mailManage" class="scroller" hidden></div><div id="letter"')
    .replace('搜索程序，试试 wx 或 ps','搜索程序名、首字母或英文名').replace('↑ ↓ 选择　↵ 模拟启动','↑ ↓ 选择　↵ 打开');
  if(/%%[A-Z0-9]+%%/.test(html+css+js))throw Error('Unresolved HTML placeholder');
  if(/studyHost|stubPrograms|stubKeys|pp\.study\.|pp-island\.study\.|data-study|生成演示码/.test(js+html))throw Error('Preview data in desktop build');
  if(pack)return require('./plugin-ui.cjs')({scripts,css,html,read});
  return {'index.html':html,'island.css':css,'island.js':js};
}
module.exports={build};
if(require.main===module){
  const dir=path.join(__dirname,'out','ui');
  fs.mkdirSync(dir,{recursive:true});
  for(const [name,value] of Object.entries(build()))fs.writeFileSync(path.join(dir,name),value);
  const shell=path.join(__dirname,'out','shell');
  fs.mkdirSync(shell,{recursive:true});
  for(const [name,value] of Object.entries(build(true)))fs.writeFileSync(path.join(shell,name),value);
}
