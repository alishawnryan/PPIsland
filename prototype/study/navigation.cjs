'use strict';
// No WebView host, media, personal data or network needed for the comparison.
const fs=require('node:fs'),path=require('node:path'),{Script}=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const app=file=>read('../../desktop/'+file);
const range=(source,start,end)=>{
  const i=source.indexOf(start),j=source.indexOf(end,i+1);
  if(i<0||j<0)throw Error('Missing navigation demo source '+start);
  return source.slice(i,j);
};
const symbols=require('./design.cjs').symbols(read('../symbols.js'));
const motion=read('motion.js');
const source=[
  range(symbols,'const $ =', "$$('[data-icon]')"),
  range(motion,'const clamp=', 'const geometry='),
  range(motion,'function spring(', 'function samplePanel('),
  app('navigation-track.js')
].join('\n');
const css=app('navigation.css');
const html=read('navigation.html')
  .replace('%%NAVCSS%%',()=>css.slice(css.indexOf('/* Keep hit boxes')))
  .replace('%%NAVJS%%',()=>source);
if(html.includes('%%NAV'))throw Error('Incomplete navigation study');
new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
const dest=path.resolve(__dirname,'../../PP灵动岛-导航动效预览.html');
if(process.argv.includes('--check')){
  if(fs.readFileSync(dest,'utf8')!==html)throw Error('Outdated navigation study');
}else fs.writeFileSync(dest,html);
console.log(dest,Buffer.byteLength(html));
