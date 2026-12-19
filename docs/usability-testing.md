# Of Course — Usability Testing Kit (Final Defense)

**Version 2.0 — Revised Edition · Issued 2026-12-20 · Supersedes version 1**

Bu sənəd universitet müdafiəsi öncəsi **real istifadəçi testləri** üçün hazırlanıb.
Ən azı **10 real iştirakçı** ilə keçirilməlidir. Nəticələr şablonlara yazılır —
uydurma rəy QADAĞANDIR, yalnız real testdən alınan məlumat qeyd olunur.

> **STATUS:** No usability testing has been conducted with this kit yet.
> This is a plan plus recording templates, not a report. All result fields are
> intentionally blank. Never present planned tests as completed tests.

Professional kit (printable forms, bilingual consent statement, companion
recording workbook): `docs/Of_Course_Usability_Testing_Kit.docx` /
`docs/Of_Course_Usability_Recording_Workbook.xlsx`.

---

## Testing objectives (preserved from v1, stated explicitly)

- **O1** — First-time users can register, add skills, and navigate without help.
- **O2** — Every defense feature (learning goals, badges, wallet date filter,
  report & safety, dark mode, admin analytics) is usable by its intended audience.
- **O3** — Usability problems are found, classified (BLOCKER/MAJOR/MINOR), and retested before the defense.
- **O4** — Task success, assistance, times, and satisfaction are quantified from real data only.
- **O5** — The final report distinguishes planned / completed / verified / outstanding.

Scope: moderated task-based usability of the deployed web app (desktop + mobile),
UI languages az/en/ru/tr. Out of scope: performance, security (separate audits), video-call quality.

## Key revisions from version 1

1. **Scale corrected:** 1 = strongly disagree … 5 = strongly agree (v1 was reversed — never mix the two).
2. **10 Likert + 5 open-ended questions** (v1 had 6 + 4).
3. **T6 "3 clicks" threshold removed** — per-transition clicks/times are recorded; baselines only after real data.
4. **T8 is for the designated admin tester only** — regular participants do **T8-ALT**; T8 is never averaged as a rate.
5. **NOT ATTEMPTED added** as a 4th result category with explicit definitions of "attempted" and "assistance".
6. **v1's undefined "ORTALAMA T1…T8" replaced** by category rates + an explicitly defined optional Task Success Score.
7. **T2 deadline = exactly 7 calendar days** after the test date (v1 said "next week").
8. **T4 boundary defined:** last 7 calendar days = test date − 6 → test date, end-of-day inclusive; empty-state check added.
9. **T5 target fixed:** only the designated TEST-TARGET-01 account may be reported; sender accounts are rotated because `submit_report` is rate-limited to **5 reports/hour/account** (migration 06).
10. **Consent statement added** (bilingual, printable in the docx kit).
11. **Problem records gained expected/actual, developer, and retest fields** — FIXED requires a passed retest.
12. **Migrations verified against the live schema** instead of assuming a count; admin SQL only with authorization + reviewed procedure.

---

## 1. Participants, roles and consent

- ≥ 10 real, voluntary participants, one individual moderated session each (~45–60 min).
- Each participant uses their own test account (created in T1).
- **No participant receives admin privileges.** The only admin account is the designated tester **ADM-01**.
- Participants are recorded as numbers **P01–P10** (never names); device type (desktop/mobile) is recorded.
- Signed consent (in the docx kit) is required before each session: purpose, what is recorded,
  screen-recording notice, use in the university project, and the right to stop at any time.

| Account | Role | Admin? | Used in |
|---|---|---|---|
| P01–P10 | Regular participants | No | T1–T7, T8-ALT, questionnaire |
| MOD-01 | Moderator (test lead) | No | all sessions |
| ADM-01 | Designated admin tester | **Yes** | T8 only |
| TEST-TEACH-01 | Test teacher ("Python Basics") | No | T8-ALT |
| TEST-ACH-01 | Known badge state (truth table!) | No | T3 |
| TEST-WALLET-01 | Seeded wallet history | No | T4 |
| TEST-REPORT-01/02/03 | Report senders (rotate: 5 reports/hour/account) | No | T5 |
| TEST-TARGET-01 | Report target (the only reportable account) | No | T5 |

