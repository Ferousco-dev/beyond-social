import { type ReactNode } from "react";

import { Check, X } from "@/components/icons";
import { RELIEFS } from "@/lib/marketing/landing";

/** The problems Beyond Social takes away: the usual way on the left, ours on the right. */
export function HomeRelief(): ReactNode {
  return (
    <section id="saves" aria-labelledby="saves-title" className="bs-section">
      <span className="bs-tag">What it saves you</span>
      <h2 id="saves-title" className="bs-title">
        Less work, less cost,
        <br />
        less stress.
      </h2>

      <div className="bs-relief">
        <div className="bs-relief-row head" aria-hidden>
          <span />
          <span>The usual way</span>
          <span className="bs-relief-after">With Beyond Social</span>
        </div>
        {RELIEFS.map((relief) => (
          <article key={relief.title} className="bs-relief-row">
            <h3>{relief.title}</h3>
            <p className="bs-relief-before">
              <X aria-hidden />
              <span>
                <span className="sr-only">The usual way: </span>
                {relief.before}
              </span>
            </p>
            <p className="bs-relief-after">
              <Check aria-hidden strokeWidth={2.4} />
              <span>
                <span className="sr-only">With Beyond Social: </span>
                {relief.after}
              </span>
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
