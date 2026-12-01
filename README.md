# sequenta

**Live:** https://sequenta.me

The app works locally with browser storage. To enable cross-device sync:

1. Create a Supabase project.
2. Run `supabase-schema.sql` in the Supabase SQL editor.
3. Copy `.env.example` to `.env.local` and fill in the project URL, publishable anon key, and public app URL.
4. In Supabase Authentication, enable the Email provider.
5. Start the app with `npm run dev` and create an account.

On the first sign-in, existing local todos and courses are uploaded when the account has no cloud state. Later changes sync automatically across signed-in devices.

## Before going public

1. **Database.** On a project set up before November 2026, run `supabase/launch-2026-11.sql` in the SQL editor. It adds the `prefs` column (onboarding progress) and `delete_my_account()`. A new project gets both from `supabase-schema.sql`. The last three queries in the file are read-only checks that every table has row-level security and that only signed-in accounts can call the functions, with the expected result beside each.
2. **Email.** Signing up and resetting a password both send email. Supabase's built-in sender is only for testing: it sends a few emails an hour and may only reach your Supabase team. So sequenta sends through Resend, from noreply@sequenta.me, set up as below. A project without an email provider yet should turn email confirmation off (Authentication, Sign In / Providers, Email, "Confirm email"), so new accounts are signed in straight away, and add `VITE_PASSWORD_RESET=off` to `.env.local` to hide "Forgot password?".

Setting up email:

1. **Email sender.** Add a provider (Resend, Brevo, Postmark, Amazon SES or similar) with a domain you own to send from, and add the DNS records it gives you at the domain's registrar. Then in Authentication, Emails, SMTP Settings, turn on custom SMTP with "sequenta" as the sender name. For Resend: host `smtp.resend.com`, port 465, username `resend`, and an API key with sending access as the password.
2. **Email wording.** In Authentication, Emails, Templates, paste `supabase/templates/confirm-signup.html` into "Confirm signup" and `supabase/templates/reset-password.html` into "Reset password". The subject line is at the top of each file.
3. **Links.** In Authentication, URL Configuration, the Site URL is the app's public address (the same as `VITE_APP_URL`), and it's in Redirect URLs. Password reset links come back to the same address as confirmation links, so nothing else is needed.
4. **Switch it on.** Turn "Confirm email" on. "Forgot password?" is on sign in unless `.env.local` has `VITE_PASSWORD_RESET=off`; take that out, and deploy.
5. **Test on a fresh address:** create an account, open the email, the link lands on "Email confirmed", "Open sequenta" opens the app signed in, and signing in before confirming offers "Send the link again". Then "Forgot password?", open that email, choose a new password, and sign in with it.

Privacy and your data (under the account box on a computer, Profile then Help on a phone) says what's stored, why, and who can see it, and has Delete account. Until the database step above is run, Delete account says it isn't switched on yet.

### New accounts and What's new

A new account starts with the categories Personal and Work, a Getting started checklist, and examples for it to point at: two tasks and a project on the timeline (`src/starterData.js`). An account that already has tasks gets a "What's new" note once instead. Both, and the one-time tips, are remembered in the account's `prefs` (see `src/prefs.js`), so they don't come back on another device. For a new note, change `RELEASE` in `src/prefs.js` and the items in `src/WhatsNew.jsx`. The User Guide lists features from `src/features.js` and hides any the account can't use, such as Canvas when the app runs without an account.

## Development

```bash
npm install
npm run dev
```

Create a production build with `npm run build`, check code quality with `npm run lint`, and run the tests with `npm test`.

### Lighthouse

Where it stood on 2026-11-29 (Lighthouse 13, the middle of three runs). "App" is a build without Supabase settings, which opens straight into the app with the starter examples; that's the only way Lighthouse can see past sign-in.

| Screen | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Sign-in, phone | 94 | 95 | 100 | 100 |
| Sign-in, computer | 100 | 95 | 100 | 100 |
| App, phone | 93 | 95 | 100 | 100 |
| App, computer | 100 | 96 | 100 | 100 |

- **Accessibility** loses points only for color contrast: gray text on light gray, light-gray text on white, category chips in their own pale color, and white text on the orange Add button.
- **Performance on a phone** is held back by how long the first screen takes to appear, about 3.1 s against Lighthouse's 2.5 s goal. Two changes would cut it: draw only the layout in use (App draws the phone and computer layouts and hides one with CSS), and let the sign-in screen load without the rest of the app.

To check it yourself, run `npm run build` and `npm run preview`, then open Chrome DevTools, Lighthouse, on http://localhost:4173. Preview doesn't compress files the way GitHub Pages does, so performance reads a little lower there. https://pagespeed.web.dev runs it on the live site, but sees only the sign-in screen.

