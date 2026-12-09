import {requireRole} from "@/server/workspace";
import Preview from "./Preview";
export const dynamic = "force-dynamic";
export default async function Page() {
  await requireRole(["manager"]);
  return <Preview />;
}
