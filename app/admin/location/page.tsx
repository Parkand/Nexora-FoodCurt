import {redirect} from "next/navigation";
import {requireRole} from "@/server/workspace";

export default async function Page() {
  await requireRole(["manager"]);
  redirect("/settings");
}
