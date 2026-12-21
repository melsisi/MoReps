# MoReps

**One Mo rep.**

A mobile-first personal training app for Club Studio Irvine / Jeffrey Rd, with three machine lifting days, two class days, and additional Tuesday volleyball. The earlier home and playground exercises and logs remain available. No build step, runtime dependencies, external fonts, analytics, or paid services.

## Use locally

Requires Node.js 22 or newer:

```sh
npm start
```

Open http://localhost:4173. To test on a phone on the same Wi-Fi, open `http://YOUR_COMPUTER_LAN_IP:4173`. The server listens on all local network interfaces. Offline installation requires HTTPS (or localhost), so use the published GitHub Pages URL for home-screen installation.

```sh
npm test
```

## Publish for free on GitHub Pages

1. Put this folder’s contents in a GitHub repository on the `main` branch.
2. In the repository, choose **Settings → Pages → Source → GitHub Actions**.
3. Push to `main`, or run **Publish MoReps to GitHub Pages** from the Actions tab.
4. Open `https://YOUR_USERNAME.github.io/YOUR_REPOSITORY/` on your phone.
5. On iPhone, open in Safari and choose **Share → Add to Home Screen**.

The included workflow runs the data tests and publishes only the app files. All asset paths are relative, so a repository subpath works. No token belongs in the source. On GitHub Free, Pages uses a public source repository. The program is in `data.mjs`. Age, height, body weight, and personal activity logs are not bundled into the public app; enter weight on your device or import your existing backup.

## What works

- Responsive dashboard and weekly schedule, with three machine strength sessions, two classes, Tuesday volleyball, and weekend recovery.
- Original animated SVG joint diagrams for all 38 available movements; individual cues, pause/play, and reduced-motion support. These are illustrative movement guides, not motion capture or form assessments.
- Guided workouts: manual reps/seconds and load entry, each-side reminders, set checkmarks, two-minute rest timers, extra rest, undo, skip, partial-session saves, and reload-safe resume.
- Build is the default intensity: full planned sets, usually 1–2 clean reps in reserve on strength movements. Foundation uses two sets in weeks 1–2. Rep ranges and instructions explain when to add resistance. Workloads are not medically assessed or automatically personalized from wearable data.
- XP, levels, earned milestones, actual activity-minute charts, XP history, session journal, weight tracking, and protein logs.
- Recovery gets credit. No punishment streak, weight-gain XP, maximum-heart-rate challenge, or reward for overfilling the protein goal.
- Data export/import with review before replacement. Offline shell with a service worker and installable manifest.

## Data and boundaries

Progress is stored under the original `kinetic.v1` key in this browser’s localStorage so the MoReps rename preserves existing logs and rewards. Backups exported before the rename remain compatible. It stays local unless you enable the optional encrypted GitHub backup. That feature sends ciphertext to one file in this public repository; it does not merge devices automatically. Changing origin, browser, or phone creates a separate data store. Clearing site data removes progress, so export backups. Restore replaces the device’s current data; it does not merge it. XP is derived from saved logs. Deleting a food entry does not revoke a protein reward already earned that day, and adding it again cannot award a second bonus.

The public site has no app account or backend. Optional repo backup uses a GitHub token entered by you. There is no Apple Watch / HealthKit integration. Charts start with zero recorded activity and no assumed body weight. An existing baseline from a local backup is preserved. No sample workouts are mixed into actual progress.

Exercise load fields mean the label shown (usually per dumbbell). Row repetitions are per side; split-squat repetitions are per leg. Training-load totals count paired dumbbells and sides and exclude unloaded/bodyweight moves and timed carries (seconds are not repetitions). They are an equipment-volume metric, not a measurement of muscle gain or exercise quality. Session minutes are elapsed time, including rest.

After changing offline assets, increment the cache version in `sw.js` before publishing. The service worker uses network-first requests with an offline cache fallback. Rest countdowns use absolute timestamps; sounds may be silenced or delayed if iOS suspends the browser. Timers do not send notifications while the app is closed.

Training sources are linked in **Your setup → Program notes & sources**. A first 8-week block is a starting program, to be refined from actual recovery and performance.

## Build mode, exercise choices, and work timers

