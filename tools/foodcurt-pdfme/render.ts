import { generate } from '@pdfme/generator';
import type { Template } from '@pdfme/common';
import { fields as orderFields } from '../../domain/pdf-print';
import { font,plugins } from './plugins';
export async function render(template:Template,fields:Record<string,string>){
  template=structuredClone(template);
  const inputs:Record<string,string>=Object.create(null);
  for(const page of template.schemas)for(const s of page){
    if(Object.hasOwn(orderFields,s.name)){
      s.readOnly=false;
      inputs[s.name]=Object.hasOwn(fields,s.name)?fields[s.name]:'';
    }else{
      inputs[s.name]=String(s.content??'');
    }
  }
  return generate({template,inputs:[inputs],plugins,options:{font}});
}
