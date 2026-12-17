import {execFile} from "node:child_process";
import {promisify} from "node:util";

export function coverage({pages,docs,api,tables,widgets},errors){
  const metrics=[], gaps=[], stale=[], trace=[];
  function measure(title,items,valid,group){
    let done=0;
    for(const item of items){
      if(valid(item))done++;
      else gaps.push({title,group,key:item.route||item.name});
    }
    metrics.push({title,done,total:items.length});
  }
  const views=pages.filter(page=>!page.redirect);
  const lessons=new Set(docs.filter(doc=>doc.file.startsWith("help:")).map(doc=>doc.file.slice(5)));
  measure("شرح و نقش صفحه",pages,page=>page.guide.roles.length&&page.guide.summary&&page.guide.summary!=="نیازمند بررسی","pages");
  measure("سناریوی پذیرش",pages,page=>page.guide.test&&page.guide.test!=="تعیین نشده","pages");
  measure("آموزش کاربر",views.filter(page=>page.route!=="/help/[[...topic]]"),page=>lessons.has(page.route),"pages");
  measure("تصویر صفحه",views,page=>page.image,"pages");
  measure("مسیر دارای قرارداد",api,item=>item.summary&&item.methods.length&&item.actions.length,"api");
  const actions=api.flatMap(item=>item.actions);
  measure("ورودی، خروجی، مجوز و آزمون",actions,item=>item.access&&item.input&&item.result&&item.test,"api");
  measure("تعریف فارسی ستون",tables.flatMap(table=>table.fields.map(([key,meaning])=>({name:table.name,key,meaning}))),item=>item.meaning&&item.meaning!=="نیازمند تعریف","tables");
  for(const doc of docs){
    if(doc.file.startsWith("guide:")||doc.routes.includes("*"))continue;
    const changed=pages.filter(page=>doc.routes.includes(page.route)&&page.date>doc.date);
    if(changed.length)stale.push({file:doc.file,title:doc.title,date:doc.date,routes:changed.map(page=>page.route)});
  }
  for(const action of actions)if(!action.effects.length)trace.push({route:action.route,name:action.name});
  const controls=Object.values(widgets).flat();
  return {metrics,gaps,stale,trace,errors,controls:controls.length,untraced:controls.filter(row=>row[6]==="—").length};
}

const execute=promisify(execFile);
async function run(args){
  try{
    const {stdout}=await execute(process.execPath,args,{windowsHide:true,timeout:120000,maxBuffer:4000000});
    return {ok:true,stdout};
  }catch(error){
    return {ok:false,stdout:error.stdout??""};
  }
}
export async function verify(){
  const [tests,types]=await Promise.all([
    run(["--import","tsx","--test","--test-reporter=tap","tests/*.test.ts"]),
    run(["node_modules/typescript/bin/tsc","--noEmit","--incremental","false","--pretty","false"])
  ]);
  const count=label=>Number(tests.stdout.match(new RegExp("^# "+label+" (\\d+)","m"))?.[1]??0);
  const failures=[...tests.stdout.matchAll(/^not ok \d+ - (.+)$/gm)].map(match=>match[1]);
  const diagnostics=types.stdout.split(/\r?\n/).filter(line=>line.includes("error TS")).map(line=>line.split(": error ")[0]);
  return {at:Date.now(),tests:tests.ok&&count("tests")>0,pass:count("pass"),total:count("tests"),failed:count("fail"),failures,types:types.ok,diagnostics};
}
