# Plan prices, 2 Jan 2027

Seetoh, 2 Jan: the cost per video is a little high, make the profit $80. The owner chose S$80 on each plan. Live through `server/migrations/079_plans_keep_80.sql`. The PDF for him is `pdf/Beyond Social pricing Jan 2027.pdf`, made from `pdf/costs-and-plans-jan-2027.html`.

| Plan | A month | A year | 30-second videos | Credits a month | He keeps, at least |
| --- | --- | --- | --- | --- | --- |
| Starter | S$135 | S$1,620 | 5 | 2,000 | S$82 |
| Creator | S$205 | S$2,460 | 12 | 4,700 | S$84 |
| Studio | S$319 | S$3,828 | 24 | 9,400 | S$82 |

Lowest case: paid by card, every credit used. A 30-second video is 390 credits and costs at most S$9.30. Card fee is 4.1% and S$0.50. `plan_profit_test.go` fails if a plan goes under S$80. Not counted: tax, refunds and the fixed bills in the PDF.

Extra packs are not changed. They cost far more per credit than the plans, so they need new prices once he agrees.

Hosting, owner 1 Jan 2027: the website goes to Cloudflare instead of Vercel Pro. Not built or tested. The free plan allows 10 ms of processing per request, so the PDF allows for the US$5 plan.