- Six-move workouts include alternating curls, single-arm rows, push-ups, pull-up/knee-tuck combinations, plate-held rotational lunges, lateral bounds and high-knee farmer carries. The library also includes stable-platform step-ups, suitcase marches, bear shoulder taps, kickstand RDLs, supported pull-ups, and unloaded lateral steps. Use same-focus swaps in the player before logging the first set.
- Step-ups require a fixed, non-slip platform; no bench is assumed. Rotational lunges hold a plate on firm ground. Start bounds unloaded and finish before technique deteriorates. Advanced hanging combinations have supported alternatives.
- Timed sets have start/pause/resume/reset, reload-safe deadlines, explicit side changes for unilateral work, and manual logging after completion. Timer completion itself never awards XP or logs work. Set the actual duration manually after resetting if you finish early. Sounds require an open, awake browser; background iOS notifications are not implemented.
- Active workouts save their exercise IDs and set targets. New training modes and programme edits apply to the next workout. Pre-update active workouts retain the legacy plan. Logs, rewards, and backups remain compatible.
- Carry seconds are excluded from repetition-based load volume. Rest remains two minutes, extendable. Follow the Train page effort and progression guidance; soreness is not a training target.

## Club Studio mode (1.2)

- Lift Monday (full body), Wednesday (upper), Thursday (lower). Easy 8-minute run/walk finishers are optional and skipping them does not cancel strength completion.
- Tuesday CS4 12:15–13:05 plus evening volleyball. Friday heated Yoga Sculpt 12:15; allow until 13:05. These are reference listings checked December 1, 2026, not reservations or a live schedule feed. Recheck after December 7. Yoga Sculpt has conflicting published lengths (45 minutes in the listing, 50 in the FAQ); allow 50 and confirm when booking. No matching weekday boxing slot was found.
- Start preference: 10:00 exactly, or 11:15 onward; class cutoff 13:05, lifting cutoff 13:00. Machine availability is unverified: the catalog contains common machine patterns, not a claimed inventory of the club.
- Each exact machine has its own identity, unit, uniform stack increment, minimum/maximum labels and setup notes. First-use submaximal trials start at the minimum and stop after three trials. A conservative starting point can take multiple later sessions to refine. Staff must check fit/technique; no 1RM testing or machine-to-machine load conversion.
- Working load is prescribed and effort is required. Low reps or form-limit effort reduce the next load. Two completed exposures at the top of the rep range earn one increment only if it is at most 10%; larger stack jumps need an approved smaller increment. Profile updates apply when saving a workout so undo does not duplicate progression.
- Machine data and prescriptions survive reloads and JSON backups. Old active workouts preserve their old exercise list. Load volume normalizes kg to lb; pin labels still are not comparable between machines.
- Live Apple Watch/AirPods HR is not implemented in the website. HealthKit requires a native app and user authorization. The UI clearly reports no connection and directs users to Apple Workout/Fitness. No heart data is generated. Optional manual Watch pulse check-ins are stored on this device and in exported backups, and included in encrypted repo backup when enabled; age is optional for a 50–70% age-estimated aerobic reference. Lifting has no pulse target.

## Encrypted repository backup (1.3)

In Your setup, choose Set up repo backup. Use a strong, unique password of at least 12 characters and a fine-grained GitHub token restricted to this repository with Contents read/write permission. GitHub scopes this token to repo contents, not a single path. The user reviews and approves the first upload in the app. **No real backup file is created just by installing this feature.**

The only remote backup path is `backups/moreps.enc.json` on `main`. AES-256-GCM encryption happens before sending; PBKDF2-SHA256 uses 600,000 iterations, a new 16-byte salt and 12-byte IV per encryption. Workout, food, weight, machine and manual pulse records are inside the ciphertext. The password is held only in memory. The GitHub token is stored separately on this device encrypted with the same password; neither credential is in app records, manual exports or the repo backup. GitHub sees ciphertext, commit timestamps, file size and the account making the commit; history retains old encrypted versions. A lost password cannot be recovered.

Unlock after reopening the app and review the local/repo copies. Approved automatic backups run about 30 seconds after changes while the app is open. Closing or suspending the app before upload can leave changes pending. Errors pause automatic backup; local saving continues. Check the last confirmed upload time or use Back up now. This does not provide guaranteed background backup.

Restore reads and decrypts the current file, validates the app state and shows the existing replacement review; current local data can be exported first. Restoring replaces local records. Another device changing the GitHub file causes a conflict and pauses uploads instead of silently overwriting. Reconnect/unlock to review the newer copy and choose restore or explicit replacement. Disconnecting forgets local credentials, but does not delete the remote file or revoke the GitHub token. Revoke expired/unwanted tokens in GitHub settings.

The encrypted envelope is bounded to 15 MB and its decrypted app state to 10 MB on write. Large GitHub files are fetched by their immutable blob SHA. Backups use a serial write, GitHub SHA conflict protection, a 20-second request timeout, no cookies, and no raw health data in commit messages. The Pages workflow ignores changes only to the backup path and excludes backups from its site artifact.

## Integrated Coach (1.4)

