import { createServer } from "node:http";
import { readFileSync, readdirSync, statSync, watch } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { posix } from "node:path";
import ts from "typescript";
import { archive, describe } from "./history.mjs";
import { controls, endpoint, models, modelFields, sqlReferences } from "./extract.mjs";
import { dictionary, relations } from "./dictionary.mjs";
import { existsSync } from "node:fs";
import { coverage, verify } from "./health.mjs";

process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const read = file => readFileSync(file,"utf8");
const list = dir => readdirSync(dir,{recursive:true}).map(name=>dir+"/"+name.replaceAll("\\","/"));
const digest = content => createHash("sha256").update(content).digest("hex").slice(0,12);
function catalog(){
  const rows=name=>read("docs-site/"+name+".txt").trim().split(/\r?\n/).map(line=>line.split("|"));
  const guides=new Map(rows("guides").map(([route,roles,tables,summary,test,services])=>[route,{roles:roles.split(" "),tables:tables.split(" "),summary,test,services:services.split(" ")}]));
  const contracts=new Map(rows("api").map(([path,title,summary,routes])=>["/api/"+path,{title,summary,routes:routes.split(" ")}]));
  const widgets=new Map();
  const operations=rows("operations").map(([path,name,access,input,result,test,service,paths])=>({
    route:"/api/"+path,name,access,input,result,test,source:service==="@"?"app/api/"+path+"/route.ts":"server/"+service+".ts",routes:paths.split(" ")
  }));
  const titles = JSON.parse(read("docs-site/pages.json"));
  const lessons=JSON.parse(read("domain/help-lessons.json"));
  const helpRoute="/help/[[...topic]]";
  titles[helpRoute]="مرکز راهنمای کاربران";
  guides.set(helpRoute,{roles:["guest","all","cashier"],tables:["accounts","sessions"],summary:"آموزش‌ها بر پایه نقش و موضوع انتخاب می‌شوند.",test:"جست‌وجو و پیوند برگشت را کنترل کنید؛ کاربر مهمان نباید آموزش مدیریت را ببیند.",services:["session"]});
  const links = JSON.parse(read("docs-site/links.json"));
  const files = new Set(["app","components","server","domain"].flatMap(list).filter(file=>/\.(tsx?|css|jsx?)$/.test(file)));
  const graph = new Map();
  const api=[...files].filter(file=>file.startsWith("app/api/")&&file.endsWith("/route.ts")).map(file=>{
    const item=endpoint(file);
    const actions=operations.filter(operation=>operation.route===item.route);
    const contract=contracts.get(item.route);
    return {...item,title:item.route,...contract,actions,routes:[...new Set([...(contract?.routes??[]),...actions.flatMap(action=>action.routes)])]};
  });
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
    const guide=guides.get(route)??{roles:[],tables:[],services:[],summary:"نیازمند بررسی",test:"تعیین نشده"};
    for(const name of guide.services)if(files.has("server/"+name+".ts"))scan("server/"+name+".ts",seen);
    for(const item of api)if(item.routes.includes(route))scan(item.file,seen);
    const photo=(route.slice(1).replaceAll("/","--")||"home")+".jpg";
    const photoFile=route===helpRoute?".data/help-center.jpg":".data/docs-photos/"+photo;
    const image=existsSync(photoFile)?(route===helpRoute?"/photos/help-center.jpg":"/photos/"+photo):null;
    if(image)assets[image]=[photoFile,"image/jpeg"];
    const refs=[...seen].filter(path=>path.endsWith(".tsx"));
    for(const ref of refs)if(!widgets.has(ref))widgets.set(ref,controls(ref));
    const deps = [...seen].sort();
    return {file,route,title:titles[route]??route,direct,count:deps.length-1,guide,image,refs,redirect:guide.roles.includes("redirect")||route==="/admin/location",
      date:Math.max(...deps.map(path=>graph.get(path).date)),
      hash:digest(deps.map(path=>path+graph.get(path).hash).join("\n")+JSON.stringify(guide))};
  });
  const tables = list("db").filter(file=>file.endsWith(".sql")).flatMap(file=>{
    const sql = read(file);
    return [...sql.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(\w+)\s*\(([\s\S]*?)\);/gi)].map(match=>({
      name:match[1],source:file+":"+sql.slice(0,match.index).split("\n").length,sql:match[0]
    }));
  });
  for(const table of tables)dictionary(table,read(table.source.split(":")[0]));
  const evidence=Object.fromEntries([...files].filter(file=>/^(server\/.*\.ts|app\/.*(page\.tsx|route\.ts))$/.test(file)).map(file=>[file,sqlReferences(file,tables.map(table=>table.name))]));
  const handlers={
    orders:"list",formula:"saveFormula",ledger:"entry",office:"officeAction",task:"taskAction",
    gateway:"beginPayment",shift:"courierUpdate",routes:"suggestions",command:"change",
    "customer-addresses":"customerAddresses","switch-test":"switchTestAccount","test-options":"availableAccounts",
    pair:"pairDevice",quote:"deliveryQuoteWithAddress","delivery-quote":"deliveryQuoteWithAddress"
  };
  for(const endpoint of api){
    for(const action of endpoint.actions){
      const name=action.name.split(":")[0];
      let handler=handlers[name]??name;
      if(endpoint.route==="/api/stall-pos"){
        const branch=endpoint.branches.find(([label])=>label.replace(/["']/g,"")===name);
        handler=branch?.[1].match(/await\s+(\w+)\(/)?.[1]??name;
      }
      if(endpoint.route==="/api/health")handler=name==="GET"?"readHealthImage":"healthMutation";
      if(endpoint.route==="/api/office-letters")handler=name==="GET"?"officeImage":"officeAction";
      if(endpoint.route==="/api/site-print")handler="queuePrint";
      const functions=new Set([handler]);
      if(handler==="settle")functions.add("calculate");
      if(["reviewPosSession","closePosSession"].includes(handler))functions.add("settlementFor");
      action.effects=(evidence[action.source]??[]).filter(([fn])=>functions.has(fn))
        .map(([fn,mode,tables,ref])=>fn+" · "+mode+" "+tables+" · "+ref);
    }
  }
  const modelFiles=[...files].filter(file=>/^(domain|server)\/.+\.ts$/.test(file));
  const fields=modelFields(modelFiles);
  const types=models(modelFiles).map(type=>({...type,fields:fields.get(type.file)??[]}));
  for(const page of pages){
    const {guide,route,title}=page;
    const lesson=lessons.find(item=>item.path===route);
    if(lesson){
      const content=[lesson.title,...lesson.steps,lesson.example,lesson.question,lesson.answer].join("\n");
      docs.push({file:"help:"+route,title:"آموزش کاربر: "+lesson.title,body:content,routes:[route,helpRoute],date:statSync("domain/help-lessons.json").mtimeMs});
      page.hash=digest(page.hash+content);
    }
    const body=["# "+title,"## کاربرد و قاعده",guide.summary,"## نقش و محدوده",guide.roles.join(" · "),"## داده‌های مرتبط",guide.tables.join(" · "),"## مسیرهای مرتبط",...api.filter(item=>item.routes.includes(route)).map(item=>item.route+" — "+item.title),"## سناریوی پذیرش پیشنهادی",guide.test,"## مرجع",page.file,...guide.services.map(name=>"server/"+name+".ts")].join("\n");
    const actions=operations.filter(action=>action.routes.includes(route));
    const steps=lesson?["## مراحل کار",...lesson.steps,lesson.example,lesson.question,lesson.answer]:[];
    const records=actions.flatMap(action=>["## "+action.route+" · "+action.name,action.access+" — "+action.input+" ← "+action.result,"آزمون: "+action.test+" · "+action.source]);
    page.hash=digest(page.hash+JSON.stringify(actions));
    docs.push({file:"guide:"+route,title:"راهنمای "+title,body:[body,...steps,...records].join("\n"),routes:[route],date:statSync("docs-site/guides.txt").mtimeMs});
  }
  for(const doc of docs) doc.history=archive(doc);
  for(const page of pages) page.history=describe(page,read(page.file),()=>{cache=undefined});
  return JSON.stringify({pages,docs,tables,types,api,relations,evidence,widgets:Object.fromEntries(widgets),maps:[{name:"access",title:"ماتریس دسترسی"},{name:"erd",title:"ارتباط جداول"},{name:"flows",title:"گردش کار"},{name:"tests",title:"سناریوهای پذیرش"}]});
}
const assets = {"/":["docs-site/index.html","text/html; charset=utf-8"],"/font":["node_modules/@fontsource/vazirmatn/files/vazirmatn-arabic-400-normal.woff2","font/woff2"]};
let cache;
assets["/install"]=["docs-site/install.html","text/html; charset=utf-8"];
assets["/views.js"]=["docs-site/views.js","text/javascript; charset=utf-8"];
let timer, running=false, pending=false, result;
function publish(snapshot){
  snapshot.health=[{name:"overview",title:"سلامت مستندات",...coverage(snapshot,validate(snapshot)),result,running}];
  cache=JSON.stringify(snapshot);
}
async function checkTests(){
  if(running){pending=true;return}
  running=true;
  do{
    pending=false;
    result=await verify();
  }while(pending);
  running=false;
  if(cache){
    const snapshot=JSON.parse(cache);
    Object.assign(snapshot.health[0],{result,running});
    cache=JSON.stringify(snapshot);
  }
}
function rebuild(){
  cache=undefined;
  try{publish(JSON.parse(catalog()))}catch(error){console.error(error.message)}
}
function validate({pages,docs,tables,api,types}){
  const errors=[];
  for(const page of pages){
    if(!page.guide.roles.length||!docs.some(doc=>doc.file==="guide:"+page.route))errors.push(page.route);
    for(const table of page.guide.tables)if(!tables.some(item=>item.name===table))errors.push(table);
  }
  const actions=api.flatMap(endpoint=>endpoint.actions);
  for(const endpoint of api){
    if(!endpoint.methods.length||!endpoint.summary||!endpoint.actions.length)errors.push(endpoint.file);
    for(const action of endpoint.actions)if(!existsSync(action.source)||!action.test||!action.access||!action.input||!action.result)errors.push(action.name+" "+action.source);
    if(["/api/stall-pos","/api/[action]"].includes(endpoint.route)){
      for(const [condition] of endpoint.branches){
        const name=condition.match(/^(?:action\s*===\s*)?["']([\w-]+)["']$/)?.[1];
        if(name&&!endpoint.actions.some(action=>action.name===name))errors.push(endpoint.route+" "+name);
      }
    }
  }
  for(const line of read("docs-site/operations.txt").trim().split(/\r?\n/))if(!api.some(endpoint=>endpoint.route==="/api/"+line.split("|")[0]))errors.push(line);
  for(const [name,path] of [["Order","tickets[].lines[].qty"],["Statement","rows[].detail[].share"],["PosReceipt","lines[].qty"]]){
    if(!types.find(type=>type.name===name)?.fields.some(row=>row[0]===path))errors.push(name+"."+path);
  }
  for(const item of [...api,...docs])for(const route of item.routes)if(route!=="*"&&!pages.some(page=>page.route===route))errors.push(route);
  const columns=tables.flatMap(table=>table.fields);
  for(const column of columns)if(column[1]==="نیازمند تعریف")errors.push(column[0]);
  return errors;
}
if(process.argv.includes("--check")){
  const snapshot=JSON.parse(catalog());
  const {pages,docs,tables,api,types,widgets}=snapshot;
  const errors=validate(snapshot);
  const health=coverage(snapshot,errors);
  const columns=tables.flatMap(table=>table.fields);
  console.log({operations:api.flatMap(item=>item.actions).length,modelPaths:types.reduce((sum,type)=>sum+type.fields.length,0),metrics:health.metrics,stale:health.stale.length,gaps:health.gaps.length});
  console.log({pages:pages.length,docs:docs.length,tables:tables.length,columns:columns.length,api:api.length,types:types.length,controls:Object.values(widgets).flat().length,images:pages.filter(page=>page.image).length,errors});
  process.exit(errors.length?1:0);
}
let needsTests=false;
for(const dir of ["app","components","server","domain","db","docs","docs-site","tests",".data"].filter(dir=>existsSync(dir)))
  watch(dir,{recursive:true},(_,file)=>{
    if(dir===".data"&&!/^(docs-photos|help-center\.jpg)/.test(file??""))return;
    needsTests ||= !["docs",".data"].includes(dir);
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if(needsTests)void checkTests();
      needsTests=false;
      rebuild();
    },800);
  });
void checkTests();
rebuild();
createServer((req,res)=>{
  res.setHeader("Cache-Control","no-store");
  if(req.headers.host!=="127.0.0.1:4310" || req.method!=="GET") return res.writeHead(403).end();
  try{
    if(req.url==="/catalog"){
      if(!cache)publish(JSON.parse(catalog()));
      return res.writeHead(200,{"Content-Type":"application/json"}).end(cache);
    }
    if(!Object.hasOwn(assets,req.url)) return res.writeHead(404).end();
    const [file,type]=assets[req.url];
    const body=readFileSync(file);
    res.writeHead(200,{"Content-Type":type}).end(body);
  }catch(error){console.error(error.message);res.writeHead(500).end()}
}).listen(4310,"127.0.0.1",()=>console.log("http://127.0.0.1:4310"));
