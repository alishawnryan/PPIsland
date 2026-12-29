'use strict';
(()=>{
  const memList=$('#memList'),empty=$('#memEmpty'),toggle=$('#memToggle'),filter=$('#memFilter');
  let request=0,stars=false,enabled=true,dirty=true;
  const active=name=>mode==='open'&&page===name&&sizePanel.hidden;
  const library=id=>nativeSend('memoryExpand',{id,skin:body.dataset.trio||body.dataset.duo||'classic'});
  function recent(){
    if(!dirty||!active('memory'))return;
    dirty=false;nativeSend('memoryList',{page:0,stars,request:++request});
  }
  const date=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
  const kinds={text:['文字','memText'],link:['网页','memLink'],image:['图片','image'],app:['程序','memApp'],file:['文件','memFile'],error:['异常','memFile']};
  // Fit whole entries even when the user changes the height of this panel.
  new ResizeObserver(([box])=>{
    const h=box.contentRect.height;
    if(h>0)memList.style.setProperty('--entry-h',Math.min(46,h/Math.max(1,Math.round(h/39)))+'px');
  }).observe(memList);
  function showMemory(m){
    if(m.request!==request||stars!==m.stars||!active('memory'))return;
    enabled=m.enabled;
    $('#memTotal').textContent=m.count+' 条';
    $('#memNote').textContent=(m.fallback?'个人目录':'安装目录')+' · '+(enabled?'拖放或粘贴时自动保存':'已暂停记录');
    toggle.textContent=enabled?'记录中':'已暂停';
    toggle.title=enabled?'暂停自动记录':'恢复自动记录';toggle.setAttribute('aria-pressed',String(enabled));
    empty.hidden=!!m.entries.length;memList.hidden=!empty.hidden;
    empty.querySelector('strong').textContent=stars?'还没有收藏':'还没有记忆';
    empty.querySelector('span').textContent=stars?'点亮记忆旁的星标即可收藏':enabled?'拖入文件、网址或粘贴文字，仍会打开互传':'点击「已暂停」恢复自动记录';
    const list=document.createDocumentFragment();
    for(const e of m.entries){
      const [label,symbol]=kinds[e.kind]||kinds.file;
      const row=document.createElement('div');row.className='memRow';row.setAttribute('role','listitem');
      const open=document.createElement('button'),star=document.createElement('button');
      open.className='memItem';
      const tile=document.createElement('span');tile.className='memTile';tile.dataset.kind=e.kind;
      if(e.thumb){
        const img=new Image();img.draggable=false;img.src=e.thumb;img.alt='';tile.append(img);
      }else tile.innerHTML=icon(symbol);
      const main=document.createElement('strong'),time=document.createElement('time'),type=document.createElement('small');
      main.textContent=e.title||'无标题';type.textContent=label;time.textContent=e.at?date.format(e.at):'';
      open.append(tile,main,type,time);open.title='在记忆窗口中查看';open.onclick=()=>library(e.id);
      star.innerHTML=icon('memStar');star.className='memMark';star.setAttribute('aria-pressed',String(e.starred));
      star.title=e.starred?'取消收藏':'收藏';star.setAttribute('aria-label',star.title);
      star.onclick=()=>nativeSend('memoryStar',{id:e.id});row.append(open,star);list.append(row);
    }
    memList.replaceChildren(list);
  }
  $('#memPaste').onclick=()=>nativeSend('pasteFiles');
  $('#memExpand').onclick=()=>library(null);
  toggle.onclick=()=>nativeSend('memoryPause',{enabled:!enabled});
  filter.onclick=()=>{
    stars=!stars;filter.setAttribute('aria-pressed',String(stars));filter.title=stars?'查看全部':'只看收藏';
    memList.scrollTop=0;dirty=true;recent();
  };

  const input=$('#trInput'),output=$('#trOutput'),from=$('#trFrom'),target=$('#trTarget'),run=$('#trRun');
  const hint=$('#trHint'),settings=$('#trSettings'),secret=$('#trKey'),copy=$('#trCopy'),keyHint=$('#trHot');
  const languages={'zh-CN':'简体中文','zh-TW':'繁體中文',en:'英语',ja:'日语',ko:'韩语',fr:'法语',de:'德语',es:'西班牙语',it:'意大利语',ru:'俄语',pt:'葡萄牙语',vi:'越南语',th:'泰语',ar:'阿拉伯语',id:'印尼语',tr:'土耳其语',nl:'荷兰语',pl:'波兰语'};
  const langName=new Intl.DisplayNames(['zh-CN'],{type:'language'});
  for(const [code,name] of Object.entries(languages))target.add(new Option(name,code));
  try{const saved=localStorage.getItem('pp.tr.target');if(Object.hasOwn(languages,saved))target.value=saved}catch{}
  let service='free',provider=service,approved=false,hasKey=false,busy=false,seq=0,waiting=false,configuring=false;
  const title=()=>service==='deepseek'?'DeepSeek':'MyMemory';
  function shortcuts(){
    keyHint.textContent=bindings.translate&&!occupied.includes('translate')?keyCaption(bindings.translate):'';
  }
  function state(note=''){
    const n=input.value.trim().length;
    run.textContent=busy?'取消':approved?'翻译':'同意并翻译';
    run.disabled=(!busy&&(!n||n>2000||waiting));
    copy.disabled=!output.textContent;
    $('#trClear').disabled=!input.value&&!waiting;
    const info=approved?'Ctrl + Enter 翻译 · '+n+' / 2000':'同意后，原文和截图识别文字将发送给 '+title();
    hint.textContent=note||(n>2000?'原文超出 2000 字，请分段翻译':info);hint.title=hint.textContent;
  }
  function reset(){
    if(busy)nativeSend('translationCancel');
    seq++;busy=waiting=false;output.textContent='';from.textContent='自动识别';state();
  }
  function translateText(allow=false){
    if(busy){reset();return}
    if(run.disabled||!approved&&!allow)return;
    busy=true;output.textContent='';state('正在翻译…');
    nativeSend('translationRun',{text:input.value.trim(),target:target.value,service,request:++seq,allow});
  }
  input.oninput=reset;
  input.onkeydown=e=>{
    if(e.ctrlKey&&e.key==='Enter'&&!e.isComposing){e.preventDefault();if(!e.repeat&&!busy){if(approved)translateText();else run.focus()}}
  };
  target.onchange=()=>{
    try{localStorage.setItem('pp.tr.target',target.value)}catch{}
    const again=!!output.textContent;reset();if(again&&approved)translateText();
  };
  run.onclick=()=>translateText(true);
  $('#trClear').onclick=()=>{input.value='';reset();input.focus()};
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(output.textContent);state('译文已复制')}
    catch{
      const range=document.createRange();range.selectNodeContents(output);
      const sel=getSelection();sel.removeAllRanges();sel.addRange(range);
      state(document.execCommand('copy')?'译文已复制':'已选中译文，按 Ctrl + C 复制');
    }
  };
  function configure(open){
    settings.hidden=!open;$('#trWork').hidden=$('#trFoot').hidden=open;
    secret.value='';$('#trFeedback').textContent='';
    if(open)choose(service);
  }
  function choose(id){
    provider=id;
    for(const btn of $$('#trSettings [data-provider]'))btn.setAttribute('aria-pressed',String(btn.dataset.provider===id));
    $('#trCredential').hidden=id==='free';$('#trForget').hidden=!hasKey;
    secret.placeholder=hasKey?'已保存，留空继续使用':'输入 DeepSeek API 密钥';
    $('#trPolicy').textContent=id==='free'?'免密钥，每日约 5000 字符。原文会发送给 MyMemory，请勿提交敏感内容。截图仅在本机识字。':
      '按 DeepSeek API 用量计费。密钥由当前 Windows 账户加密保存。只发送原文或识别出的文字。';
  }
  $('#trService').onclick=()=>configure(settings.hidden);
  for(const btn of $$('#trSettings [data-provider]'))btn.onclick=()=>choose(btn.dataset.provider);
  $('#trBack').onclick=()=>configure(false);
  window.addEventListener('keydown',e=>{
    if(active('translate')&&!settings.hidden&&e.key==='Escape'&&!e.isComposing){
      e.preventDefault();e.stopImmediatePropagation();configure(false);input.focus();
    }
  },true);
  function save(remove){
    configuring=true;reset();
    nativeSend('translationSave',{service:remove?'free':provider,key:remove||provider==='free'?'':secret.value,remove});
    secret.value='';
  }
  $('#trForget').onclick=()=>save(true);$('#trSave').onclick=()=>save(false);
  function reveal(capture){
    if(!sizePanel.hidden)closeSizes();
    if(!capture&&active('translate')&&document.activeElement===input){rest();return}
    configure(false);openPage('translate',{select:true});
    if(capture){input.value='';reset();waiting=true;state('正在本机识别截图…')}
    input.focus({preventScroll:true});if(!capture)input.select();
  }
  let previous='';
  function observe(){
    const next=mode==='open'&&sizePanel.hidden?page:'';
    if(next===previous)return;
    if(previous==='translate'){configure(false);if(busy||waiting)reset()}
    if(previous==='memory'){dirty=true;request++;memList.replaceChildren()}
    previous=next;
    if(next==='memory')recent();
    if(next==='translate')shortcuts();
  }
  const watcher=new MutationObserver(observe);
  watcher.observe(dock,{attributes:true,attributeFilter:['data-mode','data-page']});
  watcher.observe(sizePanel,{attributes:true,attributeFilter:['hidden']});
  bridge.addEventListener('message',({data:m})=>{
    switch(m.type){
      case 'memoryChanged':dirty=true;recent();break;
      case 'memoryList':showMemory(m);break;
      case 'memoryTip':$('#memNote').textContent=m.message;flash(m.message);break;
      case 'shortcuts':shortcuts();break;
      case 'translate':reveal(false);break;
      case 'translationLoading':reveal(true);break;
      case 'translationCapture':
        if(!waiting||!active('translate'))break;
        waiting=false;input.value=m.text;state(m.error);
        if(!m.error&&approved)translateText();
        break;
      case 'translationStatus':
        ({service,approved,hasKey}=m);$('#trService span').textContent=title();
        if(configuring){
          configuring=false;
          if(m.note==='已保存')configure(false);else $('#trFeedback').textContent=m.note;
        }
        if(!waiting&&!busy)state();break;
      case 'translationResult':
        if(!busy||m.request!==seq)return;
        busy=false;output.textContent=m.text;
        if(m.language){
          try{from.textContent=languages[m.language]||langName.of(m.language)||'自动识别'}catch{}
        }
        state(m.error);break;
    }
  });
  state();observe();
})();
