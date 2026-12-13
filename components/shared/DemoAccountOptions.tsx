import { roleNames, type DemoAccountOption } from "@/domain/test-accounts";
import type { Role } from "@/domain/types";

export default function DemoAccountOptions({ accounts, currentId }: { accounts: DemoAccountOption[]; currentId?: string }) {
  const groups = new Map<Role, DemoAccountOption[]>();
  for (const account of accounts) {
    const group = groups.get(account.role);
    if (group) group.push(account);
    else groups.set(account.role, [account]);
  }
  return Array.from(groups, ([role, group]) => (
    <optgroup key={role} label={roleNames[role]}>
      {group.map(account => (
        <option key={account.id} value={account.id} disabled={account.id === currentId}>{account.name}</option>
      ))}
    </optgroup>
  ));
}
