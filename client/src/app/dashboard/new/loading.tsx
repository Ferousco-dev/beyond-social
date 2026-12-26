import { type ReactNode } from "react";

/** New Video while its page loads: the box, already in its place. */
export default function NewVideoLoading(): ReactNode {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-12 pt-[clamp(2.5rem,16vh,10rem)]" aria-busy>
      <div className="mx-auto mb-7 h-10 w-80 max-w-full rounded-full bg-cloud" />
      <div className="h-40 rounded-3xl border border-hairline bg-cloud" />
    </div>
  );
}
