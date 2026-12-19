import fs from 'node:fs';
const worker=fs.readFileSync('worker/index.js','utf8');
const end=worker.indexOf('\n');
const assets=JSON.parse(worker.slice('const assets='.length,end-1));
for (const [url,file] of [['/','index.html'],['/app.js','app.js'],['/style.css','style.css']]) {
  assets[url][0]=fs.readFileSync('ui/'+file,'utf8');
}
fs.writeFileSync('dist/server/index.js','const assets='+JSON.stringify(assets)+';'+worker.slice(end));