Passwords live in the team password manager — never in documents, the workbook, or the repo.

## 2. Test tasks

Every task: read the instruction verbatim (EN + AZ below), record result / time / clicks / assistance.
Moderators never lead participants to the correct answer.

**T1 — Registration and Skills** · EN: "Register on the Of Course platform, then add two skills to
your profile: one skill you can teach, and one skill you want to learn." ·
AZ: "Of Course platformasında qeydiyyatdan keç, sonra profilində iki bacarıq əlavə et: birini öyrədə biləcəyin, birini öyrənmək istədiyin."
*Preconditions verified in the codebase: Turnstile captcha + Terms/Privacy consent window appear at signup;
adding skills and sending lesson requests require a **confirmed email** (RLS policy, migration 09) — record the
email-confirmation state and prepare inbox access.* Success: both skills appear in the profile with the correct type.

**T2 — Learning Goals** · EN: create the goal "Complete 3 Python lessons", lessons = 3,
deadline = **exactly 7 calendar days after the test date** (moderator states the exact date). ·
AZ: "Profilində '3 Python dərsi tamamla' təlim məqsədini yarat. Son tarixi [dəqiq tarix] və dərs sayını 3 təyin et."
Success: goal visible, progress **0%** (0/3), deadline exact.

**T3 — Achievements and Badges** · EN: find the achievements section, explain which badges are earned,
which are locked and why; then compare with TEST-ACH-01. ·
AZ: "Profilində nailiyyətlər bölməsini tap. Badge-lərə bax və hansıların qazanıldığını, hansılarının kilidli olduğunu və səbəbini izah et."
Success: earned vs locked distinguishable; locked progress visible (e.g. Skill Explorer 2/3 after T1); participant explains ≥1 unlock condition.
Badge state is computed server-side from real records (migration 30) — prepare TEST-ACH-01 through real data and record the truth table.

**T4 — Credit History** · EN: filter the wallet for the **last seven calendar days** (start = test date − 6,
end = test date, end-of-day inclusive — verified server-side); state the exact dates; then set a guaranteed-empty period. ·
AZ: "Pulqabını aç və tarix filtrindən istifadə edərək son 7 təqvim gününün əməliyyatlarını göstər. Seçdiyin dəqiq tarixləri moderatora de."
Success: boundary transactions included/excluded correctly; empty state displayed appropriately.
TEST-WALLET-01 truth table must include transactions **on both boundary dates** and one older than the window.

