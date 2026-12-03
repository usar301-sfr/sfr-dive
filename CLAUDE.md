# SFR Dive Team Gear App – notes for Claude

Gear app for the **Summerville Fire & Rescue Dive Team** (Special Operations). Owner: Specialized Chief Chris Savage. Admins and PINs live only in the Google Sheet's Admins tab – never read, print or commit them.

- Repo: `usar301-sfr/sfr-dive` (GitHub Pages from main, root). Google side (Sheet + Apps Script) is owned by a dedicated Dive Team Gmail account.
- Live: https://usar301-sfr.github.io/sfr-dive/ · Sandbox (practice, never touches the Sheet): https://usar301-sfr.github.io/sfr-dive/sandbox/
- **This repo is public.** Nothing private goes here: no PINs, no cylinder serial numbers or inspector numbers in seed data (the sandbox uses `DEMO-…` serials; real records are imported into the Sheet from a CSV kept outside the repo).
- Built as a **separate, lean app** modeled on the USAR 301 Logistics app (repo `usar301-sfr/usar301`): same look, roster sign-in, Apps Script + Sheet backend, sandbox/ copy, auto-update and QR sharing. Decided 12/1/2026: separate app (not a shared code base) in its own repo.

## Layout
| Path | What |
|---|---|
| `index.html`, `sandbox/` | **Published builds** – do not edit by hand |
| `config.js` | `window.SFRDIVE_API = '<Apps Script /exec URL>'` – empty = Preview mode (practice data) |
| `manifest.webmanifest`, icons | Home-screen install. Icons are made from `src/app/DiveTeamPatch.svg` |
| `src/app/Index.template.html` | **App source** – all HTML/CSS/JS in one file |
| `src/app/Code.template.gs` | **Backend source**. `build.py` copies the `/*<SHARED>*/ … /*</SHARED>*/` blocks from the page into it so page and server follow the same rules |
| `src/app/Code.gs` | Built backend – this is what gets pasted into Apps Script |
| `src/app/build.py` | Builds `Index.html` (local preview), `github/index.html`, `github/sandbox/`, `Code.gs` |
| `src/app/seed.json`, `crew.json` | Practice cylinders (sandbox/preview) and the sign-in roster (copied from USAR 301) |
| `src/app/patch_b64.txt`, `favicon_b64.txt`, `DiveTeamPatch.svg` | Dive Team patch artwork (SVG is the master; the frog is an embedded 1230×2724 PNG) |
| `src/app/qrcode.js` | qrcode-generator 1.4.4 (MIT, Kazuhiko Arase) – QR labels and Share screen |
| `src/app/tests/test_cyl.py` | Playwright phone-screen walk-through |
| `src/app/tests/gs/gs_mock.js` | Node stand-in for Google Sheets that exercises `Code.gs` |
| `src/app/DEPLOY.md` | First-time Google setup for the Chief |

## Build, test, publish
```bash
cd src/app
python3 build.py
python3 tests/test_cyl.py        # prints "errors: []" when clean (uses /usr/bin/google-chrome)
node tests/gs/gs_mock.js         # backend checks
cp github/index.html ../../index.html && cp github/sandbox/* ../../sandbox/   # commit src + built files together
```

## Backend changes
Claude cannot deploy Apps Script. After changing `Code.template.gs` or a SHARED block, rebuild and send `src/app/Code.gs` to the Chief with: **paste into Apps Script ▸ Deploy ▸ Manage deployments ▸ ✏️ ▸ New version** (never "New deployment" – that changes the URL). Bump `API_VERSION` when the page needs a new server function; only functions in `API_FNS` are callable.

