import Title from "@/components/shared/PageTitle";
import Form from "@/components/kitchen/KitchenForm";
import { board } from "@/server/board";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const props = await board(["stall"], (await searchParams).code);
  return (
    <>
      <Title title="صف فاکتور غرفه" tag="KITCHEN TICKETS" />
      <Form {...props} />
    </>
  );
}
