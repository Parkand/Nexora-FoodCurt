import LoginForm from "@/components/access/LoginForm";
import { headers } from "next/headers";
import { isDemo } from "@/server/session";
import { localDemoSwitchAllowed } from "@/domain/demo-switch";
import { demoAccounts, demoOptions } from "@/server/demo-account-directory";
import Title from "@/components/shared/PageTitle";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const requestHeaders = await headers();
  const demo = localDemoSwitchAllowed(isDemo(), {
    host: requestHeaders.get("host"),
    forwardedHost: requestHeaders.get("x-forwarded-host"),
  });
  const accounts = demo ? demoOptions((await demoAccounts()).filter(account => account.role !== "customer")) : [];
  return (
    <>
      <Title tag="MEMBER ACCESS" title="ورود به نکسورا" />
      <LoginForm demo={demo} accounts={accounts} next={(await searchParams).next || ""} />
    </>
  );
}
