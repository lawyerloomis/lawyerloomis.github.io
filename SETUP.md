# The database (Supabase)

The admin portal, posts, photos, message of the day and contact inbox run on Supabase's free plan. No card is needed.

- Supabase organization: **The Loomis Firm**, project **lawyerloomis** (East US).
- Sign in at supabase.com with the GitHub account that owns the `lawyerloomis` organization.
- The website's settings are in `js/site-config.js`. The public key there is meant to be public; the security rules decide what it can do.

## What's stored

| Table | What's in it | Who can change it |
| --- | --- | --- |
| `site` | Page text Bonnie changed (`content`) and the message of the day (`motd`) | Admins |
| `posts` | Blog posts and updates; drafts stay private | Admins |
| `messages` | Contact form messages | Anyone can send; only admins can read |
| `admins` | Email addresses allowed into the admin portal | Only from the Supabase dashboard |

Photos live in the Storage bucket `media` (public to view, admins to upload).

The whole setup is in `supabase-setup.sql`. Running it again is safe.

## People

**Add an admin**

1. Supabase → **Authentication → Users → Add user → Create new user**. Enter their email and a temporary password, tick **Auto Confirm User**, and create.
2. Supabase → **SQL Editor**, run:
   `insert into public.admins (email) values ('their@email.com') on conflict do nothing;`
3. Give them the temporary password. They change it under **Account** in the admin portal.

**Bonnie forgot her password**

Authentication → Users → find her → **⋯ → Delete user**, then add her again with a new temporary password (step 1 above). She stays an admin, because admin rights follow her email address.

New sign-ups are turned off (Authentication → Sign In / Providers), so nobody can create their own account.

## Contact form email copies

Every message is saved to the admin inbox and also emailed to the address in `js/site-config.js` (`emailCopyTo`), through FormSubmit.co. The very first message sends that address an **Activate Form** email from FormSubmit; click it once and copies arrive from then on.

## Keeping the free project awake

Supabase pauses free projects after about a week with no activity. Every visit to the website counts as activity, and a small GitHub workflow (`.github/workflows/keep-awake.yml`) checks in every few days as a backup. If it ever does pause, sign in to Supabase and click **Restore project**; nothing is lost.

## Using the admin portal

Go to lawyerloomis.com/admin, or tap **Staff sign-in** at the bottom of any page.

- **Messages**: contact form messages, newest first. Opening one marks it read. Call back or reply by email from there.
- **Posts**: write updates and blog posts with photos. Choose a style (Card, Feature, Note, Gallery) and where it appears (Home, Blog, About, Contact). Pin one to keep it first. Drafts stay private until published.
- **Message of the day**: the band across the top of the website. Choose a style, a button, which pages show it, and an end date.
- **Page text**: opens any page in editing mode. Tap outlined text, type, then tap Save.
- **Account**: change password.

## Demo mode

If `supabaseConfig` in `js/site-config.js` is set back to `null`, the site shows only its built-in text and `/admin` offers a demo that saves only in that browser.
