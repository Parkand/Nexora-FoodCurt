import Title from "@/components/shared/PageTitle";
import Form from "@/components/operations/OperationsForm";
import { board } from "@/server/board";
import { operationsRoles } from "@/domain/navigation";
import { canUsePrintDesk, readPrintSettings } from "@/server/site-print";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const props = await board(
    operationsRoles,
    (await searchParams).code,
  );
  const printSettings = canUsePrintDesk(props.user) ? await readPrintSettings() : undefined;
  return (
    <>
      <Title title="مرکز عملیات" tag="OPERATIONS" />
      {printSettings && <p><a className="btn" href="/operations/printing">صف چاپ سفارش سایت</a></p>}
      <Form {...props} printSettings={printSettings} />
    </>
  );
}