**T5 — Report & Safety** · EN: open the profile of the account the moderator gives you and report it
with category **Spam**. · AZ: "Moderatorun sana verdiyi hesabın profilinə aç və həmin hesabı 'Spam' kateqoriyası ilə şikayət et."
Only **TEST-TARGET-01** may be reported — never a real user. Rotate TEST-REPORT-01/02/03 (or use staging with the participant's own account).
Success: confirmation appears; report stored (admin list, category Spam, status pending); visible to admins only;
internal moderation notes invisible to ordinary users (RLS, migration 32). Resolve test reports right after each session.

**T6 — Navigation** · EN: Skills → My Sessions → Wallet → Profile, announcing each arrival. ·
AZ: "Bacarıqlar səhifəsindən başlayaraq ardıcıl bu səhifələri aç: Seanslarım, Pulqabı, Profil."
Record **clicks and seconds per transition separately** (3 transitions). No total-click threshold — record actuals first.

**T7 — Dark Mode** · EN: switch to dark mode, inspect Profile / Wallet / My Sessions. ·
AZ: "Platformanı qaranlıq rejimə keçir, sonra Profil, Pulqabı və Seanslarım səhifələrinə bax."
Success: text readable, controls visible, no significant contrast problems, theme consistent across the three pages and persistent.

**T8 — Admin Analytics (ADM-01 only)** · open `/admin/analytics`, select **"This Year"**, verify KPI cards
and all four charts update, export **CSV**, open the file and verify contents match the selected period
(header range + KPI spot-checks; series dates inside the period; UTF-8 opens correctly).
Note: ranges > 92 days aggregate weekly **by design** — verify values, not daily granularity.
Single verification, excluded from aggregate rates. Negative check (done in preparation): a regular account sees an admin-only notice.

**T8-ALT — Lesson Request Flow (regular participants, instead of T8)** · EN: find the test teacher's
"Python Basics" skill on the Skills page, send a lesson request, confirm it appears on the Requests page
with status Pending. · AZ: "Bacarıqlar səhifəsində test müəlliminin 'Python Basics' bacarığını tap və dərs tələbi göndər.
Sonra İstəklər səhifəsində tələbin 'Gözləyir' statusu ilə göründüyünü təsdiq et."
Verified in the codebase: no credit is held at request time, so a fresh 0-credit account can complete this;
confirmed email required; overlapping time slots are refused by design (not a defect).
TEST-TEACH-01 declines the requests during cleanup.

## 3. Test execution record

One record per task per participant, filled during the session:

```
Participant #: ___   Task: T___   Date: ___
Result: [ SUCCESSFUL / SUCCESSFUL WITH ASSISTANCE / UNSUCCESSFUL / NOT ATTEMPTED ]
Completion time: ___ seconds   Moderator assistance: Yes / No   Clicks: ___
Notes (observed problems, search path, quotes): ___
```

Definitions (binding):

- **Assistance** = any moderator intervention beyond reading the instruction and neutral prompts
  ("What would you try?"). Pointing, naming menus, explaining terminology → result becomes SUCCESSFUL WITH ASSISTANCE.
- **Click** = one discrete click/tap that operates the UI (scrolling doesn't count).
- **Completion time** = end of instruction → participant indicates done; environment waits (confirmation email) are paused and noted.
- **Attempted** = participant began the task. NOT ATTEMPTED only if not started (reference the blocking problem ID).
- If a known BLOCKER prevents later participants from attempting a task: NOT ATTEMPTED + blocker ID in notes.

Session cover sheet fields (workbook `Participants` sheet): session/participant no., date, times,
location, device, browser/OS, UI language, first-time user, consent signed, screen-recording OK, think-aloud, moderator.

## 4. Post-test questionnaire (after ALL tasks)

**Scale (corrected): 1 = Strongly disagree (Tam razı deyiləm) · 2 = Disagree (Razı deyiləm) ·
3 = Neutral (Nötr) · 4 = Agree (Razıyam) · 5 = Strongly agree (Tam razıyam).**

1. Registration was easy. / Qeydiyyat prosesi asan idi.
2. Creating a learning goal was easy. / Təlim məqsədi yaratmaq asan idi.
3. Achievements and badges were understandable. / Nailiyyətlər və badge-lər aydın idi.
4. Credit history was easy to understand. / Kredit tarixçəsi başa düşüləndir.
5. Finding and submitting a report was easy. / Şikayəti tapıb göndərmək asan idi.
6. Navigation between pages was clear. / Səhifələr arasında naviqasiya aydın idi.
7. Dark mode was comfortable to use. / Qaranlıq rejimdən istifadə rahat idi.
8. The platform's overall design was visually consistent. / Platformanın ümumi dizaynı vizual olaraq ardıcıl idi.
9. I understood how the credit exchange system works. / Kredit mübadiləsi sisteminin necə işlədiyini başa düşdüm.
10. I would consider using Of Course again. / Of Course-u yenidən istifadə etməyi düşünərdim.

Open-ended (record verbatim): two features liked most · most confusing part · errors encountered ·
what to improve · overall impression (1–10).

Rules: administer only after all tasks; no influencing; honest answers welcome — no forced positive feedback;
skipped questions stay skipped (reduce N, never impute).

## 5. Results calculation

Per task T: S / SA / U / NA counts; **Attempted A = S + SA + U**. All rates use attempted tasks only:

- Success rate = S / A · Completion rate = (S + SA) / A · With-assistance rate = SA / A · Unsuccessful rate = U / A
- NOT ATTEMPTED is a count, never a rate.
- Optional **Task Success Score** (defined rubric): TSS = (S + 0.5 × SA) / A — always reported next to the raw counts.
- Times: **median primary**; mean only with n ≥ 5; unsuccessful attempts excluded from time stats (kept in notes).
- T8: single-admin verification, excluded from all aggregate rates.
- Questionnaire: per-question mean (1 decimal) + valid N; overall mean across all valid answers; open-ended verbatim, themed only after collection.
- No imputation of missing data. The questionnaire is a custom instrument (not SUS) — describe it as such.

The companion workbook (`Of_Course_Usability_Recording_Workbook.xlsx`) computes all of this automatically;
its `Review` sheet must show PASS for every check before results are used.

## 6. Problem tracking

```
Problem ID: P-___ | Date: ___ | Participant #: ___ | Task: T___
Description / Expected / Actual:
Severity: [ BLOCKER / MAJOR / MINOR ]  Status: [ OPEN / FIXED / DEFERRED ]
Evidence (P-NNN_01.png …): ___  Assigned developer: ___
Retest date: ___  Retest result: [ Passed / Failed ]  Retested by: ___
```

- **BLOCKER** prevents a core task (cannot register, skills fail, wallet wrong, report fails, analytics unreachable).
- **MAJOR** significantly affects usability with a workaround (deadline off, filter off-by-one, toggle hard to find, CSV export fails).
- **MINOR** small visual inconvenience (typos, single-control contrast, alignment).
- **A problem may be marked FIXED only after a passed retest** (retest fields are part of the record).
- DEFERRED needs a reason and a defense-impact note. Duplicates merge into the first ID.

## 7. Improvement log

| Date | Problem ID | Original issue | Implemented correction | Affected file or component | Developer | Retest result |
|---|---|---|---|---|---|---|
| | | | | | | |

Every row references a real observed problem (ID), names the actual file or DB object changed,
and is complete only when the retest result is filled.

## 8. Test preparation checklist

- [ ] **A. Environment**: deployed app reachable; current build has all defense features; `/admin/analytics` protected (admin yes / regular no); all 4 languages work.
- [ ] **B. Database**: live schema inspected against the repo's `src/database/*.sql` list (never assume a count); per-task objects exist (achievements/learning_goals/credit_transactions+get_wallet_history/user_reports+report_notes/get_admin_analytics/lesson_requests); RLS spot-checks with a regular account; **no admin SQL against production without authorization + a reviewed procedure + change log**; record email-confirmation state and the 5-reports/hour constraint.
- [ ] **C. Accounts**: all registry accounts exist; ADM-01 is the **only** admin; credentials in the password manager; TEST-TEACH-01 offers "Python Basics"; TEST-TARGET-01 profile accessible.
- [ ] **D. Test data**: TEST-WALLET-01 truth table (boundary + older + empty period); TEST-ACH-01 badge truth table; report sender rotation plan; T2 deadline dates computed per session day.
- [ ] **E. Safety**: reports target TEST-TARGET-01 only; no real personal data in test accounts; consent forms printed; recording setup matches consent.
- [ ] **F. Logistics**: device mix (≥4 desktop, ≥4 mobile target); timing tool; printed forms; quiet environment; voluntary participants scheduled.
- [ ] **G. Dry-run**: one pilot session (not counted); every task possible on the current build (or recorded substitution); estimates revised; workbook tested.

## 9. Final usability test report — structure

1. Testing objective · 2. Testing environment (URL, build, browsers/OS, devices, languages, staging/production, dates)
3. Participant overview (numbers only) · 4. Methodology (+ every deviation with a reason)
5. Task completion results (worksheets + T6 transitions + T8 verification) · 6. Questionnaire results
7. Main usability problems (by severity) · 8. Changes implemented · 9. Retesting results
10. Remaining limitations · 11. Conclusion (numbers traceable to records only).

The report must distinguish **planned / completed / verified / outstanding**. Every number must trace to a
filled record; unfilled items are outstanding. Known structural limitations (small voluntary sample, one
session per participant, custom questionnaire ≠ SUS, single-admin T8, build-dependent evidence) are stated
up front in the kit and repeated in the report.

## 10. Post-test cleanup

After each session: resolve test reports (admin note "usability test — test data"); TEST-TEACH-01 declines
test requests; restore TEST-ACH-01 / TEST-WALLET-01 to truth-table state; file records + consent form securely.
After all sessions: complete FIX retests; archive evidence + workbook + report as the defense package;
apply the consent retention rule; never delete production data without authorization; keep participant
records anonymized (numbers only).

---

*Bu sənəd v1-i əvəz edir. Yalnız real testdən alınan məlumat qeyd oluna bilər — planı tamamlanmış test kimi təqdim etmək QADAĞANDIR.*