Today and Train include **Your Mo Coach**; Progress adds a weekly coaching review. The Coach is an on-device set of transparent rules using saved logs and check-ins. It is not a live AI chat, medical assessment, or automatic connection to this conversation. Research references are linked in the app; future research is not fetched automatically.

- Set up the balanced-growth, return-to-lifting profile once. Pain/restrictions and protein-habit answers are required, never inferred. Start each gym workout with energy, sleep, recovery and pain answers. Reported restrictions or current pain stop the general coached prescription. Existing active workouts keep their original targets.
- The return phase lasts six qualifying completed coached visits after enrollment, at most one per day. A qualifying visit completes prescribed work on at least two strength movements. Old logs, calibration-only visits and partial sessions do not advance it. Return targets normally use two sets per move and about three clean reps in reserve. Advancing a calendar week cannot increase this workload.
- After return, normal-day targets can add a set on familiar machines after two comparable completed exposures on the exact machine, unit and load, with controlled feedback. At most two new one-set target increases are introduced across 14 days, capped at three sets per move. New loads, provisional calibration, pending pin trials, pain, poor recovery, repeated gentle check-ins and two recently logged hard activities prevent a new target increase. Foundation keeps two sets. Changing machine during a session caps that move at two coached sets. These are conservative product heuristics, not validated physiological cutoffs.
- Each untimed strength set has a rep target and short reason alongside the saved machine/load. Effort is one tap; return-phase labels distinguish 4+ reps left from the target of about three. Machine load progression is computed on session save; undo restores a changed within-session load. Home/bodyweight load selection remains manual.
- Three easy calibration trials save a **provisional** load. The next visit on another day continues with a fresh bounded trial allowance. Trial counts persist across reloads, limited to three per machine per day. A larger regular pin jump opens a review: keep the old load, choose another machine, or confirm staff checked that exact proposed pin. The checked trial authorizes only that pin and returns to the earlier load if too hard. No maximum-lift testing.
- Pain stops create durable movement holds. Review requires explicit acknowledgment after addressing the issue and restarts machine calibration lightly. Check-ins, holds, profile, frozen targets and protein habits survive reload, JSON export/import and encrypted repo backup.
- Activity logs can include actual perceived effort from 1 to 10. Weekly review shows direct logged sets by muscle, comparable same-machine rep totals, reported class effort and the average of available weigh-ins over seven days. It does not infer muscle gained or convert class minutes to strength sets. Reversible protein meal checkmarks invent neither grams nor XP.

Validation covers onboarding and pain gating, exposure-counted return phases, bounded volume changes, machine identity changes, the former calibration dead end, checked pin trials, rep targets, undo/reload, backup compatibility and meal habits.

## Shoulder priority and dark theme (1.5)

- The app uses a dark forest palette with lime actions, high-contrast movement diagrams and readable charts. Layout, timers, logs and backup controls stay familiar.
- Monday starts with lateral raises. Wednesday starts with shoulder press. Thursday adds a rear-delt fly machine pattern with a one-set introduction, an original animated guide and 12–20 rep targets. Actual club equipment remains unverified; skip unavailable machines and ask staff for a suitable alternative. Omit the optional run before shortening rest to fit an hour.
- The Coach favors shoulder slots within its existing rolling progression budget. Shoulder slots cap at two sets. Thursday lateral raises appear initially as one set only after the return phase, two clean comparable rear-delt and lateral exposures, suitable recovery and available budget. Their set-count history is separate from Monday; exact-machine load history is shared. First introduction and later increases consume budget. Changing machine removes a newly introduced optional slot for that visit, or reduces an established Thursday slot to one set.
- Lateral and rear-delt calibration use 12–20 reps; pressing keeps 8–12. Older unfinished workouts retain their saved rep ranges and targets; missing legacy gym plans migrate to the former lineup. Existing logs remain compatible with export/import and encrypted repo backups.
- Progress splits direct shoulder work into side, rear and overhead-press sets. No wrist-joint enlargement program, milestone or prediction is added.


## Clear progression and Coach actions (1.5.1)

The Coach card starts or resumes the suggested lifting session directly. A separate Progress & reasons view shows why each saved workout does or does not count toward six return visits. The guidance page uses named sections and the same direct start action. Existing visit-count rules and historical data are preserved.

Rep targets compare each set number with the same set number on the latest saved matching-machine/load exposure, rather than using its last tired set for the next first-set target. Hard or below-range current sets suppress the push, and targets remain bounded by the saved range. Weight progression still runs independently of the return-visit count. Session summaries and journal details save and show each machine load decision. Green load panels, selected effort cards and action buttons explicitly use dark text.
