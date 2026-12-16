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

## Schedule (booking calendar)

`schedule.html` + `schedule.js`: visitors pick a date and an hourly time (Philippine time), add their name, email and an optional note, and send it.
Bookings are sent with **Netlify Forms** (form name `schedule`). After the first deploy, open Netlify > Forms to see them and turn on email notifications.
Change the open days, hours, meeting length and how far ahead people can book at the top of `schedule.js`.
Note: a booked time is only greyed out on the visitor's own device, so two people could pick the same time; confirm each booking by email.
