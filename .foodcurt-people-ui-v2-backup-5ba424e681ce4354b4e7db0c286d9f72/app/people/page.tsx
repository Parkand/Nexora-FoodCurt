import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/workspace";
import { changePerson, listPeople } from "@/server/people";
import type { PersonState } from "@/domain/people";
import PeopleList from "./PeopleList";

async function save(_: PersonState, form: FormData): Promise<PersonState> {
  "use server";
  const manager = await requireRole(["manager"]);
  let message: string;
  try {
    message = await changePerson(manager, form);
  } catch (error) {
    // Database errors can contain internal details; show only domain errors.
    if (error instanceof Error && !("code" in error))
      return { ok: false, message: error.message };
    return { ok: false, message: "ذخیره انجام نشد. دوباره تلاش کن." };
  }
  revalidatePath("/people");
  revalidatePath("/settings");
  return { ok: true, message };
}

export default async function PeoplePage() {
  const manager = await requireRole(["manager"]);
  return <main className="wrap">
    <h1>لیست اشخاص</h1>
    <p>کد شخص همان شمارهٔ ورود است. همکار پس از دریافت کد تأیید باید پروفایلش را تکمیل کند.</p>
    <PeopleList people={await listPeople(manager)} save={save} />
  </main>;
}
