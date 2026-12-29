'use strict';
// The study is compiled separately. 0.3.0, its data and its update bundle stay untouched.
const fs=require('node:fs'),path=require('node:path'),{Script}=require('node:vm');
const dir=path.resolve(__dirname,'../..');
const src=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const ui=name=>src('../'+name);
const app=name=>src('../../desktop/'+name);
const duo=process.argv.includes('--duo'),trio=process.argv.includes('--trio');
if(duo&&trio)throw Error('Choose one preview at a time');
const dest=path.join(dir,duo?'PP灵动岛-冰镜与追光-交互样稿.html':'PP灵动岛-UI精修样稿.html');
const baseline=duo||trio?'':fs.readFileSync(path.join(dir,'PP灵动岛-交互样稿.html'),'utf8');
const wallpapers=[...baseline.matchAll(/url\("(data:image\/jpeg;base64,[a-zA-Z0-9+/=]+)"\)/g)].map(m=>m[1]);
if(!duo&&!trio&&wallpapers.length!==2)throw Error('The reference preview needs both desktop wallpapers');
const design=require('./design.cjs'),{replace}=design;
let html=design.lighting(ui('surface.html'));
html=replace(html,'id="markRead">全部已读</button>', 'id="markRead">全部已读</button><button class="icon" id="mailSync" data-do="mailSync" title="刷新邮箱"><i data-icon="refresh"></i></button><button class="icon" id="mailConfig" data-do="mailConfig" title="邮箱管理"><i data-icon="sliders"></i></button>');
html=replace(html,'<div id="letter"', '<div id="mailManage" class="scroller" hidden></div><div id="letter"');
html=replace(html,'PP 灵动岛 · 月影','PP 灵动岛 · 暮色 | UI 交互样稿');
html=replace(html,'<body>','<body data-study>');
html=replace(html,/<svg viewBox="0 0 240 240"[\s\S]*?<\/svg>/,require('./art.cjs')());
html=replace(html,/<div id="fileBody">[\s\S]*?<input id="files"/,app('sharing.html')+'<input id="files"');
html=replace(html,/<div class="brand">[\s\S]*?<\/div>/,'<div class="brand"><span class="mark"><span class="seed"><i></i><i></i><i></i></span></span>交互预览</div>');
html=html.replace('仅本地演示','同一 Wi-Fi').replace('搜索程序，试试 wx 或 ps','搜索程序或输入首字母')
  .replace('待办事项','待办').replace('添加待办…','添加待办事项')
  .replace('选择音乐播放器','选择音乐来源')
  .replace('aria-label="尺寸与预设"','aria-label="设置"').replace('title="尺寸与预设 ( , )"','title="设置 ( , )"')
  .replace('<i data-icon="sliders"></i></button>','<i data-icon="settings"></i></button>')
  .replace('data-do="like" id="heart" aria-label="收藏歌曲" title="收藏"','data-do="lyrics" id="heart" aria-label="同步歌词" title="同步歌词"')
  .replace('<i data-icon="heart"></i>','<i data-icon="captions"></i>')
  .replace(/(<button data-do="max" data-choice=[\s\S]*?data-icon="motion"><\/i><\/button>)/,m=>'<button data-do="moreDemo" id="moreDemo" aria-expanded="false" title="预览选项" aria-label="预览选项"><i data-icon="dots"></i></button><div id="moreMenu" hidden>'+m+'</div>');
