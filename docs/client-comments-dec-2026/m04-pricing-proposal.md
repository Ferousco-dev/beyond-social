# M4: Pricing proposal

The client wants a proposal first, not a build. Pricing on the site stays as is until they approve.

Status: proposal sent to the client on 16 Dec 2026 as a 4-page PDF (pricing plus the deployment plan in `../deployment-plan.md`). Waiting for approval. The PDF and its HTML source are kept locally in `pdf/`, which git ignores.

What they asked for
- [x] 3 plans, the middle one the most attractive.
- [x] A free plan to try the platform, but it cannot generate videos.
- [x] Keep showing extra credit packs.
- [x] Prices based on what each video really costs us.
- [x] At least S$100 for us on every plan (added by the client on 16 Dec).

## The proposal (Singapore dollars)

| Plan | Monthly | Yearly, per month | Credits a month | About this much video | We keep at full use |
|---|---|---|---|---|---|
| Free | S$0 | | none (no video) | scripts, ideas, week plan, editing uploads, 5 trend searches a week | |
| Starter | S$129 | S$119 | 600 | 1.5 minutes | S$109 (85%) |
| Creator (most popular) | S$249 | S$219 | 1,500 | 3.5 minutes | S$203 (82%) |
| Studio | S$499 | S$449 | 3,500 | 8 minutes, newest model, first in queue | S$395 (79%) |

Yearly prices still keep at least S$100 a month (Starter yearly keeps S$100.10).

Credit packs, paid plans only, priced above Creator's credit rate: 200 for S$49, 600 for S$129, 1,500 for S$299 (we keep S$42, S$109, S$251).

Rules: unused monthly credits carry over one month, up to double the plan. Pack credits last a year. Free trend searches drop from 3 a day to 5 a week. Monthly credits are a hard cap: no refilling windows like today's Pro points.

## How the numbers were worked out

- Our cost is about US$0.019 a credit (S$0.025), from the `cost_usd` values in the price table plus the hidden photo per video. Several of those costs are placeholders: check them against one month's kie.ai bill before launch.
- About 7 credits make one second of video. A 60 second video uses about 368 credits, about S$61 on Creator.
- Card fees counted at 3.4% + S$0.50 (Stripe Singapore). Rate used: US$1 = S$1.30 (16 Dec 2026).
- Margins are at full use. Most members won't use every credit.

## Why today's plan must change

Pro is US$20 a month with 1,500 points a week. One member who uses them all costs about US$107 a month.

## Positioning

At about S$61 a minute, Beyond Social prices like business ad tools (Arcads: roughly S$140 to S$720 a month), not like casual creator tools (roughly S$4 to S$33 a minute). The site copy has to speak to businesses and agencies. Earlier drafts (US$15/35/79, then US$19/49/99) were rejected by the client as too cheap.

## After approval

- [ ] Check our costs against one month's kie.ai bill.
- [ ] Pricing page in S$.
- [ ] Plans and limits on the server: monthly credit grants, carry-over, yearly billing, no generation on Free, Free search limit.
- [ ] Stripe products and prices in SGD; packs only for paid members.
- [ ] Move existing Pro members to a plan (decide how with the owner).
