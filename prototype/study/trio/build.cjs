'use strict';
// A separate, self-contained offline review built from the same panels as the
// native app. Draw the artwork once here, never inside an animation frame.
const fs=require('node:fs'),path=require('node:path'),{Script}=require('node:vm');
const src=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const swap=(s,needle,value)=>{
  if(!s.includes(needle))throw Error('Missing study hook: '+needle);
  return s.replace(needle,()=>value);
};
async function artwork(){
  const browser=await require('playwright').chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM||undefined});
  try{
    const p=await browser.newPage({offline:true});
    await p.addScriptTag({content:src('art.js')});
    return await p.evaluate(()=>{
      const gallery={};
      for(const id of ['lagoon','index','ink']){
        gallery[id]={stage:paintTrio(id,false).toDataURL('image/webp',.91),
          cover:[0,1,2].map(n=>paintTrio(id,true,n).toDataURL('image/webp',.94))};
      }
      return gallery;
    });
  }finally{await browser.close()}
}
module.exports=async({dir,html,js,css,app})=>{
  const dest=path.join(dir,'PP灵动岛-浮岛书签墨滴-交互样稿.html');
  const art=await artwork();
  const seed="var islandLooks=null;let trioPinned=true;\nconst trioArt="+JSON.stringify(art)+";\n";
  js=swap(js,'function icon(name) {',src('glyphs.js')+'\nfunction baseIcon(name) {');
  js=src('materials.js')+'\n'+src('motion.js')+'\n'+js;
  js=swap(js,"if(mode!=='open'||drag||scrubbing||editing","if(trioPinned||mode!=='open'||drag||scrubbing||editing");
  js=swap(js,"#demo,#showDemo","#demo,#showDemo,#reviewTop,#reviewBase");
  const eyes=js.match(/const enabled=preference\?\?\([^;]+\);/);
  if(!eyes)throw Error('Missing eye preference hook');
  js=swap(js,eyes[0],'const enabled=preference??true;');
  js=swap(js,"window.addEventListener('resize',()=>{centre=null});","$('#dock').addEventListener('transitionend',()=>{centre=null});window.addEventListener('resize',()=>{centre=null});");
  js=swap(js,'  updateArtwork(song,idx);','  updateArtwork(song,idx);songHeart.sync();setTrioCover();');
  js=swap(js,'if(following)startFollow();else syncPlayer();',app('song-heart.js')+'\nif(following)startFollow();else syncPlayer();');
  js=seed+js.replaceAll('pp-island.study.','pp-island.trio.').replaceAll('pp.study.','pp.trio.')+'\n'+src('review.js')+'\n'+src('ornaments.js');
  new Script(js,{filename:'trio.js'});
  css=[css,app('song-heart.css'),src('stage.css'),src('skin.css'),src('panels.css')].join('\n');
  html=html.replace('PP 灵动岛 · 暮色 | UI 交互样稿','PP 灵动岛 · 浮岛、书签与墨滴')
    .replace('<body data-study>',()=>'<body data-study data-trio="lagoon">'+src('stage.html'))
    .replace('%%STYLE%%',()=>css).replace('%%SCRIPT%%',()=>js).replaceAll(/%%WALL[12]%%/g,'');
  if(/%%[A-Z0-9]+%%/.test(html)||html.includes('window.chrome.webview'))throw Error('Unexpected desktop dependency');
  if(process.argv.includes('--check')){
    if(fs.readFileSync(dest,'utf8')!==html)throw Error('Outdated trio study');
  }else fs.writeFileSync(dest,html);
  console.log(dest,Buffer.byteLength(html));
};
