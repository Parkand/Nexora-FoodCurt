import {put,type Conn} from "./db";
export async function notify(client:Conn,recipient:string,message:string,href:string){
 const result=await client.query("INSERT INTO notices(recipient,message) VALUES($1,$2) RETURNING id",[recipient,message]);
 await put(client,"notice-link",String(result.rows[0].id),{href});
}
