import { type Conn } from "./db";
export async function notify(client:Pick<Conn,"query">,recipient:string,message:string,href:string){
 await client.query("INSERT INTO notices(recipient,message,href) VALUES($1,$2,$3)",[recipient,message,href]);
}
