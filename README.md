# The Reflection Experiment

## The Tree (private list of inquiry names + "A new leaf has sprouted!" bell)

The Tree page lists everyone who sent the Lead Inquiry form (Last name, First name).
It is public for now: anyone can open the Tree page and see the bell. Search engines
are asked not to index it. The list refreshes at most once a minute.

Names come from a small server function (`netlify/functions/leaves.mjs`) that keeps
your form account key secret. It never sends emails or phone numbers to the page.

### One-time setup

1. **Create a key in LeadConnector / GoHighLevel:** Settings > Private Integrations >
   Create new integration. Give it the **View Forms** (`forms.readonly`) scope only.
   Copy the token.
2. **Find your Location ID:** Settings > Business Profile (the "Location ID" field).
3. **Host the site on Netlify (free):** Add new site > Import from GitHub >
   pick `The-Reflection-Experiment`. No build command is needed.
4. **Add the private settings** in Netlify > Site configuration > Environment variables:

   | Name | Value |
   |---|---|
   | `GHL_API_KEY` | the token from step 1 |
   | `GHL_LOCATION_ID` | the ID from step 2 |
   | `GHL_FORM_ID` | `vMlqHZwP5dFvkRw3yIjQ` |

5. Redeploy and open `/tree.html` on your Netlify site.

The bell checks for new names every minute while a page is open.

Never put these values in any file that goes to GitHub. For local testing, copy
`.env.example` to `.env` (`.env` is ignored by git).

**Preview without a key:** on `http://localhost`, add `?demo` to any page address
(for example `tree.html?demo`) to see sample names.

## Schedule (personal planner)

`schedule.html` + `schedule.js`: a weekly / monthly planner for students and workers.
- Add classes, shifts, study time, meetings, exams, deadlines and personal plans (grouped as School, Work, Life and Important).
- Repeat options: every day, weekdays, every week, every 2 weeks or every month, with an optional end date. A single day of a repeat can be removed.
- Week view (time grid; a day-by-day list on phones), Month view with a day list, overlap warnings, "Up next" and hours planned this week.
- Saved in the browser only (localStorage `tre-schedule`), like Goals and Budget.

## Home: This Month dashboard

`dashboard.js` adds a "This Month" section on the home page. It reads the same browser data as Budget, Goals and Schedule
(money left, money in/out, top spending, self allowance, savings rate, a donut chart for this month only and a 6-month money in vs money out graph (gap shaded left over / overspent); 
a checklist of goals for the year (saved as `tre-year-goals-YYYY`);
schedule items, hours by type, upcoming exams/deadlines/appointments). Nothing is sent anywhere.

## Accounts (sign in / create account)

Sign-in uses [Supabase](https://supabase.com) (free plan). When someone is signed in, everything the site saves
(budget, goals, schedule, allowance %, and so on: the `tre-` keys in the browser) is copied to their account and
loaded on any device they sign in from. Signing out removes the data from that device. Without the settings
below, the site still works and saves on the device only (the sign-in page says accounts aren't switched on).

Pages and files: `login.html` + `login.js` (sign in, create account, forgot / new password), `auth.js` (nav
button, account menu, sync), `netlify/functions/auth-config.mjs` (hands the browser the URL and public key).

### One-time setup

1. Create a project at supabase.com.
2. In **SQL Editor**, run:

   ```sql
   create table public.user_data (
     user_id uuid primary key references auth.users on delete cascade,
     data jsonb not null default '{}'::jsonb,
     updated_at timestamptz not null default now()
   );
   alter table public.user_data enable row level security;
   grant select, insert, update on public.user_data to authenticated;
   create policy "read own data"   on public.user_data for select to authenticated using (auth.uid() = user_id);
   create policy "insert own data" on public.user_data for insert to authenticated with check (auth.uid() = user_id);
   create policy "update own data" on public.user_data for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
   ```

3. **Authentication > URL Configuration**: set *Site URL* to your Netlify address and add
   `https://YOUR-SITE.netlify.app/login.html` to *Redirect URLs* (used by confirmation and reset emails).
4. Copy the *Project URL* (project home page) and the **Publishable key** (**Project Settings > API Keys**, starts with `sb_publishable_`). Never use a secret key (`sb_secret_...`).
5. In Netlify: **Site configuration > Environment variables**, add `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, then redeploy.

### Admin (the Tree is admins only)

The Tree page, its nav link and the notification bell are only shown to admins, and the `/api/leaves`
function only returns names for a signed-in admin (it checks the session with Supabase). Everyone else
sees "Private page". To make an account an admin (after it has signed up), run in Supabase's SQL Editor:

```sql
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}'::jsonb
where email = 'ADMIN-EMAIL-HERE';
```

The admin then signs out and back in. Users cannot give themselves this role.
The function needs `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in Netlify (same as sign-in).

### Where the sign-in settings live

The Supabase project URL and **publishable** key are written in `auth.js` (`PUBLIC_CONFIG`) and as defaults in
`netlify/functions/leaves.mjs`. They are public by design; each person's data is protected by row-level security.
Never put a secret key (`sb_secret_...`) or the service_role key in this site. Only the LeadConnector values
(`GHL_API_KEY`, `GHL_LOCATION_ID`, `GHL_FORM_ID`) need to be set in Netlify.

### Profile

`profile.html` + `profile.js`: photo, name, "I am a", about me, stats from the person's saved data, change
email / password, sign out, and "Delete my saved data". Profile details are stored in the Supabase user's
metadata; photos go in a public `avatars` storage bucket (one folder per user, 1 MB, images only), set up with:

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create policy "avatar read own"   on storage.objects for select to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar upload own" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar update own" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar delete own" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
```

For testing on localhost without Netlify, put the same two values in `auth-config.local.json`
(`{"url": "...", "key": "..."}`). That file is git-ignored.
