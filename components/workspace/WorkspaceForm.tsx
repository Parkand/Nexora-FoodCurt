"use client";
import Link from "next/link";
import type { Actor } from "@/domain/types";
import {navigation} from "@/domain/navigation";
export default function WorkspaceForm({ user }: { user: Actor }) {

  return (
    <>
      <div className="tiles">
        {navigation(user).filter(item=>item.href!=="/workspace").map(({href,title,detail:subtitle}) => (
            <Link key={href} href={href} className="tile">
              <b>{title} ←</b>
              <small>{subtitle}</small>
            </Link>
          ))}
      </div>

    </>
  );
}
