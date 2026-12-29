Object.assign(paths,{
  memory:'M8 3h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm3 0v9l3-2 3 2V3M2 9v8q0 5 5 5h8',
  translate:'M2 6h12M8 3v3m4 0q-1 8-10 12m2-9q2 5 7 7m1 5 5-12 5 12m-8-4h6',
  memStar:'m12 3 3 6 6.5 1-4.8 4.6 1.1 6.5-5.8-3.2-5.8 3.2 1.1-6.5L2.5 10 9 9Z',
  memView:'M14 4h6v6m0-6-7 7m-3 9H4v-6m0 6 7-7',
  memFile:'M6 3h8l5 5v13H5V3Zm7 0v6h6M9 13h6m-6 4h4',
  memLink:'M9 15l6-6m-5 0 4-4a4 4 0 0 1 6 6l-4 4m-2 0-4 4a4 4 0 0 1-6-6l4-4',
  memText:'M4 6h16M4 12h16M4 18h10',
  memApp:'M3 4h18v16H3ZM3 9h18M7 6.5h.5',
  trSwap:'M3 8h17l-4-4M21 16H4l4 4'
});
Object.assign(trioSigns,{memory:['#95dcd0','#1f605d'],translate:['#f4bb88','#7b3922']});
Object.assign(trioMarks.lagoon,{
  memory:'<rect x="3" y="3" width="18" height="18" rx="6"/><path d="M8 3v10l4-2.7 4 2.7V3"/>',
  translate:'<path d="'+paths.translate+'"/>'
});
Object.assign(trioMarks.index,{
  memory:'<path d="M4 3h16v19l-8-5-8 5ZM8 8h8"/>',
  translate:'<path d="M2 5h12M8 2v3m4 0Q9 15 2 17m2-9q3 5 7 7m1 6 5-12 5 12m-8-4h6"/>'
});
Object.assign(trioMarks.ink,{
  memory:'<path d="M4 4q0-2 3-2h10q3 0 3 2v18l-8-4-8 4Z" fill-rule="evenodd"/><path d="M9 8h6" fill="none" stroke="var(--paper,#fff)" stroke-width="2"/>',
  translate:'<path fill="none" stroke="currentColor" stroke-width="2.7" d="'+paths.translate+'"/>'
});