## Data (Sheet tabs: Cylinders, Log, Gear, Divers, Dives, Crew, Admins)
- Cylinders columns A–T = `CYL_FIELDS` order (R = Assigned To) + Last Updated, Updated By. Columns U–V are header-row ARRAYFORMULAs (Next Hydro, Next Visual). K, L, N are plain-text format.
- Log columns: Timestamp, Action, Item ID, Item, Serial, Result, Date Done, Done By / Inspector, Name, Unit, Notes – shared by cylinders and gear (gear IDs are G-0001…).
- Dates are **MM/YYYY** strings (like the cylinder tags). `monthText_()` turns a Sheet-converted Date back into MM/YYYY.
- Due rules: hydro every 60 months (DOT-3AL), visual every 12 months (industry/team practice, not DOT); due at the **end** of that month; "due soon" = within 60 days.
- Log actions: FILL, VISUAL, HYDRO, OOS (out of service), RIS (back in service), NOTE, ADMIN. Rules live in `applyEntry()`:
  - FILL blocked when status ≠ In Service, or hydro overdue/missing. Visual overdue = warning only (page).
  - VISUAL pass sets Last Visual + inspector; fail needs a reason and sets Out of Service.
  - HYDRO pass sets Last Hydro; fail needs a reason and sets **Condemned** (can't go back in service).
  - RIS refused when Condemned or hydro overdue. Dates in the future are refused.
- Admin (name + PIN, 5 wrong tries = 15-minute lock): add/edit/remove cylinders; each change logs an ADMIN row listing what changed. Practice PIN in sandbox/preview: Chris Savage / 0000.
- **Pending** status (added 12/2/2026): cylinders held for future inventory, not on the OSHA forms. Not counted in service, can't be filled or logged in/out of service, left off the printed OSHA log, due list and QR label sheet. Only while Pending can an admin change the ID (`keepId()`); the Log history is renamed with it (`renameInLog_`). Activate = give the permanent ID + set In Service in Admin, then print its label.
- QR labels open `LIVE_URL?c=<ID>` (sandbox: `sandbox/?c=<ID>`), so cylinder IDs must not change once labels are printed.

## Divers & issued gear (added 12/3/2026)
- Divers tab = Dive Team roster (seeded: Chad Lobo, Chris Savage, David Hanley, Ethan Woods, James Maloney, Kevin Pool, Ryan Howlett). Admin can add/remove in the app (remove refused while they hold gear or a pony).
- **Ponies are assigned to divers; the 80s are a shared pool.** Assignment = cylinder field `diver` (Cylinders column R "Assigned To"), changed by the ASSIGN log action. The pony picker moves a pony from another diver and returns the diver's old pony to the pool.
- Gear tab columns = `GEAR_FIELDS` + Last Updated, Updated By; column Q = Next Service formula. IDs G-0001… from `nextGearId()`.
- Each item is **Team** or **Personal** (personal gear must have a diver). Status: In Use (has diver) / In Stock (team stock) / Out of Service / Retired ("Removed" in the app – record kept).
- Actions (`applyGear()`, shared): GADD (logged as GISSUE when team gear goes to a diver), GEDIT (diff logged; diver change = issue), GSVC (pass sets Last Service, fail = out of service), TURNIN (team gear only → team stock), GOOS, GRIS, GRETIRE, GNOTE. Admin-only `deleteGear` for mistakes.
- Category default service intervals in `GEAR_CATS`: 12 months for full-face mask, regulator, pony regulator, BCD, drysuit; none for the rest. Editable per item.
- Issue sheet (route `issue`): printable record of a diver's team and personal gear with signature lines.

## Team dive log (added 12/3/2026)
- Dives tab: **one row per person per dive**; the dive's own fields (Dive ID, Date YYYY-MM-DD, Type, Incident #, Site, Water, Temp °F, Vis ft, Current, Notes) repeat on each of its rows, then Person, Role, Max Depth (ft), Bottom Time (min), Cylinder, Start/End PSI, Logged By, Last Updated, Updated By. `readDives_()` groups rows by Dive ID.
- Per-person rows were chosen so dive-computer file uploads (UDDF / FIT / CSV, one diver at a time) can be added later as rows for an existing dive. Not built yet; see the "Dive Log Integration Options" sheet.
- Rules in `cleanDive()` (shared): date not in the future, type from `DIVE_TYPES`, site required, at least one person, no duplicate names, depth 0–300 ft, bottom 0–600 min, temp 28–110 °F, vis 0–200 ft, psi 0–4500 with end ≤ start, cylinder must exist. Names off the roster are allowed (mutual aid).
- Anyone signed in can log or edit a dive (edit replaces that dive's rows; Logged By kept, DIVEEDIT logged). Admin-only `deleteDive` for mistakes. IDs DV-0001…
- Depth/air fields show only for Primary, Backup, 90% diver and Other roles. Picking a diver in the water fills in their assigned pony.
- Shows on: Dive log screen (stats this year, Training/Calls filter, search), each diver's page (last dive, last 12 months), each cylinder's page ("Used on dives"), home card.

## Roadmap (from the project brief)
Next: storage spots, pre-dive and monthly checks, dive-computer file uploads. (Regulator / full-face mask / drysuit service dates are covered by gear service intervals.)
