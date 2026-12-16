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
