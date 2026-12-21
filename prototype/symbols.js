const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const paths = {
  calendar:'M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4m8-4v4M3 10h18M8 14h1m3 0h1m3 0h.5M8 17h1m3 0h1',
  down:'M5.5 9l6.5 6.5L18.5 9',
  refresh:'M20 10a8 8 0 1 0-.7 6M20 4v6h-6',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v2q0 3 3 3h10q3 0 3-3v-2',
  copy:'M10 8h8q3 0 3 3v7q0 3-3 3h-8q-3 0-3-3v-7q0-3 3-3ZM3 16V6q0-3 3-3h10',
  keys:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15h8',
  wifi:'M2 9q10-9 20 0M5.5 12.5q6.5-6 13 0M9 16q3-3 6 0M12 19h.01',
  cloud:'M8 19h10a4.5 4.5 0 0 0 .2-9A7 7 0 0 0 5 8.9 5.2 5.2 0 0 0 8 19Z',
  sliders:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-4 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  pin:'M8 3h8m-7 0v6l-4 5v1h14v-1l-4-5V3m-3 12v6',
  caption:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 8h4m3 0h3M7 16h2m3 0h5',
  motion:'M2 12h3l3-8 4 16 4-13 3 8 3-3',
  music: 'M9 17V5.4L20 3v12M9 9l11-2.5M9 17c0 4.7-7 5.2-7 1 0-2.8 4.7-4 7-2m11-1c0 4.7-7 5.2-7 1 0-2.8 4.7-4 7-2',
  mail: 'M5 4.5h14a2.8 2.8 0 0 1 2.8 2.8v9.4a2.8 2.8 0 0 1-2.8 2.8H5a2.8 2.8 0 0 1-2.8-2.8V7.3A2.8 2.8 0 0 1 5 4.5ZM3 6l7.6 6a2.3 2.3 0 0 0 2.8 0L21 6',
  search: 'M17.5 10.5a7.25 7.25 0 1 1-14.5 0 7.25 7.25 0 1 1 14.5 0Zm-2 5L21 21',
  todo: 'M13 3H7a4 4 0 0 0-4 4v10a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4v-6M8 11.5l4 4L21 5',
  share:'M3 7h17l-4.5-4.5M21 17H4l4.5 4.5',
  moon:'M20.7 14A8.9 8.9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z',
  heart:'M20 5.7c-2.2-2.3-5.9-2.1-8 .8-2.2-2.9-5.8-3.1-8-.8-2.2 2.2-2.3 5.7.4 8.4l6.3 5.8c.8.7 1.8.7 2.6 0l6.3-5.8c2.7-2.7 2.6-6.2.4-8.4Z',
  list:'M3 5h18M3 12h9M3 19h7m6-9 6 4.5-6 4.5Z',
  up:'M5.5 15l6.5-6.5 6.5 6.5', left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7',
  image:'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm-3 14 5-5 6 6m-2-2 5-5 4 4M13 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  max:'M9 4H4v5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  restore:'M9 4v5H4M15 4v5h5M20 15h-5v5M4 15h5v5',
  eye:'M2 12q10-15 20 0-10 15-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  eyeOff:'M3 3l18 18M9.8 5.6Q17 4.4 22 12q-1 2-3.5 4.2m-3 2Q8 20 2 12q1-2.5 4-5M10 10a3 3 0 0 0 4 4',
  bell:'M9.5 20a3 3 0 0 0 5 0M5 10a7 7 0 0 1 14 0q0 3 1.5 5c.5 1 .2 2-1 2h-15c-1.2 0-1.5-1-1-2Q5 13 5 10ZM12 2v1',
  plus:'M5 12h14M12 5v14', check:'M4.5 12l5 5L20 6.5', close:'M6 6l12 12M6 18 18 6',
  upload:'M12 16V3m-5.5 6L12 3l5.5 6M3 15v3a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-3',
  qr:'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM14 14h3v3m4-3v2m0 3v2h-4m-3-3v3',
  file:'M7 2.5h7l5 5v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM14 3v5h5M9 13h6m-6 4h4',
  send:'M21 3 3 10l7.5 3.5L14 21ZM10.5 13.5 20 4',
  enter:'M20 5v8H4m6-6-6 6 6 6'
};
const solids = {
  pause:"M6 4Q5 4 5 5V19Q5 20 6 20H9Q10 20 10 19V5Q10 4 9 4ZM15 4Q14 4 14 5V19Q14 20 15 20H18Q19 20 19 19V5Q19 4 18 4Z",
  play:"M6 5q0-2.7 2.5-1.4L20 10.5q2.2 1.5 0 3L8.5 20.4Q6 21.7 6 19Z",
  prev:"M4 4h1.3Q6.5 4 6.5 5.5V11L18 4.3q2-1 2 1.1v13.2q0 2.1-2 1.1L6.5 13v5.5Q6.5 20 5.3 20H4q-1 0-1-1V5q0-1 1-1Z"
};
function icon(name) {
  const fill=solids[name==='next'?'prev':name];
  return `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="${fill?'currentColor':'none'}" stroke="${fill?'none':'currentColor'}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${fill||paths[name]}" ${name==='next'?'transform="translate(24 0) scale(-1 1)"':''}/></svg>`;
}
const toolsList = {music:'音乐', mail:'邮箱', search:'搜索', todo:'待办', share:'互传'};
$$('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
$('#nav').innerHTML=Object.entries(toolsList).map(([name,text])=>
  `<button data-do="go" data-value="${name}" aria-label="${text}面板">${icon(name)}<span>${text}</span><b hidden></b></button>`).join('');
$$('.miniBeat,.bigBeat').forEach(el=>el.innerHTML='<i></i>'.repeat(7));
