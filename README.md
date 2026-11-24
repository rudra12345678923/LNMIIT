# LNMIIT · Course information platform

A chatbot-first platform for LNMIIT students and faculty. Phase 1: ask for any
course's **Course Information Form (CIF)** in plain language ("give me the CIF of
DSA", "syllabus of OS", "evaluation scheme of CN") and get it back as a rich,
tabbed card, plus a searchable course catalogue and a printable full-CIF page.

> The course data is the department's real CIFs: 58 forms in `data/cifs/`
> (`cifs.json` is the structured extraction, `<code>.pdf` the original pages).
> On first run they are loaded into the knowledge graph automatically.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
```

## What's in it

| Route | What it does |
| --- | --- |
| `/` | Chat assistant. Understands course names, short names (DSA, OS, DBMS, ML…), codes and small typos; can jump to a section (syllabus, outcomes, evaluation, books), answer prerequisites/credits, and list courses by semester or department. History is kept in the browser. |
| `/courses` | Course catalogue with search, department chips and semester filter. |
| `/courses/[code]` | Full CIF document with section navigation and Print / Save as PDF. |
| `/faculty` | Faculty view: CIF status overview and a placeholder for CIF upload. |
| `/accreditation` | Faculty: NBA/NAAC workspace. CO-PO mapping suggested from each CIF (Claude with an API key, rules without), assessments with question-to-CO tags and marks (paste from Excel), CO and PO attainment, and a printable attainment report with an action plan. |
| `/feedback` | Students: course exit survey, rated per course outcome. Feeds the indirect attainment. |
| `/attendance` | Faculty: rotating QR code (new code every 15 s) and a 6-letter code, live roster, register with 75% flags and CSV export. Students: type or scan the code, see their % and how many classes they need to recover. `/attendance/check-in` is where the QR points. |
| `/tutor` | Students: course tutor that answers doubts from the course's CIF and classroom posts, plus practice quizzes (scores count as study time). Faculty ("Student doubts"): confirm or correct answers, most-asked topics, weakest quiz topics. |
| `/progress` | Faculty now also get an **early-warning** panel: attendance, study, marks and quiz scores combined, with a "Check in" message the student sees. |

Student / Faculty switch and dark mode live in the sidebar.

## Structure (built to grow)

```
src/
  lib/types.ts          CIF + chat message types (the contract everything shares)
  data/cifs.ts          Old sample CIFs (no longer loaded)
  lib/search.ts         Course matching (codes, aliases, fuzzy title match)
  lib/assistant.ts      respond(query, role) → the chatbot "brain" (async, swappable)
  components/
    app-shell.tsx       Sidebar, role switch, theme, data-driven NAV list
    chat.tsx            Chat UI
    cif.tsx             CIF building blocks (card, sections, badges, charts)
    cif-document.tsx    Full printable CIF page
    course-catalogue.tsx
    faculty-dashboard.tsx
```

### Next steps this is ready for
- **Real CIFs**: parse the official PDFs/DOCX into the `CIF` shape (or store them in a DB) and keep `getCif`/`CIFS` as the access layer.
- **LLM answers**: replace the body of `respond()` in `src/lib/assistant.ts` with a call to an API route that does retrieval over the CIFs. The UI doesn't change.
- **New modules** (timetable, notices, exams): add a page and one entry in `NAV` in `app-shell.tsx`.
- **Login**: swap the role switch for real auth (e.g. LNMIIT Google sign-in).

## Knowledge graph (Open Knowledge Format)

Course data lives in `knowledge/` as an [OKF v0.3](https://github.com/open-knowledge-format/open-knowledge-format) bundle: one Markdown file per course, syllabus unit, topic, outcome, book, department and classroom, connected by ordinary Markdown links. The heading a link sits under names the relationship (see `knowledge/index.md`). The app reads courses from this bundle, and the chat answers prerequisite chains, "which courses cover X" and "which courses use book Y" by walking the links.

Adding CIFs:

- **Share it in a classroom** (faculty → classroom → Attach). Any PDF/DOCX that is a CIF is read, added to the graph and linked to that classroom.
- **Bulk:** `npm run ingest -- path\to\cif-folder` (add `--classroom <id> "<name>"` to link them).
- **Google Classroom:** `POST /api/webhooks/classroom` (stub until Google sign-in is added).

Set `ANTHROPIC_API_KEY` in `.env.local` to have Claude read the forms; without it a rule-based reader is used and courses are marked "Needs review". Faculty can mark concepts as reviewed in the Knowledge graph page (recorded as OKF `verified` events). `npm run seed:okf` (re)imports the real CIFs from `data/cifs/`, replacing the old sample courses if a bundle still has them.

## Google connectors (Composio)

`/connectors` connects real Gmail, Google Drive, Calendar and Classroom accounts through [Composio](https://composio.dev). Composio hosts the Google sign-in and keeps the tokens; the app only calls it from server routes in `src/app/api/connectors`, so the key never reaches the browser.

1. Put your key in `.env.local`: `COMPOSIO_API_KEY=...` (see `.env.example`).
2. Restart `npm run dev`, open `/connectors`, and press **Connect with Google** on a card.
3. Once connected, **Latest emails** / **Recently changed files** / **Coming up** run a read-only call to prove it works.

The signed-in email (mocked per role for now) is the Composio user id. Without a key the page falls back to sample data.
