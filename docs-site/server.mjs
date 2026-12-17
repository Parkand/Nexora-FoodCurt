import { createServer } from "node:http";
import { readFileSync, readdirSync, statSync, watch } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { posix } from "node:path";
import ts from "typescript";
import { archive, describe } from "./history.mjs";

process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const read = file => readFileSync(file,"utf8");
const list = dir => readdirSync(dir,{recursive:true}).map(name=>dir+"/"+name.replaceAll("\\","/"));
const digest = content => createHash("sha256").update(content).digest("hex").slice(0,12);
function catalog(){
  const titles = JSON.parse(read("docs-site/pages.json"));
  const links = JSON.parse(read("docs-site/links.json"));
  const files = new Set(["app","components","server","domain"].flatMap(list).filter(file=>/\.(tsx?|css|jsx?)$/.test(file)));
  const graph = new Map();
  function scan(file, seen){
    if(seen.has(file)) return;
    seen.add(file);
    if(!graph.has(file)){
      const source = read(file);
      const imports = ts.preProcessFile(source,true,true).importedFiles.flatMap(({fileName})=>{
        if(!/^(@\/|\.)/.test(fileName)) return [];
        const base = fileName.startsWith("@/") ? fileName.slice(2) : posix.join(posix.dirname(file),fileName);
        return ["",".ts",".tsx",".js",".jsx","/index.ts","/index.tsx"].map(ext=>base+ext).filter(path=>files.has(path));
      });
      graph.set(file,{imports,hash:digest(source),date:statSync(file).mtimeMs});
    }
    for(const child of graph.get(file).imports) scan(child,seen);
  }
  const docs = list("docs").filter(file=>file.endsWith(".md")).map(file=>{
    const body = read(file);
    const routes = body.match(/^<!-- pages: (.+?) -->/m)?.[1].split(/\s+/) ?? links[file] ?? [];
    return {file,title:body.match(/^# (.+)/m)?.[1]??file,body:body.replace(/^<!-- pages: .* -->/m,""),routes,date:statSync(file).mtimeMs};
  });
  const pages = [...files].filter(file=>/\/page\.(tsx|jsx)$/.test(file)).map(file=>{
    const route = file.replace(/^app/,"").replace(/\/page\.\w+$/,"").replace(/\/\([^)]+\)/g,"") || "/";
    const seen = new Set();
    scan(file,seen);
    const direct = graph.get(file).imports;
    const deps = [...seen].sort();
    return {file,route,title:titles[route]??route,direct,count:deps.length-1,
      date:Math.max(...deps.map(path=>graph.get(path).date)),
      hash:digest(deps.map(path=>path+graph.get(path).hash).join("\n"))};
  });
  const tables = list("db").filter(file=>file.endsWith(".sql")).flatMap(file=>{
    const sql = read(file);
    return [...sql.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)\s*\(([\s\S]*?)\);/gi)].map(match=>({
      name:match[1],source:file+":"+sql.slice(0,match.index).split("\n").length,sql:match[0]
    }));
  });
  for(const doc of docs) doc.history=archive(doc);
  for(const page of pages) page.history=describe(page,read(page.file),()=>{cache=undefined});
  return JSON.stringify({pages,docs,tables});
}
const assets = {"/":["docs-site/index.html","text/html; charset=utf-8"],"/font":["node_modules/@fontsource/vazirmatn/files/vazirmatn-arabic-400-normal.woff2","font/woff2"]};
let cache;
let timer;
function rebuild(){
  cache=undefined;
  try{cache=catalog()}catch(error){console.error(error.message)}
}
for(const dir of ["app","components","server","domain","db","docs","docs-site"])
  watch(dir,{recursive:true},()=>{
    clearTimeout(timer);
    timer=setTimeout(rebuild,450);
  });
rebuild();
createServer((req,res)=>{
  res.setHeader("Cache-Control","no-store");
  if(req.headers.host!=="127.0.0.1:4310" || req.method!=="GET") return res.writeHead(403).end();
  try{
    if(req.url==="/catalog"){
      cache ??= catalog();
      return res.writeHead(200,{"Content-Type":"application/json"}).end(cache);
    }
    if(!Object.hasOwn(assets,req.url)) return res.writeHead(404).end();
    const [file,type]=assets[req.url];
    const body=readFileSync(file);
    res.writeHead(200,{"Content-Type":type}).end(body);
  }catch(error){console.error(error.message);res.writeHead(500).end()}
}).listen(4310,"127.0.0.1",()=>console.log("http://127.0.0.1:4310"));
