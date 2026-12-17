import ts from "typescript";
import {readFileSync} from "node:fs";
const read=file=>readFileSync(file,"utf8");
const loc=(tree,node)=>tree.fileName+":"+(tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1);
const short=value=>value.replace(/\s+/g," ").trim().slice(0,165);
const parse=file=>ts.createSourceFile(file,read(file),ts.ScriptTarget.Latest,true);
export function controls(file){
 const tree=parse(file),rows=[];
 const bodies=new Map();
 function register(node){
  if(ts.isFunctionDeclaration(node)&&node.name)bodies.set(node.name.text,node);
  if(ts.isVariableDeclaration(node)&&node.initializer&&ts.isArrowFunction(node.initializer))bodies.set(node.name.getText(tree),node.initializer);
  ts.forEachChild(node,register);
 }
 register(tree);
 function trace(text,seen=new Set()){
  const calls=[];
  for(const match of text.matchAll(/\b(post|api|fetch)\s*(?:<[^;]{0,140}?>)?\s*\(\s*([^,\n]{1,100})/g)){
   calls.push(match[1]+": "+match[2].split(")")[0]);
  }
  for(const name of text.match(/[A-Za-z_$][\w$]*/g)??[]){
   if(!bodies.has(name)||seen.has(name)||seen.size>=8)continue;
   seen.add(name);
   const target=bodies.get(name);
   calls.push(name+" · "+loc(tree,target),...trace(target.getText(tree),seen));
  }
  return [...new Set(calls)];
 }
 function visit(node){
  if(ts.isJsxElement(node)||ts.isJsxSelfClosingElement(node)){
   const open=node.openingElement??node, tag=open.tagName.getText(tree);
   const attrs=Object.fromEntries(open.attributes.properties.filter(prop=>prop.name).map(prop=>[prop.name.getText(tree),prop.initializer?.getText(tree)??"true"]));
   if(["button","form","input","select","textarea","Link","a","summary"].includes(tag)||attrs.onClick||attrs.onSubmit){
    const contents=node.children?.filter(child=>ts.isJsxText(child)||ts.isJsxExpression(child)).map(child=>child.getText(tree)).join(" ");
    const label=attrs["aria-label"]||attrs.title||short(contents||"")||attrs.placeholder||attrs.name||attrs.id||attrs.type||tag;
    const handler=attrs.onClick||attrs.onSubmit||attrs.action||attrs.formAction||attrs.href||attrs.onChange||attrs.value||attrs.name||"";
    const constraints=["type","required","disabled","min","max","maxLength","pattern","readOnly"].filter(name=>attrs[name]).map(name=>name+"="+short(attrs[name])).join(" ");
    let form=node.parent;
    while(form&&!ts.isSourceFile(form)&&!(ts.isJsxElement(form)&&form.openingElement.tagName.getText(tree)==="form"))form=form.parent;
    const submit=form&&ts.isJsxElement(form)?form.openingElement.getText(tree):"";
    const evidence=trace(handler||submit);
    const submitButton=tag==="button"&&submit&&!/button|reset/.test(attrs.type??"");
    const purpose=attrs.href?"رفتن به "+attrs.href:tag==="form"?"ارسال فرم":tag==="select"?"انتخاب گزینه":tag==="input"&&/checkbox|radio/.test(attrs.type)?"تغییر انتخاب":tag==="input"||tag==="textarea"?"ورود یا تغییر مقدار":tag==="summary"?"باز و بسته کردن جزئیات":submitButton?"ارسال فرم والد":attrs.onClick?"اجرای "+short(attrs.onClick):"کنترل وابسته به والد";
    const condition=attrs.disabled?"غیرفعال وقتی "+short(attrs.disabled):attrs.required?"مقدار الزامی است":"";
    const scenario=[condition,short(purpose)+" · "+short(label),submitButton||tag==="form"?"ورودی معتبر و رد داده نامعتبر را مقایسه کنید":attrs.href?"مقصد و امکان بازگشت را بررسی کنید":"اثر را در وضعیت صفحه و پس از بازخوانی مقایسه کنید"].filter(Boolean).join("؛ ");
    rows.push([tag,short(label),purpose,short(handler||submit)||"کنترل در عنصر والد",constraints,loc(tree,node),evidence.join(" · ")||"—",scenario]);
   }
  }
  ts.forEachChild(node,visit);
 }
 visit(tree);
 return rows;
}
export function sqlReferences(file,names){
 const tree=parse(file),rows=[];
 function visit(node){
  if(ts.isCallExpression(node)){
   const fn=node.expression.getText(tree).split(".").at(-1);
   let tables=[];
   if(fn==="query")tables=names.filter(name=>new RegExp("\\b"+name+"\\b","i").test(node.arguments[0]?.getText(tree)??""));
   if(["objects","put","event"].includes(fn))tables=[fn==="event"?"events":"objects"];
   if(tables.length){
    let parent=node.parent;
    while(parent&&!ts.isFunctionDeclaration(parent))parent=parent.parent;
    const mode=fn==="query"?node.arguments[0].getText(tree).match(/\b(INSERT|UPDATE|DELETE|SELECT)\b/i)?.[0]:fn;
    const expression=node.arguments[0]?.getText(tree)??"";
    const fields=fn==="query"?expression.replace(/\s+/g," ").trim():fn==="event"?"kind, entity, version, data":fn==="put"?"kind, id, data":"kind → data";
    rows.push([parent?.name?.text??"—",mode??fn,tables.join(", "),loc(tree,node),fields]);
   }
  }
  ts.forEachChild(node,visit);
 }
 visit(tree);
 return rows;
}
export function models(files){
 return files.flatMap(file=>{
  const tree=parse(file);
  return tree.statements.filter(node=>ts.isInterfaceDeclaration(node)||ts.isTypeAliasDeclaration(node)&&/[{]/.test(node.getText(tree))).map(node=>({
   name:node.name.text,file:loc(tree,node),sql:node.getText(tree).replace(/^export /,"")
  }));
 });
}
export function modelFields(files){
 const program=ts.createProgram(files,{target:ts.ScriptTarget.ES2022,types:[],lib:["lib.es5.d.ts"],strictNullChecks:true,noResolve:true});
 const checker=program.getTypeChecker();
 const result=new Map();
 function expand(type,path,rows,seen){
  const actual=checker.getNonNullableType(type);
  if(seen.has(actual)||seen.size>9)return;
  const next=new Set(seen).add(actual);
  if(checker.isArrayType(actual)){
   const element=checker.getIndexTypeOfType(actual,ts.IndexKind.Number);
   if(element)expand(element,path+"[]",rows,next);
   return;
  }
  if(actual.isUnion()){
   for(const variant of actual.types)expand(variant,path,rows,next);
   return;
  }
  if(!(actual.flags & (ts.TypeFlags.Object|ts.TypeFlags.Intersection)))return;
  for(const prop of checker.getPropertiesOfType(actual)){
   const declaration=prop.valueDeclaration??prop.declarations?.[0];
   if(!declaration||declaration.getSourceFile().isDeclarationFile||!ts.isPropertySignature(declaration))continue;
   const field=checker.getTypeOfSymbolAtLocation(prop,declaration);
   const key=path?path+"."+prop.name:prop.name;
   rows.push([key,checker.typeToString(field,declaration,ts.TypeFormatFlags.NoTruncation),prop.flags&ts.SymbolFlags.Optional?"اختیاری":"الزامی",loc(declaration.getSourceFile(),declaration)]);
   expand(field,key,rows,next);
  }
 }
 for(const file of files){
  const tree=program.getSourceFile(file);
  for(const node of tree.statements){
   if(!ts.isTypeAliasDeclaration(node)&&!ts.isInterfaceDeclaration(node))continue;
   const rows=[];
   expand(checker.getTypeAtLocation(node),"",rows,new Set());
   result.set(loc(tree,node),rows);
  }
 }
 return result;
}
export function endpoint(file){
 const tree=parse(file),source=tree.text;
 const methods=[],fields=new Set(),statuses=new Set(),branches=[],results=new Set();
 function visit(node){
  if(ts.isFunctionDeclaration(node)&&/^(GET|POST|PATCH|DELETE|PUT)$/.test(node.name?.text))methods.push(node.name.text);
  if(ts.isPropertyAccessExpression(node)&&/^(body|input|payload|params|data)$/.test(node.expression.getText(tree)))fields.add(node.getText(tree));
  if(ts.isCallExpression(node)&&/\.get$/.test(node.expression.getText(tree))&&node.arguments[0]&&ts.isStringLiteral(node.arguments[0]))fields.add(node.expression.getText(tree).split(".").slice(-2)[0]+":"+node.arguments[0].text);
  if(ts.isPropertyAssignment(node)&&node.name.getText(tree)==="status")statuses.add(short(node.initializer.getText(tree)));
  if(ts.isReturnStatement(node)&&node.expression)results.add(short(node.expression.getText(tree)));
  if(ts.isCaseClause(node)||ts.isIfStatement(node)&&/(action|operation|kind|\.type)\s*===/.test(node.expression.getText(tree))){
    const branch=ts.isCaseClause(node)?node.statements.map(statement=>statement.getText(tree)).join(" "):node.thenStatement.getText(tree);
    branches.push([node.expression.getText(tree),short(branch),loc(tree,node)]);
  }
  ts.forEachChild(node,visit);
 }
 visit(tree);
 return {file,route:file.slice(3,-9),methods,fields:[...fields],statuses:[...statuses],branches,results:[...results],guards:source.split("\n").flatMap((line,index)=>/requireRole|actor\(|\.role\b|origin\b|[Aa]llowed\(|[Vv]erify\(|session\(|signed\(/.test(line)?[short(line)+" · "+(index+1)]:[])};
}
