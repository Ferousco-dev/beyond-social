# M3: SEO and blog

- [ ] **Site-wide SEO** (Homepage 9). Titles and descriptions per page, Open Graph images, canonical URLs, FAQ data, fast pages. Blog pages are done (below); the rest of the site is still to check.
- [x] **Public blog** (Homepage 13). `/blog` and `/blog/[slug]` in Lumo's style: sky header, topic pills, a featured post, cards, a reading column, "Keep reading". Linked from the footer only (no longer on the homepage).
- [x] **Admin posts appear on the blog** (Admin 4). Answer for the client: yes. Publish shows the post at once, with a "View post" link; drafts have a private preview at `/blog/preview/<id>`.
- [x] **Pictures.** Cover picture and pictures in the text are uploaded (drop, paste or the toolbar), up to 8 MB, PNG, JPG, WebP or GIF.
- [x] **AI SEO tool integration** (Homepage 13, Admin 4). BabyLoveGrowth's Webhook integration: address `<API>/api/v1/callbacks/blog`, key saved under Provider keys, Blog. A resent article replaces its post. Their docs: babylovegrowth.ai/docs/integrations/webhook.

Fixed on the way: the API sent post fields with capital letters, so the site could never read a post (the blog was always empty); and the sitemap asked for 200 posts when the API allows 100, so no post was ever in it.

Not yet checked: the admin editor in a browser (it needs a real sign-in), a real picture upload to storage, and a real BabyLoveGrowth delivery. All three work only after the API is deployed.

Questions for the client
- Which BabyLoveGrowth plan do they have? Webhooks are listed under "Auto-published to your site" on Grow and Scale; their docs do not say which plan includes "Any CMS via API".
