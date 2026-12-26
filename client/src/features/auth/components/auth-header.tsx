import Image from "next/image";
import { type ReactNode } from "react";

export function AuthHeader({ title, subtitle }: { title: ReactNode; subtitle?: ReactNode }): ReactNode {
  return (
    <div className="bs-auth-head">
      <Image className="bs-auth-mark" src="/brand/logo-b-navy.png" alt="" width={44} height={52} priority />
      <h1 className="bs-auth-title">{title}</h1>
      {subtitle ? <p className="bs-auth-intro">{subtitle}</p> : null}
    </div>
  );
}