## Canvas import

Signed-in users can connect Canvas from the Canvas card in the right column (Profile on mobile). It was first tested at `/TodoApp/admin/` on github.io (the repo's old name; now `sequenta.me/admin/`); the build still copies the page there so old links keep working, but that copy is now the same as the main page.

Students connect their Canvas **calendar feed** link (Canvas, then Calendar, then Calendar Feed). The link is a secret, so it's stored only in the user's own `app_state` row (not in localStorage), is shown masked, and is sent only to the `canvas-feed` Edge Function, which fetches and parses the feed server-side. The design and what Canvas's feed really contains are in `CANVAS_INTEGRATION.md`.

Once connected, the app checks each feed while it's open: after it loads the cloud copy (on load, on focus, and coming back online), at most every 10 minutes per feed, and whenever the user presses refresh. A failed check changes nothing. Imported tasks get a Canvas chip linking to the assignment and a flag when Canvas moves a due date. Courses that show up later (a new semester) get a "match them" notice above the list. The Canvas card in the right column (Profile on mobile) opens settings: the masked link, course mapping, import toggles and Disconnect.

### How sync works

- **Identity.** An imported task's id is `canvas:<school>:<key>`. For assignments the key is the assignment id from the item's link, because Canvas changes an item's UID when a section gets its own due date but keeps the link. Two devices importing the same feed make the same ids, so their tasks merge instead of duplicating, and two schools can't collide.
- **Merging.** Every check runs the pure `reconcile` in `src/canvasSync.js`. Each task keeps what Canvas last said (`canvas.synced`), so a field changes only when Canvas changed it and the user didn't. Completion and priority are never touched. Canvas's own due value (a date or a UTC instant) is kept too, so a device in another time zone shows local times without marking every task as moved. A real change sets the "Date moved" flag.
- **Removals.** Deleting an imported task records its id, so it never comes back. When Canvas drops an item, the task is removed only if it was never edited or completed; otherwise it stays, marked "Not in Canvas". An empty feed removes nothing. A feed that would remove more than half of a school's recent tasks is treated as a Canvas outage, and nothing is removed that round.
- **Courses.** Each course is matched to a category once. Settings lists every course the feed has shown, including ones never given a category (for example, all past due at setup) and why. A course that later gets work shows a "match them" notice.
- **Missing courses.** Canvas's feed only includes courses the student is enrolled in right now, and only their published work with a due date, from 30 days ago to a year ahead. A course outside that never reaches the app.
- **Broken links.** If Canvas stops recognizing a saved link (the student reset it, say), the error is saved on the feed so every device asks for the new link. The new link reattaches to the same tasks and skips matching when every course is already matched.

A bug this design caught: deleting a category moved its Canvas tasks to another category, but they still recorded the deleted one as where Canvas had put them. The app then treated the move as the student's own edit, so the tasks never followed the course when it was matched to a new category. Deleting a category now updates that record too (`reassignCategory` in `src/canvasManage.js`), and a test covers re-matching from both settings and setup.

### Privacy

The feed link, course choices and imported assignments are stored only in the student's own `app_state` row, which only they can read (RLS), and never in localStorage. The link is shown masked, is sent only to the `canvas-feed` function, and never appears in responses or logs. Disconnecting deletes the link. Choosing "Remove tasks" also deletes the imported assignments. Course choices and the ids of deleted tasks stay, so reconnecting doesn't ask again or bring deleted tasks back. Settings says this in the app.

### Deploying the `canvas-feed` function

1. Run the Canvas statements from `supabase-schema.sql` in the Supabase SQL editor: the `canvas` column and the `canvas_feed_requests` rate-limit table and `canvas_feed_allow()` function.
2. Sign in to the Supabase CLI once: `npx supabase login`.
3. Deploy: `npx supabase functions deploy canvas-feed --remote=your-project-ref --use-api --yes`, where the ref is the subdomain of your Supabase URL. `--use-api` bundles on Supabase's side, so Docker isn't needed. In Windows PowerShell, type `npx.cmd` for `npx`. `supabase/config.toml` sets `verify_jwt = false` for it because the function checks the caller's sign-in itself, which works with both old and new Supabase signing keys.
4. Optional: if the app is served from somewhere other than `https://sequenta.me`, `https://ranir2026.github.io` or localhost, set the allowed origins: `npx supabase secrets set ALLOWED_ORIGINS=https://your.site --remote=your-project-ref`.

The function needs no other secrets: it uses the `SUPABASE_URL` Supabase provides, and the app's own public key from the request. It accepts only `https` links shaped like `/feeds/calendars/*.ics` on public hostnames, never follows redirects, times out after 10 seconds, caps feeds at 3 MB, allows 30 fetches per user per 10 minutes, and returns error codes only, so the link never appears in responses or logs.

## Security

`npm test` (and so CI) runs two files of security checks. `supabase/functions/_shared/canvasFeedSecurity.test.js` attacks the `canvas-feed` function, the only server code sequenta runs. `src/security.test.js` checks the source and the SQL files, and fails on a tripwire when a change brings in something one of the attacks below needs, such as Microsoft sign-in or 2FA, with what to get right first. `supabase/security-checks.sql` runs the database checks on the live project from the SQL editor, with the expected result beside each. Run it after changing anything in the dashboard.

How sequenta stands against each attack:

- **HTTP/2 Rapid Reset.** sequenta runs no server of its own to flood. GitHub Pages serves the app and Supabase runs the database, Auth and the function, and their providers dealt with it when it came out in October 2023. The function allows 30 feed fetches per account per 10 minutes.
- **Signing in with a 52-character username** (Okta's bug: bcrypt reads only 72 bytes, so a long username in front pushed the password past what it checked). Supabase hashes the password alone and turns away one over 72 bytes. Creating an account and choosing a new password now say so before sending, counting bytes, since an emoji takes four.
- **A forged SAML login.** There's no SAML. `signInWithSSO` is tripwired.
- **A spoofed Microsoft login (nOAuth).** There's no social or Microsoft sign-in. `signInWithOAuth` is tripwired, with the rule: know people by the provider's fixed user id, never by an email claim.
- **2FA brute-forced with GraphQL aliases.** There's no 2FA, and the app uses only the REST API. GraphQL is tripwired, and check 6 in `security-checks.sql` makes sure `pg_graphql` is off.
- **A replayed 2FA code.** There's no 2FA (`.mfa` is tripwired). The confirmation and reset links are Supabase's: each works once and expires (Authentication, Sign In / Providers, Email, "Email OTP Expiration").
- **A regex.** Every pattern the function runs over feed text takes time in proportion to its length, and a test gives each one 200 KB of its worst input. One didn't: 200 KB of spaces in a description took 13 seconds (now milliseconds), which would have stopped sync for everyone in that course. The feed link is checked by parsing the URL, not by matching its text, and tests try the usual ways of making a link name one server and fetch another.
- **A JWT signed with the public key.** Nothing in sequenta reads a token. The function asks Supabase Auth whose it is. Tests send forged tokens (HS256 and `alg: none`), and JWT libraries fail the source check.
- **Request smuggling past a proxy.** There's no proxy of ours. The function sends Canvas a new GET of the link in its standard form, with two fixed headers and nothing from the request, and a test holds it to that.
- **Cache poisoning with a header.** GitHub Pages serves fixed files. Every function response varies by Origin, is `no-store`, and repeats no request header, tested with the usual unkeyed headers.
- **A spoofed IP header.** Nothing reads one: the rate limit counts per account. Tested, and IP headers fail the source check.
- **Reading past RLS with a view.** There are no views. The tests fail on a view in the SQL files without `security_invoker`, a table without RLS, a policy not tied to `auth.uid()`, a security definer function without a fixed `search_path` or with arguments, and a function anon can call. `security-checks.sql` looks for the same on the live database.
- **Predicting Math.random tokens.** Ids come from `crypto.randomUUID()` and every secret from Supabase. `Math.random` fails the source check.
- **Guessing a token by timing.** sequenta compares no secrets; Supabase Auth does. Reading a secret into the function fails the source check, with the rule to compare in constant time.
- **A padding oracle on cookies.** There are no cookies (supabase-js keeps the session in browser storage) and nothing encrypted with CBC. Both are tripwired.
- **Prototype pollution into RCE.** The only server code is the function, which merges no objects. A test sends `__proto__` and `constructor` in a feed and in a request body.
- **Template injection.** There are no server templates. React escapes text from tasks, notes and feeds, and HTML or code built from strings fails the source check. The email templates use only the address and Supabase's link, no user metadata.
- **XXE file read.** No XML anywhere (iCalendar isn't XML). An XML parser in the source or `package.json` fails the tests.
- **WebSocket hijacking.** Realtime's socket signs in with the token in its join message, not a cookie, so another site can't open it as the user, and it checks RLS. A test requires every subscription to filter to the user's own row. Broadcast, presence and a WebSocket of our own are tripwired.
- **A username cloned in Unicode.** There are no usernames, and no screen shows one account's email or name to another, so there's no one to impersonate.

Three settings only the dashboard has, to check once: Authentication, URL Configuration lists only `https://sequenta.me/` (and localhost for development) with no wildcards, so a sign-in link can't be sent somewhere else; Sign In / Providers has only Email turned on; and Advisors, Security Advisor shows no errors.
