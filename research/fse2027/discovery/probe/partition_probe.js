const path=require('path'),fs=require('fs');
const root='C:/dev/p13/p18e-wt';
const A=require(root+'/out/analyzer');
const P=require(root+'/out/shared/semanticProjection');
function walk(d,o=[]){for(const e of fs.readdirSync(d,{withFileTypes:true})){if(['node_modules','out','dist','.git'].includes(e.name))continue;const p=path.join(d,e.name);if(e.isDirectory())walk(p,o);else if(/\.(ts|tsx)$/.test(e.name)&&!/\.d\.ts$/.test(e.name))o.push(p.replace(/\\/g,'/'));}return o;}
const corpora=[['cogic-src',root+'/src',root],['cogic-webview',root+'/webview-ui/src',root+'/webview-ui'],['demo-workspace',root+'/docs/demo-workspace',root+'/docs/demo-workspace']];
for(const [name,dir,wr] of corpora){
  const files=walk(dir); if(!files.length){console.log(name,'no files');continue;}
  // pick the largest file as active
  files.sort((a,b)=>fs.statSync(b).size-fs.statSync(a).size);
  const act=files[0];
  let res;
  try{res=A.analyzeWorkspaceActive({active:{code:fs.readFileSync(act,'utf8'),fileName:act,languageId:'typescript'},workspaceRoot:wr,filePaths:files,cacheEnabled:false});}catch(e){console.log(name,'analyze failed',e.message);continue;}
  const g=res.graph||res;
  const nodes=g.nodes||[],edges=g.edges||[];
  const fileIds=[...new Set(nodes.map(n=>n.file).filter(Boolean))];
  const kinds={};for(const e of edges)kinds[e.kind]=(kinds[e.kind]||0)+1;
  const states=[];
  const norm=wr.replace(/\\/g,'/');
  states.push(['structure',new Set(),new Set()]);
  states.push(['file-level',P.fileLevelCollapsedFiles(fileIds,new Set()),new Set()]);
  for(const lvl of ['folder','file','symbol','detail']){try{const s=P.levelGroupState(lvl,fileIds,{files:new Set(),folders:new Set()},{files:new Set(),folders:new Set()},norm);states.push(['level:'+lvl,s.files,s.folders]);}catch(e){states.push(['level:'+lvl+' ERR '+e.message,new Set(),new Set()]);}}
  const out=[];
  for(const [sn,f,d] of states){const p=P.projectEdges(g,f,d,norm);const v=P.checkEdgePartition(g,p);const k=P.checkDrawnEdgeKinds(g,p.drawn);out.push(`${sn}: drawn=${p.drawn.length} internal=${p.internal.length} excluded=${p.excluded.length} partitionViolations=${v.length} kindViolations=${k.length}`);}
  console.log(`## ${name}: files=${files.length} nodes=${nodes.length} edges=${edges.length} kinds=${JSON.stringify(kinds)}`);console.log(out.join('\n'));
}