const symbols=design.symbols(ui('symbols.js'));
let music=replace(ui('music.js'),/  \$\('#heart'\)\.setAttribute\('aria-pressed'[\s\S]*?取消收藏[^\n]+/,'  updateArtwork(song,idx);');
let tools=replace(design.tasks(ui('tools.js')),"if(desktop)return renderPrograms();","if(body.hasAttribute('data-study'))return renderPrograms();");
tools=replace(tools,'if(desktop)return launchProgram','if(body.hasAttribute("data-study"))return launchProgram');
let events=replace(ui('events.js'),'if(desktop&&desktopAction(action,val))return;', 'if(studyAction(action,val)||mailAction(action,val)||desktopAction(action,val))return;');
let layout=replace(ui('settings.js'),"pp-island.sizes.v1","pp-island.study.sizes.v1");
layout=replace(layout,"if(desktop)settingsPage('appearance');","settingsPage('appearance');");
layout=replace(layout,'if(desktop)stopRecording();','stopRecording();');
const state=design.state(ui('preview.js'));
events=design.eventsFor(events).replace("if(mode==='open'&&page==='mail'&&mailId!=null){mailId=null;renderInbox();return}", "if(mode==='open'&&page==='mail'&&(mailId!=null||mailView!=='list')){mailAction('mailBack');return}");
layout=replace(layout,"if(mode!=='open')openPage('music');","if(page==='auth')lockAuth();if(mode!=='open')openPage(visibleModules[0]);");
events=replace(events,"(!desktop&&e.altKey&&e.code==='Space')||",'');
let programs=replace(app('programs.js'),'window.chrome.webview','studyHost').replaceAll('pp.pins.v1','pp.study.pins.v1');
let sharing=replace(app('sharing.js'),/      const qr=qrcode[\s\S]*?      \$\('#qrButton svg'\)/,"      $('#qrButton').innerHTML="+JSON.stringify(ui('sample-qr.svg').trim())+";\n      $('#qrButton svg')");
sharing=replace(sharing,/document.addEventListener\('keydown',e=>\{\s+if\(e\.ctrlKey[\s\S]*?\n\}\);/,'');
sharing=replace(sharing,"'上传并生成码':'生成二维码'","'预览上传':'生成演示码'");
sharing=replace(sharing,"cloud?'扫码访问':'同一 Wi-Fi 扫码'","'扫码效果预览'");
sharing=replace(sharing,"clock(n)+' 后失效'","clock(n)+' · 文件未上传'");
let transfer=replace(ui('transfer.js'),/function renderFiles\(\)\{[\s\S]*?function receive\(pending\)/,'function renderFiles(){renderShare()}\nfunction receive(pending)');
transfer=replace(transfer,'  picks.push(...pending);fileMode=\'check\';openPage(\'share\');','  stageFiles([...picks,...pending.map(prepareFile)]);');
transfer=replace(transfer,'name:f.name,summary:', 'name:f.name,size:f.size,summary:');
const captionTools='const liveKey="";\n'+ui('follow.js').slice(ui('follow.js').indexOf("const captionFile="));
layout=replace(layout,'inbox:42,results:34','inbox:39,results:34');
programs=replace(programs,"app.name),action=", "quick&&app.name==='Visual Studio Code'?'VS Code':app.name),action=");
let options=replace(app('options.js'),"全局生效。固定程序的快捷键跟随按钮位置。","仅在预览页内生效，系统快捷键保持不变。");
let js=[ui('../music/timeline.js'),...(duo?[ui('../music/playback.js'),app('link.js')]:[]),ui('dimensions.js'),symbols,state,design.musicEffects(music),captionTools,app('light.js'),app('mail.js').replace('pp.mail.selected.v1','pp.study.mail.selected.v1'),tools,ui('calendar.js'),transfer,layout,src('host.js').replace('%%BUILD%%',app('ReleaseVersion.cs').match(/Number="([\d.]+)"/)[1]),programs,app('themes.js'),app('backdrop.js'),app('screens.js'),app('modules.js'),app('vendor/clock-cities.js'),app('worldtime.js'),app('world-clock.js'),app('home.js'),app('auth.js').replace('粘贴 2FA 密钥或 otpauth 链接','输入 demo，勿用真实密钥').replace('输入邮箱，作为账号标识','请输入 demo@example.com').replace('密钥已保存到本机','已临时保存示例名称'),app('updates.js'),options,sharing,app('compact.js'),app('navigation-track.js'),app('navigation.js'),app('moon.js'),src('controls.js').replace(/const baseInbox=[\s\S]*?(?=document.addEventListener\('pointerdown')/,''),src('study.js'),src('mail-preview.js'),events,...(trio?[]:[src('duo-art.js'),app('looks.js')])].join('\n');
if(duo){
  const live=ui('follow.js').split('function startFollow(){')[0]
    .replace("if(desktop&&path==='control')","if(following&&path==='control')");
  js=[src('duo-bridge.js'),js
    .replace('const liveKey="";',()=>live)
    .replace("const following=body.hasAttribute('data-follow');","const following=duoFollow;")
    .replace("  updateArtwork(song,idx);","  updateArtwork(song,idx);songHeart.sync();")
    .replace("if(following)startFollow();else syncPlayer();",()=>app('song-heart.js')+'\nif(following)startFollow();else syncPlayer();')
    .replace("if(mode!=='open'||drag||scrubbing||editing","if(duoPinned||mode!=='open'||drag||scrubbing||editing")
    .replace("#demo,#showDemo", "#demo,#showDemo,#duoTop,#duoBottom")
    .replaceAll("pp-island.study.","pp-island.duo.").replaceAll("pp.study.","pp.duo."),
    src('duo.js')].join('\n');
  html=html.replace('PP 灵动岛 · 暮色 | UI 交互样稿','PP 灵动岛 · 冰镜与追光')
    .replace('<body data-study>',()=>'<body data-study data-duo="lens">'+src('duo.html'));
}
new Script(js,{filename:'island-study.js'});
const css=[...['shell','panels','companion','moon','layout','polish'].map(n=>ui(n+'.css')),app('features.css'),src('skin.css'),src('panels.css'),src('stage.css'),app('light.css'),app('themes.css'),app('screens.css'),app('mail.css'),app('modules.css'),app('updates.css'),src('fullscreen.css'),src('appearance.css'),app('pictures.css'),app('home.css'),app('backdrop.css'),app('moon.css'),app('world-clock.css'),app('navigation.css'),app('looks.css'),...(duo?[app('song-heart.css'),src('duo.css')]:[])].join('\n');
if(trio){
  require('./trio/build.cjs')({dir,html,js,css,app}).catch(error=>{console.error(error);process.exitCode=1});
  return;
}
html=html.replace('%%STYLE%%',()=>css).replace('%%SCRIPT%%',()=>js)
  .replace('%%WALL1%%',()=>duo?'':wallpapers[0]).replace('%%WALL2%%',()=>duo?'':wallpapers[1]);
if(/%%[A-Z0-9]+%%/.test(html)||!duo&&html.includes('window.chrome.webview'))throw Error('Unresolved study template');
if(process.argv.includes('--check')){
  if(fs.readFileSync(dest,'utf8')!==html)throw Error('Outdated study');
}else fs.writeFileSync(dest,html);
console.log(dest, Buffer.byteLength(html));
if(!duo)require('./navigation.cjs');
