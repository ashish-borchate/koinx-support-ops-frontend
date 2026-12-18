# Training Dashboard v2 — deploy checklist (18 Dec 2026)

**Prod:** https://koinx-support-ops-frontend.onrender.com/training/dashboard  
**Backend:** `106b616` · **Frontend:** `218b97d` (bundle verify via `index.html`)

## 0. Fixes

| Item | Status | Notes |
|------|--------|--------|
| Punit Not started + quiz avg | **Done** | Avg = latest scored attempt per **non-lesson** quiz; excludes superseded / lesson-scope (0-score) checks. Status flips on lesson or quiz activity. |
| Crypto Taxation 0/0 lessons | **Partial** | Import re-parents `sectionId`/`moduleId` on update; `POST /api/training/dashboard/repair-outline` for one-time repair. Re-import or repair in prod. |
| Only 1 learner | **Partial** | Dashboard now lists **all enrollments** (senior_agent no longer filtered to agents only). Prod still has **1 row** until **Assign course** / API used. |

## 1–7. Feature checklist

| Area | Done | Not done / follow-up |
|------|------|----------------------|
| 4 KPI tiles + Certified sub-line | ✅ | |
| Needs attention + actions | ✅ | Stuck on lesson 2+ days not in rules yet |
| Learner table filters + pace + module bar | ✅ | |
| Side panel (Call Intelligence width) | ✅ | Extend due, unlock, quiz wrong-answer expand, revoke cert UI |
| Certification flow | Partial | Schema + certify API; profile badge; course “requires certification” admin UI |
| Content insights tab | ✅ | Hardest questions table in API, not full UI table |
| Feedback tab + comment types | ✅ | Manager reply → Answered auto; assignee column partial |
| Assign course + bulk remind | ✅ assign | Bulk remind endpoint uses extended reminder API |

## Screenshots

- `training-dashboard-v2-1440.png` — tiles, needs attention empty state, learners tab

## Playwright gaps (1920, learner panel, comment picker, Feedback tab)

Capture after assigning multiple learners and opening a lesson comment sheet in prod.