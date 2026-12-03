# SFR Dive Team app – first-time setup (about 15 minutes, on a computer)

The app runs on GitHub Pages (free) and saves everything to a Google Sheet through a small Google Apps Script. Same setup as the USAR 301 app, with its own Sheet and its own link.

- Live app: https://usar301-sfr.github.io/sfr-dive/
- Practice copy (never touches the Sheet): https://usar301-sfr.github.io/sfr-dive/sandbox/

Until step 6 is done, the live link runs in **Preview** mode with practice data.

## 1. Make the Google Sheet
1. Sign in to the Google account that should own the data (the same one that owns the USAR 301 Inventory Sheet is fine).
2. Go to **sheets.new**. Name the Sheet **SFR Dive Team Gear**.

## 2. Add the script
1. In the Sheet: **Extensions ▸ Apps Script**.
2. Click **Code.gs**, delete what's there, and paste in all of `src/app/Code.gs` from this repo.
3. Click **Save** (disk icon).

## 3. Run setup
1. In the toolbar's function list pick **setup**, then **Run**.
2. Approve the permission prompt: **Review permissions ▸** your account **▸ Advanced ▸ Go to … (unsafe) ▸ Allow**. It's your own script.
3. The Sheet now has seven tabs: **Cylinders**, **Log**, **Gear**, **Divers**, **Dives**, **Crew** and **Admins**. The Divers tab already lists the 7 team members.

## 4. Load the 12 cylinders
The real cylinder list (with serial numbers) is in **Dive_Cylinders_Import.csv**, which Claude sent you. It is not in this repo, because the repo is public.
1. Open the **Cylinders** tab and click cell **A2**.
2. **File ▸ Import ▸ Upload** ▸ pick `Dive_Cylinders_Import.csv`.
3. Import location: **Replace data at selected cell**. Uncheck **Convert text to numbers, dates, and formulas** if you see that box. Click **Import data**.
4. Check: 15 rows (12 active + 3 Pending), and the **Next Hydro** / **Next Visual** columns at the far right fill in on their own.

## 4b. Pony assignments and issued gear
Pony cylinders start unassigned. In the app, open **Divers & issued gear**, tap each diver, then **Assign** under Pony cylinder. Add each diver's gear with **Add gear** – mark it **Team issued** or **Personal**. (You can also type rows straight into the Gear tab; leave the ID column for the app to fill, or use G-0001, G-0002 …)

## 5. Set your admin PIN
On the **Admins** tab, type a PIN in column B next to your name. Add more admins as new rows (name exactly as it shows in the app). Admins can add, edit and remove cylinders in the app.

## 6. Deploy and connect the app
1. Back in Apps Script: **Deploy ▸ New deployment ▸** gear icon **▸ Web app**.
   - Description: SFR Dive Team
   - Execute as: **Me**
   - Who has access: **Anyone**
2. Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
3. Send that URL to Claude. Claude puts it in `config.js`, and the live link switches from **Preview** to **Live**.

## Later changes to Code.gs
Paste the new `Code.gs` and click **Save**. If the update adds a tab, pick **setup** in the Run list and click **Run** (it only adds what's missing). If Google asks for permission again, approve it – the dive log's weather lookup needs permission to "connect to an external service" (the National Weather Service and OpenStreetMap), and dive photos need permission to "see, edit, create and delete" files in that account's Google Drive (photos go in the private **SFR Dive Team Photos** folder). Then **Deploy ▸ Manage deployments ▸** pencil **▸ Version: New version ▸ Deploy**. Never **New deployment** – that changes the URL.

## Good to know
- The **Log** tab is the permanent record: date, what was done, cylinder, serial and who did it (29 CFR 1910.430(a)(2)).
- Dates are kept as **MM/YYYY**, the same as the tags on the cylinders. Hydro is due 5 years after the last test, and the visual 12 months after the last inspection, both at the end of that month.
- You can fix a record right in the Cylinders tab. Keep the **ID** column as is; the app links to cylinders (and the QR labels point to them) by ID.
- The **Divers** tab is the Dive Team roster (who gets an issued-gear page). Admins can add or remove divers in the app. The **Gear** tab has one row per item; **Next Service** fills in on its own from Last Service + Service Every.
- The **Crew** tab is the sign-in list (the department roster from the USAR 301 app). Edit it in the Sheet; phones pick it up on the next refresh.
- Anyone with the link can view and log. Share it with the team; don't post it publicly.
