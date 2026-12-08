import LoginForm from "@/components/access/LoginForm";
import { isDemo } from "@/server/session";
import Title from "@/components/shared/PageTitle";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <>
      <Title tag="MEMBER ACCESS" title="ورود به نکسورا" />
      <LoginForm demo={isDemo()} next={(await searchParams).next || ""} />
    </>
  );
}
