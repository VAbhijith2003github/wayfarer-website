const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../public');
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.ttf':'font/ttf','.txt':'text/plain'};
const server=http.createServer((req,res)=>{
 const raw=new URL(req.url,'http://localhost').pathname;
 let file;try{file=path.resolve(root,'.'+decodeURIComponent(raw));}catch{res.writeHead(400).end();return}
 if(raw==='/')file=path.join(root,'index.html');
 if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403).end();return}
 if(raw.startsWith('/api/')){res.writeHead(503,{'Content-Type':'application/json'}).end(JSON.stringify({error:'Use the Firebase emulator or deployed Firebase Hosting for the authentication bridge.'}));return}
 fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end('Not found');return}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}).end(data)})
});
server.listen(Number(process.env.PORT)||5180,'127.0.0.1',()=>console.log('Local: http://localhost:'+server.address().port));
