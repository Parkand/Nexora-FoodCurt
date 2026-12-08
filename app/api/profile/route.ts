import {actor} from "@/server/session";
import {db} from "@/server/db";
import {encodeImage} from "@/server/media";
import {insist} from "@/domain/rules";
export async function POST(request:Request){
 try {
 const user=await actor();if(!user)return Response.json({error:"ابتدا وارد شوید"},{status:401});
 const origin=request.headers.get("origin");insist(!origin||new URL(origin).host===request.headers.get("host"),"مبدأ نامعتبر");
 insist(Number(request.headers.get("content-length"))<=5500000,"فایل بیش از حد بزرگ است");
 const form=await request.formData(),name=String(form.get("name")||"").trim(),email=String(form.get("email")||"").trim(),bio=String(form.get("bio")||"").trim();
 insist(name.length>0&&name.length<=80&&bio.length<=500&&email.length<=180&&(!email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)),"نام، ایمیل یا توضیحات معتبر نیست");
 const patch:{name:string;email:string;bio:string;avatar?:string}={name,email,bio};
 const file=form.get("image");if(file instanceof File&&file.size)patch.avatar=await encodeImage(file);else if(form.has("remove"))patch.avatar="";
 await db.query("UPDATE accounts SET data=data || $1::jsonb WHERE id=$2",[JSON.stringify(patch),user.id]);return Response.json({ok:true});
 }catch(error){const message=error instanceof Error?error.message:"";return Response.json({error:/[آ-ی]/.test(message)?message:"ذخیره پروفایل انجام نشد"},{status:400})}
}
