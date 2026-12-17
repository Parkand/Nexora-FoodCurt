import { actor } from "@/server/session";
import { helpFor, helpAliases } from "@/domain/help";
import HelpCenter from "@/components/help/HelpCenter";
import { notFound } from "next/navigation";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

export const metadata={title:"راهنمای نکسورا"};
const bands:Record<string,[number,number]>={
  home:[21,87],cart:[22,65],login:[20,73],tracking:[21,69],kiosk:[15,65],"kiosk--cart":[17,65],
  "stall-menu":[23,93],"stall-pos":[21,80],"stall-pos--settings":[24,79],settings:[22,81],
  "settings--kiosk-preview":[20,91],"settings--report-permissions":[23,93],
  "settings--printing--designer":[22,94],finance:[23,91],statements:[22,63],
  "receipt-preview":[24,94],hygiene:[22,68],office:[22,74],reports:[23,78],
  "operations--history":[22,52],operations:[22,73],"operations--printing":[23,59],
  people:[22,44],"stall-people":[22,53],tasks:[23,58],kitchen:[22,41],courier:[22,45],
  "settings--printing":[22,42],admin:[22,64],stalls:[22,59],workspace:[22,69],profile:[21,30]
};
async function illustration(path:string){
  const name=path.slice(1).replaceAll("/","--")||"home";
  if(!bands[name])return;
  try{
    const input=await readFile(".data/docs-photos/"+name+".jpg");
    const image=sharp(input);
    const {width,height}=await image.metadata();
    const [start,end]=bands[name];
    const fragment=await image.extract({left:0,top:Math.floor(height*start/100),width,height:Math.floor(height*(end-start)/100)}).webp().toBuffer();
    return "data:image/webp;base64,"+fragment.toString("base64");
  }catch{return undefined}
}
export default async function Page({params}:{params:Promise<{topic?:string[]}>}){
  const {topic}=await params;
  const session=await actor(true);
  const cashier=!!session&&"posCashier" in session&&session.posCashier===true;
  const lessons=helpFor(session,cashier);
  const path=topic?.join("/")==="menu"?"/":"/"+(topic??[]).join("/");
  const selected=topic?lessons.find(item=>item.path===(helpAliases[path]??path)):undefined;
  if(topic&&!selected)notFound();
  return <HelpCenter key={selected?.path??"all"} lessons={lessons} selected={selected} photo={selected?await illustration(selected.path):undefined} manager={session?.role==="manager"} />;
}
