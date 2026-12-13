export type LetterContent={subject:string;heading:string;body:string;footer:string;category:string;priority:"normal"|"urgent";kind:"letter"|"request"};
export type Addressee={id:string;name:string};
export type OfficeLetter=LetterContent&{id:string;owner:Addressee;recipients:(Addressee&{seen?:string;reply?:string;repliedAt?:string})[];state:"draft"|"sent";updated:string;sent?:string;number?:string;version:number};
export type OfficeTemplate=LetterContent&{id:string;title:string;updated:string;version:number};
export const emptyContent:LetterContent={subject:"",heading:"مدیریت فودکورت نکسورا",body:"",footer:"دبیرخانه فودکورت نکسورا",category:"عمومی",priority:"normal",kind:"letter"};
export const staffRoles=["manager","operations","finance","stall","courier","service"] as const;
