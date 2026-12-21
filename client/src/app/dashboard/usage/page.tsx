import { redirect } from "next/navigation";

/** Every plan counts credits now, so the old usage page lives with the credit history. */
export default function UsagePage(): never {
  redirect("/dashboard/settings/billing");
}
