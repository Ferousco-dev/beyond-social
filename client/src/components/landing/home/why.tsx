import { type ReactNode } from "react";

import { CalendarClock, Check, Eye, Mic, RealEstate, UserRound } from "@/components/icons";

import { BrandMark, PHOTO, Photo } from "./frames";

const USES = [
  { icon: UserRound, label: "Your face" },
  { icon: Mic, label: "Your voice" },
  { icon: RealEstate, label: "Your property" },
];

/** A home walkthrough made here, playing without sound. The still picture shows until it loads. Nobody who uses Beyond Social is in it. */
function Walkthrough(): ReactNode {
  return (
    <video className="bs-walk-clip" src="/brand/tour-kitchen-1.mp4" poster="/brand/tour-kitchen-1.jpg" autoPlay muted loop playsInline preload="none" />
  );
}

function MadeFromYou(): ReactNode {
  return (
    <div className="bs-walk">
      <Photo src={PHOTO.talking} sizes="198px" className="bs-walk-clip !absolute" />
      <p className="bs-walk-ask">Show my Sengkang <span className="whitespace-nowrap">2-bedroom</span> to young families</p>
      <ul className="bs-walk-uses">
        {USES.map(({ icon: UseIcon, label }) => (
          <li key={label}>
            <UseIcon className="size-4 text-[#71717a]" /> {label}
            <Check className="ml-auto size-4 text-[#16a34a]" strokeWidth={2.6} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function WhatToMakeNext(): ReactNode {
  return (
    <div className="bs-walk">
      <Walkthrough />
      <span className="bs-walk-views">
        <Eye className="size-4" /> 18.4K views
      </span>
      <div className="bs-walk-next">
        <small>Make this next</small>
        <b>Kitchen walkthrough</b>
        <span>
          <CalendarClock className="size-4" /> Sat, 7 pm
        </span>
      </div>
    </div>
  );
}

/**
 * Why Beyond Social, laid out like Lumo's "Meet Lumi": the problem as one big
 * quote, then two solution cards, a person and a home walkthrough, each on a
 * patch of sky. The two texts stay the same length (client, 30 Dec 2026).
 */
export function HomeWhy(): ReactNode {
  return (
    <section id="why" aria-labelledby="why-title" className="bs-section">
      <header className="bs-split-head">
        <div>
          <span className="bs-tag">Why Beyond Social</span>
          <h2 id="why-title" className="bs-title">
            The video team you
            <br />
            never had to hire.
          </h2>
        </div>
        <p className="bs-sub">Posting every day works. Filming and editing every day does not fit in a week.</p>
      </header>

      <div className="bs-ps">
        <article className="bs-ps-card bs-ps-problem">
          <span className="bs-pill">Problem</span>
          <figure className="bs-quote">
            <blockquote>
              A 30-second video still takes a shoot, an edit and an afternoon. So most days, nothing goes out.
            </blockquote>
            <figcaption>
              <span className="bs-mark">
                <BrandMark size={20} />
              </span>
              <span>
                <b>Why we built Beyond Social</b>
                <small>Beyond Web Solutions (Singapore)</small>
              </span>
            </figcaption>
          </figure>
        </article>

        <article className="bs-ps-card">
          <span className="bs-pill">Solution</span>
          <div className="bs-patch bs-sky" aria-hidden>
            <MadeFromYou />
          </div>
          <p className="bs-ps-text">
            Walk buyers through a home with <em>your face and your voice</em>. Add a few photos and it makes the tour for you.
          </p>
          <span className="bs-hash"># Looks and sounds like you</span>
        </article>

        <article className="bs-ps-card">
          <span className="bs-pill">Solution</span>
          <div className="bs-patch bs-sky right" aria-hidden>
            <WhatToMakeNext />
          </div>
          <p className="bs-ps-text">
            See <em>which home tours your buyers watch</em>. It plans your next videos and picks the best time to post them.
          </p>
          <span className="bs-hash"># Knows what to make next</span>
        </article>
      </div>
    </section>
  );
}
