import Title from "@/components/shared/PageTitle";
import Form from "@/components/operations/OperationsForm";
import { board } from "@/server/board";
import { operationsRoles } from "@/domain/navigation";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const props = await board(
    operationsRoles,
    (await searchParams).code,
  );
  return (
    <>
      <Title title="مرکز عملیات" tag="OPERATIONS" />
      <Form {...props} />
    </>
  );
}
