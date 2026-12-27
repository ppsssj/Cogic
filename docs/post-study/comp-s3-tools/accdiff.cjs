const fs=require("fs");
const edges=(d)=>{const m={};for(const f of fs.readdirSync(d).filter(f=>f.endsWith(".raw.json"))){const j=JSON.parse(fs.readFileSync(d+"/"+f,"utf8"));m[f]=(j.graph?.edges||[]).map(e=>[e.id,e.kind,e.source,e.target,e.label??null]);}return m;};
const a=edges("acc02-old"),b=edges("acc02-new");let same=0,diff=0,withSites=0;
for(const k of Object.keys(a)){const sa=JSON.stringify(a[k].map(x=>x.slice(0,5).map(v=>typeof v==="string"?v.replace(/C:[\/][^@>]*?acc02[\/]fixtures/g,"<fx>"):v))),sb=JSON.stringify(b[k].map(x=>x.slice(0,5).map(v=>typeof v==="string"?v.replace(/C:[\/][^@>]*?acc02[\/]fixtures/g,"<fx>"):v)));if(sa===sb)same++;else{diff++;console.log("DIFF",k);}}
for(const f of fs.readdirSync("acc02-new").filter(f=>f.endsWith(".raw.json"))){const j=JSON.parse(fs.readFileSync("acc02-new/"+f,"utf8"));withSites+=(j.graph?.edges||[]).filter(e=>e.sites?.length).length;}
console.log(JSON.stringify({cases:Object.keys(a).length,identicalEdgeSets:same,different:diff,newEdgesWithSites:withSites}));
