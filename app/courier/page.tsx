import ShiftForm from "@/components/courier/ShiftForm";
import { objects } from "@/server/db";
import type { Shift } from "@/server/delivery";
import Title from "@/components/shared/PageTitle";
import Form from "@/components/courier/CourierForm";
import { board } from "@/server/board";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const props = await board(["courier"], (await searchParams).code);
  return (
    <>
      <Title title="مأموریت‌های من" tag="COURIER DESK" />
      <ShiftForm
        initial={
          (await objects<Shift>("shift")).find(
            (shift) => shift.id === props.user.id,
          ) || null
        }
      />
      <Form {...props} />
    </>
  );
}
