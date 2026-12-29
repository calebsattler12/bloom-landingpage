# Help page publish schedule

Publish one help page per day. The full set of 14 pages lives on branch `cursor/help-faq-pages-9824` (PR #34). Do not merge that PR as the publish path. Copy from it.

## Publish order

1. `who-bloom-is-for`
2. `pricing`
3. `free-snapshot`
4. `first-draft-timeline`
5. `who-owns-the-content`
6. `minimum-term-and-cancel`
7. `reporting`
8. `who-approves-drafts`
9. `how-pages-get-published`
10. `lists-ai-cites`
11. `call-recordings-for-snapshot`
12. `linkedin-or-site-without-approval`
13. `partner-referral-offer`
14. `how-to-get-in-touch`

Day 1 publishes `/help/` and `/help/who-bloom-is-for/`.

## Publish the next page

Use the next unpublished slug from the list above. Example: after day 1, the next slug is `pricing`.

1. Copy the folder from the source branch, unchanged except for unpublished help links:

   ```bash
   git fetch origin cursor/help-faq-pages-9824
   git checkout origin/cursor/help-faq-pages-9824 -- help/<slug>/index.html
   ```

2. In that new page, change any link to a `/help/<other-slug>/` page that is not published yet. Point it at a live page instead, such as `/#faq`, `/#pricing`, `/snapshot/`, or a `/knowledge/` page. Leave links to already published help pages as they are.

3. Add the page to `/help/index.html` with one new list item, in publish-schedule order, directly after the last published item:

   ```html
   <li data-reveal-item>
     <a href="/help/<slug>/">Question text from the page H1</a>
   </li>
   ```

4. Add the two trailing-slash redirects in `vercel.json`, next to the other `/help/` redirects:

   ```json
   { "source": "/help/<slug>", "destination": "/help/<slug>/", "permanent": true },
   { "source": "/help/<slug>/index.html", "destination": "/help/<slug>/", "permanent": true }
   ```

5. Add the page to `sitemap.xml`:

   ```xml
   <url>
     <loc>https://www.runbloom.ai/help/<slug>/</loc>
     <lastmod>YYYY-MM-DD</lastmod>
   </url>
   ```

   Or run `npm run generate:sitemap` after the redirects exist.

6. Restore cross-links among published help pages. On every already published help page, and on the new page, if the source-branch copy links to a help page that is now published, put that `/help/<slug>/` link back. A link should stay pointed at `/#faq` or another live page only while its target help page is still unpublished.

7. Commit, push, and confirm the preview returns 200 for `/help/` and `/help/<slug>/`.
