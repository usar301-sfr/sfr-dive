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
| `sw.js` | Offline helper (hand-written, not built) – serves the saved app when there's no signal; also used by `sandbox/` |
| `src/app/Index.template.html` | **App source** – all HTML/CSS/JS in one file |
| `src/app/Code.template.gs` | **Backend source**. `build.py` copies the `/*<SHARED>*/ … /*</SHARED>*/` blocks from the page into it so page and server follow the same rules |
| `src/app/Code.gs` | Built backend – this is what gets pasted into Apps Script |
| `src/app/build.py` | Builds `Index.html` (local preview), `github/index.html`, `github/sandbox/`, `Code.gs` |
| `src/app/seed.json`, `crew.json` | Practice cylinders (sandbox/preview) and the sign-in roster (copied from USAR 301) |
| `src/app/patch_b64.txt`, `favicon_b64.txt`, `DiveTeamPatch.svg` | Dive Team patch artwork (SVG is the master; the frog is an embedded 1230×2724 PNG) |
| `src/app/qrcode.js` | qrcode-generator 1.4.4 (MIT, Kazuhiko Arase) – QR labels and Share screen |
| `src/app/tests/test_cyl.py` | Playwright phone-screen walk-through |
| `src/app/tests/test_forms.py` | Playwright test of on-scene packets, dive board, PDF and SOG |
| `src/app/tests/test_share.py`, `tests/gs/gs_server.js` | Two phones on one shared dive board against the real Code.gs |
| `src/app/sog.json` | SOG 300.17 Dive Operations text, by section |
| `src/app/tests/gs/gs_mock.js` | Node stand-in for Google Sheets that exercises `Code.gs` |
| `src/app/DEPLOY.md` | First-time Google setup for the Chief |

## Build, test, publish
```bash
cd src/app
python3 build.py
python3 tests/test_cyl.py        # prints "errors: []" when clean (uses /usr/bin/google-chrome)
python3 tests/test_forms.py; python3 tests/test_share.py   # dive board / forms / two-phone sharing + offline board
python3 tests/test_offline.py     # after copying builds to the root: app opens with no signal (sw.js)
node tests/gs/gs_mock.js         # backend checks
cp github/index.html ../../index.html && cp github/sandbox/* ../../sandbox/   # commit src + built files together
```

## Backend changes
Claude cannot deploy Apps Script. After changing `Code.template.gs` or a SHARED block, rebuild and send `src/app/Code.gs` to the Chief with: **paste into Apps Script ▸ Deploy ▸ Manage deployments ▸ ✏️ ▸ New version** (never "New deployment" – that changes the URL). Bump `API_VERSION` when the page needs a new server function; only functions in `API_FNS` are callable.

