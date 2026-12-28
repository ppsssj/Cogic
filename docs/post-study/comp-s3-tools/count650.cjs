const fs=require("fs"),path=require("path");const mod=require("C:/dev/Cogic/out/analyzer/analyze.js");
function listTs(dir,out=[]){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory()){if(!/node_modules|\.git|dist/.test(e.name))listTs(p,out)}else if(/\.tsx?$/.test(e.name)&&!/\.d\.ts$/.test(e.name))out.push(p)}return out}
const root=process.argv[2],rel=process.argv[3];const files=listTs(root);const active=path.join(root,rel);
for(const depth of [1,2,3,4,5]){const r=mod.analyzeWithWorkspace({active:{code:fs.readFileSync(active,"utf8"),fileName:active,languageId:"typescript"},workspaceRoot:root,filePaths:files,cacheEnabled:false,depth,maxDepth:depth});const k={};for(const n of r.graph.nodes)k[n.kind]=(k[n.kind]??0)+1;console.log(JSON.stringify({depth,nodes:r.graph.nodes.length,edges:r.graph.edges.length,kinds:k}))}
console.log("files in project",files.length)
