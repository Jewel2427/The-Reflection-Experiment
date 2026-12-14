# The Reflection Experiment

## The Tree (private list of inquiry names + "A new leaf has sprouted!" bell)

The Tree page lists everyone who sent the Lead Inquiry form (Last name, First name).
It is private: names are only shown after entering your passcode, and the bell and
Tree link only appear on devices where you unlocked it.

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
   | `TREE_PASSCODE` | a long passcode only you know |

5. Redeploy, open `/tree.html` on your Netlify site, and enter your passcode.
   Keep "Remember on this device" ticked to get the bell on every page.

The bell checks for new names every minute while a page is open.

Never put these values in any file that goes to GitHub. For local testing, copy
`.env.example` to `.env` (`.env` is ignored by git).

**Preview without a key:** on `http://localhost`, open `tree.html?demo` and use the
passcode `demo` to see sample names.
