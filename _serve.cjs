const http=require('http');
const fs=require('fs');
const path=require('path');
const root=process.cwd();
const types={
  '.html':'text/html; charset=utf-8',
  '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg',
  '.png':'image/png',
  '.webp':'image/webp',
  '.svg':'image/svg+xml',
  '.css':'text/css; charset=utf-8',
  '.js':'application/javascript; charset=utf-8'
};
const server=http.createServer((req,res)=>{
  let urlPath;
  try{urlPath=decodeURIComponent(req.url.split('?')[0]);}catch(e){urlPath='/';}
  if(urlPath==='/'||urlPath==='')urlPath='/index.html';
  const filePath=path.join(root,path.normalize(urlPath));
  if(!filePath.startsWith(root)){
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath,(err,data)=>{
    if(err){
      res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});
      res.end('Not found');
      return;
    }
    res.writeHead(200,{
      'Content-Type':types[path.extname(filePath).toLowerCase()]||'application/octet-stream',
      'Cache-Control':'no-cache'
    });
    res.end(data);
  });
});
server.listen(8080,'127.0.0.1',()=>console.log('SERVER READY http://127.0.0.1:8080'));