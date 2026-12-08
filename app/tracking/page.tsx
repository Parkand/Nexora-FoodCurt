import Title from "@/components/shared/PageTitle";
import Form from "@/components/tracking/TrackingForm";
import { board } from "@/server/board";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const props = await board(
    ["customer", "operations", "manager"],
    (await searchParams).code,
  );
  return (
    <>
      <Title title="پیگیری سفارش" tag="ORDER TRACKING" />
      <Form {...props} />
    </>
  );
}
