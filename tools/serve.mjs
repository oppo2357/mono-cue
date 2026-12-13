import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files=new Set([
  'index.html','desk/mark.svg','desk/panel.mjs','desk/trace.mjs','desk/panel.css',
  'lib/wave.mjs','lib/decision.mjs','lib/inspect.mjs','desk/fonts/IBMPlexSans-Bold.woff2',
  'desk/fonts/IBMPlexMono-Medium.woff2','desk/fonts/OFL.txt','samples/signal.wav',
  'samples/hollow.wav','evidence/results.json','pack/pin.json',
  'desk/smoke.html','desk/smoke.mjs',
]);
const types={html:'text/html; charset=utf-8',css:'text/css',mjs:'text/javascript',json:'application/json',
  wav:'audio/wav',svg:'image/svg+xml',woff2:'font/woff2',txt:'text/plain; charset=utf-8'};
const server=createServer(async (req,res)=>{
  const path=(req.url??'').split('?')[0];
  const file=path==='/'?'index.html':path.slice(1);
  if(!files.has(file)||!['GET','HEAD'].includes(req.method)){
    res.writeHead(404);res.end();return;
  }
  try{
    const bytes=await readFile(new URL('../'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)],'Cache-Control':'no-store'});
    res.end(req.method==='GET'?bytes:undefined);
  } catch {res.writeHead(500);res.end('Could not read that demo file.');}
});
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/'));
