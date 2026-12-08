import {taskAction} from "@/server/tasks";
import {officeAction} from "@/server/office";
import { entry } from "@/server/ledger";
import { beginPayment } from "@/server/gateway";
import { central } from "@/server/sync";
import { notices } from "@/server/notices";
import { availableAccounts,switchTestAccount } from "@/server/test-account";
import { courierUpdate, suggestions } from "@/server/delivery";
import { NextResponse } from "next/server";
import { actor, isDemo, login, logout } from "@/server/session";
import { otp } from "@/server/otp";
import { checkout, change, list } from "@/server/orders";
import { manage } from "@/server/admin";
import { saveFormula, settle } from "@/server/finance";
import { insist } from "@/domain/rules";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  try {
    const origin = request.headers.get("origin");
    insist(
      !origin || new URL(origin).host === request.headers.get("host"),
      "مبدأ درخواست نامعتبر",
    );
    const body = await request.json(),
      { action } = await params;
    let result: unknown = { ok: true };
    if (action === "login") result = await login(body.id, body.password || "");
    else if (action === "otp") result = await otp(body.phone, body.code);
    else if (action === "logout") await logout();
    else {
      const user = await actor();
      if (!user)
        return NextResponse.json({ error: "ابتدا وارد شوید" }, { status: 401 });
      if (central())
        insist(
          user.role === "customer" &&
            ["checkout", "orders", "command", "gateway", "notices"].includes(action),
          "عملیات کارکنان فقط در شعبه انجام می‌شود",
        );
      if(user.role==="service")insist(["task","office","notices","test-options","switch-test"].includes(action),"این نقش دسترسی ندارد");
      if(action==="task")result=await taskAction(user,body);
      else if(action==="office")result=await officeAction(user,body);
      else if(action==="test-options") result=(await availableAccounts(request)).map(({id,name,role})=>({id,name,role}));
      else if (action === "switch-test") result = await switchTestAccount(request,body.id);
      else if (action === "ledger") result = await entry(user, body);
      else if (action === "gateway") result = await beginPayment(user, body);
      else if (action === "notices") result = await notices(user);
      else if (action === "routes") result = await suggestions(user);
      else if (action === "shift") result = await courierUpdate(user, body);
      else if (action === "checkout") result = await checkout(user, body);
      else if (action === "orders") result = await list(user);
      else if (action === "command") result = await change(user, body);
      else if (action === "manage") result = await manage(user, body);
      else if (action === "formula")
        await saveFormula(user, body, body.approve === true);
      else if (action === "settle")
        result = await settle(user, body, body.close === true);
      else throw Error("مسیر ناشناخته");
    }
    return NextResponse.json(result ?? { ok: true }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json(
      {
        error: /[\u0600-\u06FF]/.test(message)
          ? message
          : "عملیات انجام نشد؛ داده‌ها و اتصال را بررسی کنید",
      },
      { status: 400 },
    );
  }
}