## Data (Sheet tabs: Cylinders, Log, Gear, Divers, Dives, Photos, Crew, Admins, Boards, Quals)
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
- Divers tab = Dive Team roster (seeded: Chad Lobo, Chris Savage, David Hanley, Ethen Woods, James Maloney, Kevin Pool, Ryan Howlett). It is **Ethen** (Chief corrected 12/6/2026; Sheets set up before then say "Ethan" until renamed). Admin can add/remove/**rename** in the app (remove refused while they hold gear or a pony). Rename (`saveDiver(auth,{name, rename})`, API 10) rewrites the name in Divers, Cylinders "Assigned To", Gear "Diver" and Dives "Person" and logs an ADMIN row; Log history is left as it was.
- **Ponies are assigned to divers; the 80s are a shared pool.** Assignment = cylinder field `diver` (Cylinders column R "Assigned To"), changed by the ASSIGN log action. The pony picker moves a pony from another diver and returns the diver's old pony to the pool.
- Gear tab columns = `GEAR_FIELDS` + Last Updated, Updated By; column Q = Next Service formula. IDs G-0001… from `nextGearId()`.
- Each item is **Team** or **Personal** (personal gear must have a diver). Status: In Use (has diver) / In Stock (team stock) / Out of Service / Retired ("Removed" in the app – record kept).
- Actions (`applyGear()`, shared): GADD (logged as GISSUE when team gear goes to a diver), GEDIT (diff logged; diver change = issue), GSVC (pass sets Last Service, fail = out of service), TURNIN (team gear only → team stock), GOOS, GRIS, GRETIRE, GNOTE. Admin-only `deleteGear` for mistakes.
- Category default service intervals in `GEAR_CATS`: 12 months for full-face mask, regulator, pony regulator, BCD, drysuit; none for the rest. Editable per item.
- Issue sheet (route `issue`): printable record of a diver's team and personal gear with signature lines.

## ERDI certifications & annual swim test (added 12/6/2026)
- Team (Summerville and Berkeley divers) trains to **ERDI Public Safety Diver** standards; some ERDI Level 2 and ERDI Supervisors. SOG 300.17 Training Requirements: annual swim qualification to the **ERDI Public Safety Swim Test** – 500 m swim (with or without mask/goggles), 15-minute tread (last 2 min hands out), 800 m mask/snorkel/fins swim, 100 m tired-diver tow; not meeting it = off active dive status until met.
- Sheet tab **Quals** (created on first save; `QUAL_HEADERS`): ID (Q-0001…), Diver, Type (Certification / Swim test), Certification (the rating), Cert #, Date, Expires, Result, one column per swim event ("Pass · time"), Evaluator, Notes, Logged By, Logged At, then **Agency, Facility, Instructor** (Q–S, added v12; `qualSheet_` adds the headers to an older tab). `saveQuals({name, quals:[…]})` (anyone signed in; a whole swim-test session in one call) and admin-only `deleteQual` – API 11. Rules in SHARED `cleanQual()` (date not in the future, evaluator required for a swim test, a fail needs a note). `SWIM_EVENTS`, `SWIM_MONTHS` (12).
- **All certifications** (v12, Chief 12/6/2026 – modeled on his TDI/SDI/ERDI digital cards): agency chips (`CERT_AGENCIES`: ERDI, SDI, TDI, PADI, NAUI, SSI, DAN, Other), rating typed as it reads on the card with suggestions (`CERT_SUGGEST`: ERD 1 Diver Technician, ERD II Diver Technician, ERD Supervisor…; SDI Divemaster SDI, Rescue Diver, Computer Nitrox Diver…), cert/member #, date, facility, instructor, expires, notes; "Save and add another for this diver". `CERT_LEVELS` is only the public-safety ladder used to pick the level shown for a diver (`certOf`). Each diver's sheet (`qualSheet`, also **🪪 My certifications**) lists every cert as a card (`certCard`) and every swim test. Real cert/member numbers are entered in the app only – never put them in the repo.
- Route `quals` (menu "Certifications & swim test"): roster + anyone with a record (other agencies as "Name (AGENCY)"), highest cert, swim status. `swimState(n)`: latest swim test failed → `fail` (off active status); else due 12 months after the last pass (end of month, `due()`), `none` if never. Swim status feeds the due list / Needs attention (`dueEvents` kind `swim`), Overview warnings, the diver page card, and a **dive-board warning** (`swimAlerts` in `diveAlerts`; warns, doesn't lock; only for roster divers or people with records).
- No ERDI scoring/time standards are built in (not in the SOG); times are optional notes per event.

## Team dive log (added 12/3/2026; reworked same day to match the team's Google Form)
- Fields follow the **SFR Dive Log Google Form** the team used before: purpose (Training / Mission), goals/skills (AT/FP Sweep, Evidence Search, Body Recovery, Rescue + other), date + start time, surface interval, location, water type (fresh/brackish/salt), entry (boat/shore/other), weather boxes, air/water °F, current (kts), visibility, special equipment, dive time, primary gas used + EGS gas used (psi), max depth, risks present, water tested + results, previous water-quality issues, exposure + how, narrative, certification. Option lists are the constants at the top of the dive SHARED block (`DIVE_GOALS`, `WEATHER`, `RISKS`, `EQUIPMENT`, …); "Other" answers are kept as extra list items.
- One entry per dive with a line per person (role; in-water people get the dive-profile fields). A person is "in the water" when they have a max depth or dive time (`inWater`); support roles have those fields cleared.
- Dives tab: **one row per person per dive**, 41 columns = `DIVE_FIELDS` (24) + `PERSON_FIELDS` (12) + Logged By, Last Updated, Updated By + `EXTRA_DIVE_FIELDS` (Tide, Water Temp Source). Lists are stored comma-joined. `setup()` rewrites the header only while the tab has no dives.
- Rules in `cleanDive()` (shared) mirror the form's required questions. Dive time / surface interval accept minutes or h:mm(:ss) and are stored as minutes. GPS kept to 5 decimals. The server stamps `certBy`/`certAt` with whoever saves.
- **GPS + weather:** "Use my location" uses the phone's GPS; a past dive within 0.25 mi supplies the site name, else OpenStreetMap reverse lookup. "Get weather" (automatic after GPS when the date is today) reads the **National Weather Service** station observation nearest the dive time (`lookupConditions` in Code.gs via UrlFetchApp with an app User-Agent; in preview the browser calls it directly). NWS keeps only 7 days of observations; older dives get weather by hand. NWS text maps to the form's weather boxes in `nwsToWeather()`. OpenStreetMap results are cached 6 hours and limited to user taps (Nominatim policy: max 1 request/second).
- **NOAA tides + water temp** (added 12/3/2026): the same "Weather & tides" lookup (`noaaConditions_` in Code.gs, `noaaBrowser` in preview) finds the nearest NOAA CO-OPS station within `NOAA_MAX_MI` (25 mi) from the Metadata API (`stations.json?type=watertemp` / `tidepredictions`, picks cached per 0.1° for 6 h) and reads `water_temperature` (closest reading within 90 min of the dive time; fills Water °F) and `predictions&interval=hilo&datum=MLLW` (tide state: Rising (flood) / Falling (ebb) with the last and next high/low). Times are requested in GMT and shown in Eastern. `application=SFR_Dive_Team_App` is sent so CO-OPS can identify us in their logs. Unlike NWS, NOAA works for older dives too. Inland lakes (e.g. Lake Moultrie) usually have no station within 25 mi, so they get no tide or water temp.
- Tide and Water Temp Source are `EXTRA_DIVE_FIELDS`, stored **after** Updated By (columns AN–AO) so Sheets that already had dives keep their columns; `ensureDiveCols_()` adds the columns/header when needed. Dives tab is now 41 columns.
- **Time reports** (route `divestats`): in-water hours by diver split Training / Mission, special-equipment hours by diver, cylinder use (dives, hours, psi). Gear items show dive-log use by matching the diver + equipment tag (`EQUIP_TO_CAT`: FFM, Dry Suit, Comms, EGS).
- Anyone signed in can log or edit (edit replaces that dive's rows; DIVEEDIT logged). Admin-only `deleteDive`. IDs DV-0001…
- The Google Form's member list included **Martin**; he is no longer on the team, so he is not on the roster. Old Google Form dive history is **not** being imported (Chief's decision, 12/3/2026).

## Photos & diagrams (added 12/3/2026)
- Any dive can have photos (diagrams = a photo of a sketch or whiteboard, or a screenshot). Added from the dive form (uploaded right after the save) or from the dive's page, with optional captions. Max 40 per dive.
- The phone shrinks each picture before upload (`prepImage`: 1600 px JPEG at 0.82 + a 320 px thumbnail at 0.7), which also drops the camera's EXIF/GPS data.
- `savePhoto` stores both files in the **"SFR Dive Team Photos"** folder of the Dive Team Google account's Drive (folder ID kept in Script Properties `PHOTO_ROOT`), one subfolder per dive (`DV-0012 – 2026-12-03 – Site`). The **Photos** tab lists Photo ID (Drive file ID), Dive ID, Caption, File Name, Thumbnail ID, Added By, Added At, Drive Link.
- The Drive folder is **not** shared. The app gets images through `getPhoto(id)`, which serves **only** IDs listed on the Photos tab (never any other file in that Drive). Thumbnails are cached 6 hours.
- **Who can see photos: anyone with the app** (Chief's choice, 12/3/2026, after being shown Team-PIN and Admin-only options and the evidence/records caution).
- Admin-only `deletePhoto` trashes both files (Drive keeps trash 30 days). A dive with photos can't be deleted until its photos are.
- Practice copy: photos stay in memory only and are gone after a reload.

## On-scene forms, dive board & SOG (added 12/6/2026)
- Source: the department's **SOG 300.17 Dive Operations** (effective 08/27/2024) and its forms PDF: **Dive Log** (per diver per dive: pre-dive check list, vitals BP/P/R/BGL, water entry times, tender, safety diver, environmental conditions), **Witness Information**, **Victim(s) Information**. The SOG references a "scene survey form" that was not in the forms PDF (not built).
- Route `forms` → **packets**, each **Training** (`mode:'training'`, `title`; dive board + Dive Logs only, no witness/victim, PDF header "TRAINING", team-log drafts get purpose Training) or **Incident** (default for old packets; case #, adds witness/victim). Switch mode on the packet page (to training only while it has no witness/victim forms). Fields: date, location, GPS → route `packet` with the **dive board** + witness and victim forms. Witness/victim forms add a "what the witness saw" / "last seen" field from SOG F.1–3.
- **Witness/victim forms and divers' vitals never go to the Google Sheet.** They hold SSNs, DOBs, race, medical history, drug/alcohol use and vitals, and the app has no real login. They live only in the phone's localStorage (`sfrdive_packets_v1`, deleted `PKT_DAYS` (14) days after the last change, or by the user). Only the **dive board** is shared (see Shared dive boards). Don't add server storage for witness/victim forms or vitals without proper authentication and the Chief's decision.
- **Dive board** (Chief's request, modeled on the Georgia Smoke Diver check-off app): a card per diver per dive. **Time In is locked until all 12 pre-dive check items are ticked and PSI in is entered** (`diveState`: check → ready → in → out). Tap-to-stamp Time In / Time Out (HH:MM:SS), live in-water timer (1 s interval on `[data-since]`), PSI in/out, bottom time computed at Time Out, **Next dive** creates the diver's next Dive Log (SOG: each re-entry is a new dive) and the surface interval is computed at its Time In. The board is shared live between phones (see Shared dive boards). **No tank picking on the board** (Chief 12/6/2026: divers use different tanks, often other agencies'): just PSI in/out; Next dive shows the last dive's ending psi with a "Same tank – N psi" fill button. Surface-supplied air is chosen under **Gas** (stored as `tank:'SSA'`). The full Dive Log form still has an optional Tank number. **Planned dive time** per card (`planMin`, default = packet's last, else 30; +5 min while in) with a warning `warnMin` (packet setting, default 5) minutes before and an alarm at time up (vibrate + WebAudio beep + toast, repeats every 15 s until 🔕 Silence sets `ackPlan`). `tick()` (1 s) drives timers, alarms, the sticky `#diveBar` status bar (everyone in the water with timers + the rest of the board; shown on other screens while anyone is in) and a screen Wake Lock while divers are in. Alarms only sound while the app is open on screen.
- **PDF**: a small built-in PDF writer (`PdfPage`, `pdfBytes`: Helvetica/WinAnsi, lines, boxes, the patch as a JPEG) lays pages out like the paper forms (`divePage`, `infoPage`), one page per form, footer "Prepared by … Page x of y". Share via the Web Share API (Mail, Messages, Files, AirDrop, Print) when the phone supports file sharing; otherwise open/save + mailto.
- "Save + start a team dive log entry" turns an on-scene Dive Log into a team dive-log draft (`diveFromForm`) – **vitals are not carried over**.
- "Fill from weather & NOAA" uses `lookupConditions`, which now also returns `windMph`, `windDir` and `tideTimes` {high, low} (`noaaTideTimes`). Role list gained **Safety diver**.
- Route `sog`: the SOG text (from `src/app/sog.json`, injected as `SOG`) with search + highlight, quick reference (Rescue vs Recovery, 3 techs + 1 support, 3000 psi, 9 of 12 training days) and the line-signal table (also shown in the Dive Log form). The repo is public, so the SOG text is publicly readable.
- Time reports show **training days** per diver (days on a Training dive in any role) against the SOG's 9 of 12.
- Tests: `tests/test_forms.py` (packet, gate, stamps, next dive, forms, PDF, SOG, delete).

## Supervisor logs: DAN-style roster, tags, teams, air checks (added 12/6/2026)
- Modeled on the team's **DAN Dive Roster** (Name, Tag #, start psi / time in / end psi / time out for Dive 1 and 2; Water temp, Visibility, Staff) and supervisors' notebook logs (entry time + psi, air checks time + psi, ending time + psi, weight).
- Dive cards: `tag` and `weightLbs` (same key as the check list's Weights LBS); editing them applies to all of that diver's dives. New divers get `nextTag()`. **No team letters** – the Chief doesn't use the DAN sheet's Team column (removed 12/6/2026). "Add several divers at once" (`addGroupSheet`) for training, including people not on the roster.
- `airChecks: [{t, psi}]` per dive, logged with 🫧 Air check while in the water. Packet `acMin` (Off/5/10/15) = air-check reminder: beep + buzz once per interval since the last check (or Time In); shown on the card and in the dive bar.
- Packet `staff` = **"Filled out by"** (who is filling out the board; default the person who started it – NOT the dive supervisor, Chief 12/6/2026), `waterTemp`, `vis` (fill blank dive cards). `rosterSheet` on screen; `rosterPage` is page 1 of the packet PDF ("DIVE ROSTER", two dives per block, 12+ rows, emergency numbers footer).
- Team-log drafts get weight, tag # and air checks in the notes.
- Supervisor notebook "D-6" = depth 6 ft → **⬇ Max depth (ft)** on each card (`maxDepth`, also a roster column on screen). DAN tag = the accountability tag handed to the diver (`tag`).
- **📤 Send** (`sendSheet`) on a finished card and "Send the dive board to the divers" under Finish: This dive / All of that diver's dives / Whole board. Diver scopes share their Dive Log PDF + a UDDF file (`boardDive` → `expRow` → `toUddf`); whole board shares roster + every Dive Log. Vitals on by default for one diver, **off** for the whole board (`packetPdf(p,{items, roster, info:false, vitals})` prints "Vitals: left off this copy."). Witness/victim forms are never in a Send. Uses the Web Share API (pick the person in Messages/Mail/AirDrop); no diver emails are stored.
- **Dive supervisor** per dive (`supervisor`): picked on the pre-dive check ("checked and cleared this diver"), **required to save a complete check**; `supDefault` = that dive's supervisor, else the board's `lastSup` (last supervisor picked on this board, synced in `BOARD_HDR`) – never the "Filled out by" name; carried into Next dive (picker in step 2, required). Shown on the card, the Dive Log PDF ("Dive Supervisor"), `checkNote()`, and added to the team-log draft as a "Dive supervisor" person.
- **Next dive decision tree** (`nextDiveSheet`): 1) pre-dive check: **Quick** (nothing changed – the 11 other checks carry over, Air On confirmed with the PSI entered), **Something changed** (chips for the check items + new weight; only those are unchecked and the check sheet opens with them highlighted), or **Full list**. Then 2) air on – tank pressure (skipped on surface-supplied air). Quick/changed need the previous dive's check complete. Stored as `checkMode`, `changed`, `checkBy`, `checkAt`; `checkNote()` prints on the Dive Log PDF under the check list and goes into team-log notes.

## Gas, nitrox, supplied air & dive-safety alerts (added 12/6/2026)
- Team doesn't use nitrox as a department; sometimes on training trips. Cards have **Gas**: Air / EAN32 / EAN36 / other % (22–40), field `o2`. `modFt` (33·(PO2/FO2−1), rounded down), `eadFt` ((D+33)(1−FO2)/0.79−33, rounded up), `po2At`. Limits `PO2_WORK` 1.4 (warning) / `PO2_MAX` 1.6 (alarm), NOAA-style. Gas shows on the card, Dive Log PDF (Tank Number), team-log notes and equipment ("Nitrox").
- **Surface-supplied air**: an option in the card's Gas picker, stored as tank value `SSA` (pseudo-cylinder from `cylById`, never in the Sheet). Time In doesn't need PSI in; no psi used in the team log.
- `diveAlerts(it,p)` = `gasAlerts` (PO2 at max depth) + `siAlerts` (surface interval under 10 min = same dive on the Navy tables). Shown on the card; `raiseAlerts` beeps/buzzes/toasts when depth is entered and at Time In. Alerts warn; they don't lock Time In (Chief: "alert when something is amiss").
- **Dive tables: NOT built yet.** The Chief chose the team's SDI/ERDI card = **U.S. Navy Diving Manual Rev 6** air tables (Table 9-7 NDL + repetitive groups, Table 9-8 residual nitrogen). Numbers must come from a clean source the Chief provides (clear photo of both sides of the card or the Navy Rev 6 Chapter 9 PDF) – never from a summary or the low-res photo. Plan: transcribe twice, check rows are monotonic and NDLs match, then add end-of-dive group, SI credit, RNT and adjusted NDL alerts to `diveAlerts`.

## Shared dive boards (added 12/6/2026 – Chief: "all others able to see the divers in and check them in and out")
- New boards are **shared by default**; others join from Dive board & forms ▸ **Team dive boards** (`listBoards`, polled every 15 s on that screen). A board that was only on one phone can be shared from its status line. Practice copy: boards are shared between tabs of the same browser only (no server).
- Sheet tab **Boards** (created on first use): Board ID, Updated, Rev, Type, Name, Date, Location, In Water, JSON split over 8 columns I–P (`BOARD_CHUNK` 45,000 chars, each chunk prefixed `~` so it is never read as a formula), then **Code** (Q, added v9 – read JSON from I–P only). Board JSON cached 6 h in CacheService. Boards not changed for `BOARD_DAYS` (14) days are removed by `listBoards`.
- What syncs = `boardOf(p)`: header `BOARD_HDR` + dive items only, minus `BOARD_PRIVATE` (vitals). Witness/victim items never sync; `applyBoardOps` (SHARED, runs on both sides) also refuses vitals and `_` keys.
- Phones send small edits: `boardDiff(base, local)` → `boardSync(id, ops, rev, who)` (debounced 250 ms after `putPacket`; `putPacketQuiet` saves without syncing). Server merges under the script lock, bumps `rev`, returns the board; the phone re-applies edits made while the request was out and keeps its own vitals (`mergeBoard`). Every 4 s each shared board polls with no ops (fast path: same rev → `{same:true}`, no lock). `redraw()` waits while someone is typing.
- Rules: **first Time In / Time Out stamp wins** (the other phone gets a toast; `timeInBy`/`timeOutBy` record who stamped). A diver in the water can't be removed, and a board with anyone in the water can't be ended. "End this board for everyone" = `deleteBoard`; other phones are told and keep a local copy. "Remove from this phone" only deletes locally.
- **Joining** (training and incident alike): Team dive boards list on Dive board & forms, a "Dive board in progress – Join/Open" banner on the Overview (boards changed in the last 12 h), and **📲 Invite** on the board's status line = QR code + link `?b=<board id>` (`boardLink`, `inviteSheet`); opening the link signs in if needed and joins (`joinBoard`). Joined incident boards show the case # and divers but never the starting phone's witness/victim forms.
- **4-digit board code** (v9, Chief's request): the server gives each board a random code not used by another live board (`newBoardCode_`) on its first save; `code` is in `BOARD_HDR` but `applyBoardOps` ignores it from phones. Shown big on the board's status line and in Invite (and in the shared-link text). **🔢 Join with a code** box on the Overview and on Dive board & forms (`codeJoinHtml`/`bindCodeJoin`; joins as soon as 4 digits are typed) → `findBoard(code)` → `joinBoard`. Practice copy does the same in `demoBoards`.
- Needs Code.gs API_VERSION 9+ (currently 12) (`boardSync`, `listBoards`, `deleteBoard`, `findBoard` in `API_FNS`). Until the Chief pastes it, phones show "The Apps Script needs the latest Code.gs".
- Tests: `tests/test_share.py` – two browser contexts (two phones) on one board against the real Code.gs served by `tests/gs/gs_server.js` (the gs_mock Sheets stand-in over HTTP); the page is served over http from a temp folder with `sw.js` (file:// pages lose localStorage across reloads, which made the offline-reload step flaky); board checks also in `gs_mock.js`.

## Export to personal dive apps (added 12/6/2026)
- Dive page ▸ "📤 Export to my dive app" and Dive log ▸ "Export my dives" (`exportSheet`): pick the diver (anyone in the water), range (this year / 12 mo / all), narrative on/off (default off when any Mission dive is included).
- **UDDF 3.2** (`toUddf`, SI units: m, K, s; site name + GPS in `divesite`, in-water teammates as `buddy`, air temp, surface interval, greatest depth, duration, water temp, visibility; weather, tide, water type, entry, current, cylinder/gas used, EGS, equipment, support and narrative in `notes`). No samples (no computer profile). **CSV** (`toCsv`, 31 imperial columns, BOM). **Text** (`toText`) for apps you type into. Files go out via the Web Share API, else download.
- On-scene: packet "Use my location" also runs `getConditions` and stores `p.cond`; `condFill()` puts air/water temp, wind, tide times, weather boxes, tide state and sources into every dive card (blanks only), new divers and next dives. `diveFromForm` carries weather, tide, wtSource and wxSource into the team-log draft.

## Offline (added 12/6/2026 – divers work at lakes and on boats with no signal)
- `sw.js` (repo root, scope covers `sandbox/`): **network first** with a 5 s limit, then the saved copy; saved under the path without the query, so `?c=`/`?b=`/`?v=` links open offline. Fonts saved on first use. Google (Apps Script) calls are never cached by it. Bump `CACHE` in sw.js only if the shell files list changes.
- `load()` keeps the last good `getData` in localStorage `sfrdive_lastdata_v1` (Live only); with no signal the app shows that (`S.stale` = when it was loaded) and says so. Network failures in `gas()` become `OFFLINE_MSG`.
- Dive boards work fully offline (they live on the phone). Shared boards keep trying every 4 s; the status line says "No signal – N changes will send when the signal is back"; the `online` event syncs right away. Other saves (logging a fill, the team dive log) still need a signal.
- Tests: `tests/test_offline.py` (serves the repo root on localhost, goes offline, opens both copies and uses the board); offline phone in `tests/test_share.py`.

## Other agencies (added 12/6/2026)
- Divers from Berkeley County Sheriff's Office (BCSO), Dorchester County Sheriff's Office (DCSO), SC DNR (SCDNR) and others dive with the team. Anyone not on the roster is stored as **"Name (AGENCY)"** everywhere (board, roster, PDF, team log, exports) – no new Sheet columns. `AGENCIES` list + "Other agency…" free text; `splitAgency()` reads it back.
- Every person picker (`personSelect` + `pickVal`/`bindPicks`; the team-log person card uses `otherFields('data-po','x')`) offers the roster, then an **Other agencies** group (`guestList()`: names remembered on this phone in `sfrdive_guests` + anyone on boards or in the team log not on the roster), then "Someone else – other agency…" (name + agency). An outside **diver** must have an agency on the dive board (Add a diver, Add several – typed names share one agency picker).

## Dark mode (added 12/6/2026)
- Menu ▸ Appearance: Auto (follows the phone) / Light / Dark, saved in localStorage `sfrdive_theme`; `applyTheme()` sets `html[data-theme]`. Dark CSS is inside `@media screen` so printouts stay black on white. Menu binds every `[data-go]`, so the dive bar uses `data-dgo`.

## Roadmap (from the project brief)
Next: storage spots; weekly issued-equipment checks and quarterly inventory (SOG 300.17 Equipment A & F); scene survey form (when the department's form is provided); dive-computer file uploads. (Regulator / full-face mask / drysuit service dates are covered by gear service intervals.)
