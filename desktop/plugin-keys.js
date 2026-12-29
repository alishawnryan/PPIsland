for(const id of Object.keys(keyLabels)){
  if(id==='settings')continue;
  if(id==='screenshot'? !['share','translate','memory'].some(ppHas):!ppHas(id))delete keyLabels[id];
}
