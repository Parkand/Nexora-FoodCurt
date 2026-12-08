import Title from "@/components/shared/PageTitle";
import StallDirectory from "@/components/stalls/StallDirectory";
import { requireRole } from "@/server/workspace";
import { readRegistry } from "@/server/registry";
export default async function Page(){
  await requireRole(["manager"]);
  const registry=await readRegistry();
  return <><Title tag="STALL DIRECTORY" title="جایگاه‌ها و پرونده غرفه‌ها" description="ظرفیت مجموعه، بهره‌برداران فعلی و سابقه همکاری غرفه‌ها"/><StallDirectory {...registry}/></>;
}
