import {text,multiVariableText,image,line,rectangle,ellipse,table,barcodes} from '@pdfme/schemas';
import face from './Vazirmatn-Regular.ttf';
export const font={Vazirmatn:{data:face,fallback:true}};
export const plugins={Text:text,'Variable text':multiVariableText,Image:image,Line:line,Rectangle:rectangle,Ellipse:ellipse,Table:table,'QR code':barcodes.qrcode,Code128:barcodes.code128};
