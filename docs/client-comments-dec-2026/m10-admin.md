# M10: Admin made simple

- [x] **Pricing page** (Admin 1). Client does not understand it. Plain labels, short explanations, group the actions, show cost vs price per action clearly.
- [x] **AI spend chart** (Admin 2). Bar chart becomes a line graph. Two lines on one graph: revenue (green) and cost (red), so profit is easy to see.
- [x] **Monitoring page** (Admin 3). Client does not understand it. Say in plain words what each part means and whether anything needs action.

## Pricing page (16 Dec 2026)

- One box on top: 1 credit = $0.05, and a green line when every switched-on action makes money, or a red one naming those that lose it.
- Actions grouped by what the customer does (Making videos, Editing, Writing help, Finding trends), each with a plain name and a line on what the customer gets. A test fails if the server prices an action that has no plain name.
- Every row shows Customer pays, It costs us and We keep, updating as you type. Switches say On or "Off: customers can't use this". One save bar at the bottom with Undo.
- The video model choice and the long video face setting are in plain words.
- Seen by the owner in the browser; I could not view it myself.

## Money chart (16 Dec 2026)

- The bar chart is now a line graph: money in (green) and AI cost (red) per day on the same graph; hovering a day shows both and the profit.
- Money in is memberships plus credit packs, less refunds, in US dollars (the same figures as the Revenue page). Other currencies are left out, with a note.
- The top cards are now Money in, AI cost, Profit and Finished jobs. AI tokens were dropped as jargon; the AI models list below still has them.

## Monitoring page (16 Dec 2026)

- One box on top: "Everything is working", or "N things need attention" with each one in a sentence (a part of the app down, an AI service warning, 3 or more videos failing today on our side, videos waiting over 15 minutes, posts failing today).
- Parts of the app in plain names (The website, Signing in, Making videos and saving work, Stored data), Working or Not working.
- Videos and posts show now and today (new 24-hour counts from the server), with since-launch totals in small text. The bar charts are gone.
- Failures are sorted into plain reasons. Customers hitting their limit, refused content and posts needing a reconnect are marked "Not a problem" and never raise the top box. The raw error is behind "Details".
- The AI cost chart moved out (it is on AI spend now); storage is one line.
- Today counts read 0 until the server change is deployed.
