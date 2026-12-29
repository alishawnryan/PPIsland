// The theme owns the icon drawing, including controls created after playback
// changes. Paths share a viewBox, so a skin never changes a button's hit area.
const trioMarks={
  lagoon:{
    music:'<path d="M3 11v3m4-7v11m5-15v18m5-13v8m4-6v3" stroke-width="2.45"/>',
    mail:'<rect x="2" y="4.3" width="20" height="15.5" rx="5.5"/><path d="m3.6 7.5 6.8 4.9q1.6 1 3.2 0l6.8-4.9"/>',
    search:'<circle cx="10.3" cy="10.3" r="7.7"/><path d="M16 16l5 5M7 10q.6-2.6 3-3"/>',
    todo:'<circle cx="12" cy="12" r="9.4"/><path d="m7.7 12 3.1 3.3 5.7-6.5"/>',
    share:'<path d="M6 10q0-5 6-5h8l-3.4-3.1M20 5l-3.4 3.1M18 14q0 5-6 5H4l3.4 3.1M4 19l3.4-3.1"/><circle cx="6" cy="10" r="1.4" fill="currentColor"/><circle cx="18" cy="14" r="1.4" fill="currentColor"/>',
    auth:'<rect x="3.5" y="9.5" width="17" height="12" rx="5"/><path d="M7 9V7a5 5 0 0 1 10 0v2m-5 6v1.5"/>',
    home:'<path d="M3 11q0-2 2-3.5l4-3.1q3-2.2 6 0l4 3.1q2 1.5 2 3.5v5q0 5-5 5H8q-5 0-5-5Z"/><path d="M10 16h4"/>',
    captions:'<rect x="2" y="4.3" width="20" height="15.4" rx="5.5"/><path d="M6.5 10h3m3.5 0h4.5m-11 4h8"/>',
    list:'<path d="M3 6h17M3 11.5h9M3 17h5M19 10v6.5"/><ellipse cx="16" cy="17" rx="3" ry="2.5"/>',
    prev:'<path d="M5.8 5.3v13.4" stroke-width="2.6"/><path d="M19.2 6.8q0-2-1.8-1L9 11q-1.5 1 0 2l8.4 5.2q1.8 1 1.8-1Z" fill="currentColor"/>',
    pause:'<path d="M8.5 5.7v12.6m7-12.6v12.6" stroke-width="4.3"/>',
    play:'<path d="M6 5q0-2.6 2.4-1.2l12 7q1.6 1.2 0 2.4l-12 7Q6 21.6 6 19Z" stroke="none" fill="currentColor"/>',
    heart:'<path d="M12 20S3 15 3 9q0-5 5-5 2.5 0 4 3 1.5-3 4-3 5 0 5 5 0 6-9 11Z"/>',
    settings:'<circle cx="12" cy="12" r="3.1"/><path d="M8 4q1-2 4-2t4 2l.7 1.7 1.7.1q2.8.2 3.4 3.5l-1.6 2.8 1.6 2.6q-.6 3.3-3.4 3.5l-1.7.1L16 20q-1 2-4 2t-4-2l-.7-1.7-1.7-.1Q2.8 18 2.2 14.7L3.8 12 2.2 9.3Q2.8 6 5.6 5.8l1.7-.1Z"/>',
    up:'<path d="m5 15 5.5-5.3q1.5-1.6 3 0L19 15"/>'
  },
  index:{
    music:'<path d="M8 18V5l12-2v13M8 9l12-2"/><path d="M8 15H4v5.7l4-1ZM20 13h-4v5.7l4-1Z" fill="currentColor"/>',
    mail:'<path d="M2 5h20v14H2Zm0 0 10 8 10-8M3 18l5.2-5.2M21 18l-5.2-5.2"/>',
    search:'<circle cx="9.7" cy="9.7" r="7.1"/><path d="m15 15 6 6" stroke-width="3"/><path d="M7 10h5"/>',
    todo:'<path d="M6 4H3v17h17V4h-3M8 2h7v4H8Zm-1 11 3 3 6-6"/>',
    share:'<path d="M2 8V4h12M2 8h19l-4-4M22 16v4H10m12-4H3l4 4"/>',
    auth:'<path d="M4 10h16v11H4ZM7 10V5l2-2h6l2 2v5m-5 4v3"/>',
    home:'<path d="m2 11 10-9 10 9M5 9v12h14V9m-9 12v-7h4v7"/>',
    settings:'<path d="m12 2 9 5v10l-9 5-9-5V7Z"/><circle cx="12" cy="12" r="3.7"/>',
    up:'<path d="M5 12h14" stroke-width="2.5"/>',
    heart:'<path d="M3 6h3V4h4l2 3 2-3h4v2h3v6l-9 9-9-9Z"/>',
    captions:'<path d="M3 3h18v15h-9l-4 3v-3H3ZM7 8h10M7 12h6"/>',
    list:'<path d="M7 5h14M7 12h14M7 19h9M3 5h.3M3 12h.3M3 19h.3"/>',
    prev:'<path d="M3 5v14M12 6l-8 6 8 6Zm9 0-8 6 8 6Z" fill="currentColor" stroke-width="1.3"/>',
    pause:'<path d="M6 4h4v16H6Zm8 0h4v16h-4Z" fill="currentColor" stroke="none"/>',
    play:'<path d="M6 3v18l15-9Z" fill="currentColor" stroke="none"/>'
  },
  ink:{
    music:'<path d="M8 16V4l13-2v14c0 4-7 6-8 2-.6-3 3-5 6-4V8L10 9.5V18c-1 5-8 5-8 1 0-2 3-4 6-3Z"/>',
    mail:'<path d="M2 6q0-2 2-2h16q2 0 2 2l-10 7ZM2 8.5 12 15l10-6.5V18q0 2-2 2H4q-2 0-2-2Z"/>',
    search:'<path fill-rule="evenodd" d="M16.9 15a8.3 8.3 0 1 0-2 2l4.5 4.7c2.1 1.9 4.5-.8 2.2-2.5ZM16 10.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0"/>',
    todo:'<path fill-rule="evenodd" d="M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0m4.5 0 1.7-1.5 3 3 5.4-5.7 1.6 1.4-7 7.7Z"/>',
    share:'<path d="M2 6h13V2l7 6-7 6v-4H2Zm20 12H9v4l-7-6 7-6v4h13Z"/>',
    auth:'<path fill-rule="evenodd" d="M3 5q6-1 9-3 3 2 9 3v6q0 7-9 11-9-4-9-11Zm10 8a2.7 2.7 0 1 0-2 0v3h2Z"/>',
    home:'<path d="m1 12 10-10q1-1 2 0l10 10h-3v9h-6v-7h-4v7H4v-9Z"/>',
    captions:'<path fill-rule="evenodd" d="M2 6q0-3 3-3h14q3 0 3 3v10q0 3-3 3H9l-5 3v-3q-2 0-2-3Zm4 2v2h12V8Zm0 5v2h8v-2Z"/>',
    list:'<path d="M2 4h19v2H2Zm0 7h11v2H2Zm0 7h8v2H2Zm17-8h2v8c-1 5-7 5-7 1q0-3 5-3Z"/>',
    heart:'<path d="M12 21C-3 13 1 1 9 4l3 2.5L15 4c8-3 12 9-3 17Z" fill="none" stroke="currentColor" stroke-width="1.85"/>',
    prev:'<path d="M3 4h3v16H3Zm16-1L6 12l13 9Z"/>',
    pause:'<path d="M5 4l5-.8-.6 17.4-4 .3ZM14 3l5 1-.4 17-4.7-1Z"/>',
    play:'<path d="M6 3.5q.3-2 2-1L21 12 6 21.5Z"/>',
    up:'<path d="m3 14 9-8 9 8-1.2 2-7.8-5.8L4.2 16Z"/>',
    settings:'<path fill-rule="evenodd" d="m10 1 4 .5 1 3 3-1 2.6 2.7-.9 3.4 3 1v3.1l-3 1.2 1 3.1-2.9 2.6-3.2-1-.9 3H10l-1.2-3-3.2 1-2.4-2.7 1-3L1 13v-3l3-.8L3 6l3-2.7 3 1.1Zm6 11a4 4 0 1 0-8 0 4 4 0 1 0 8 0"/>'
  }
};
function trioGlyph(name){
  const kind=document.body.dataset.trio||'lagoon',solid=kind==='ink';
  const shape=trioMarks[kind][name==='next'?'prev':name];
  if(!shape)return '';
  const stroke=solid?'none':'currentColor',fill=solid?'currentColor':'none',edge=kind==='index'?'square':'round';
  return '<svg data-symbol="'+name+'" width="24" height="24" aria-hidden="true" viewBox="0 0 24 24" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+(kind==='index'?1.85:1.8)+'" stroke-linecap="'+edge+'" stroke-linejoin="'+(kind==='index'?'bevel':'round')+'">'+
    (name==='next'?'<g transform="translate(24 0) scale(-1 1)">'+shape+'</g>':shape)+'</svg>';
}

// Mark only symbols that can be restyled. Leave brand marks, account logos,
// installed-program icons and user content alone when changing styles.
function icon(name){
  if(!Object.hasOwn(trioMarks.lagoon,name==='next'?'prev':name))return baseIcon(name);
  if(document.body.dataset.trio)return trioGlyph(name);
  return baseIcon(name).replace('<svg ','<svg data-symbol="'+name+'" ');
}
