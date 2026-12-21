'use strict';
const fs=require('node:fs'),path=require('node:path'),{Script}=require('node:vm');
const read=name=>fs.readFileSync(path.resolve(__dirname,name),'utf8');
const target=path.join(__dirname,'..','PP灵动岛-交互样稿.html');
const old=fs.existsSync(target)?fs.readFileSync(target,'utf8'):'';
const assets=[...old.matchAll(/url\("(data:image\/jpeg;base64,[a-zA-Z0-9+/=]+)"\)/g)];
function wallpaper(index,slot){
  if(assets[slot])return assets[slot][1];
  const file=path.join(process.env.WINDIR,'Web','Wallpaper','ThemeC','img'+index+'.jpg');
  return 'data:image/jpeg;base64,'+fs.readFileSync(file).toString('base64');
}
const js=['../music/timeline','dimensions','symbols','atmosphere','preview','music','follow','tools','calendar','transfer','settings','events'].map(n=>read(n+'.js')).join('\n');
const css=['shell','panels','companion','moon','layout','polish'].map(n=>read(n+'.css')).join('\n');
new Script(js);
const page=read('surface.html')
  .replace('%%STYLE%%',()=>css)
  .replace('%%SCRIPT%%',()=>js)
  .replace('%%QR%%',()=>read('sample-qr.svg').trim())
  .replace('%%WALL1%%',()=>wallpaper(31,0))
  .replace('%%WALL2%%',()=>wallpaper(30,1));
if(/%%[A-Z0-9]+%%/.test(page))throw Error('Missing asset');
if(process.argv.includes('--check')){
  if(old!==page)throw Error('The offline preview is out of date');
  console.log('Verified',target,Buffer.byteLength(page));
}else{
  fs.writeFileSync(target,page);
  console.log('Built',target,Buffer.byteLength(page));
}
