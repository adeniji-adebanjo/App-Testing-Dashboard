# App Testing Dashboard

A high-performance, aesthetically rich dashboard for managing software testing lifecycles, specializing in credit bureau applications. This dashboard provides a modular approach to both functional and non-functional testing, with seamless cloud synchronization via Supabase.

## ✨ Features

- **Multi-Project Management**: Effortlessly toggle between different projects, each with its own isolated data, settings, and custom testing tabs.
- **Dynamic Testing Modules**:
  - **Functional Testing**: Customizable modules (e.g., Authentication, Search, API) with editable default scenarios.
  - **Non-Functional Testing**: Specialized modules for Performance, Security, Usability, and Compatibility metrics.
- **Template System**: Define project-wide templates for test cases, including custom ID prefixes (e.g., AUTH-001) and default scenarios.
- **AI-Powered Generation**: (Ready for integration) Capabilities to auto-generate test cases from PRD uploads.
- **Rich Data Visualizations**: Real-time metrics tracking for test progress and defect density.
- **Export Capabilities**: Generate professional PDF reports and Excel spreadsheets of test results.
- **Responsive & Premium UI**: Built with a "Visual Excellence" philosophy using Tailwind CSS, Radix UI, and Lucide Icons.

## 🚀 Tech Stack

- **Framework**: [Next.js 15+](https://nextjs.org/) (App Router)
- **Database & Auth**: [Supabase](https://supabase.com/)
- **State Management**: [TanStack Query v5](https://tanstack.com/query/latest)
- **Styling**: Tailwind CSS
- **UI Components**: Shadcn UI & Radix UI
- **Icons**: Lucide React
- **Logging/Analytics**: Custom internal telemetry

## 📁 Project Structure

```text
src/
├── app/                  # Next.js App Router (Dashboard, Login, API)
│   ├── (dashboard)/      # Protected dashboard routes
│   │   └── projects/     # Project-specific testing pages
├── components/           # Reusable UI components
│   ├── testing/          # Test case tables, managers, and modules
│   ├── layout/           # Sidebar, Navbar, and Shell
│   └── ui/               # Primary UI primitives (buttons, cards, etc.)
├── hooks/                # Custom React hooks (Data fetching, Auth)
├── lib/                  # Utility functions and Cloud Storage logic
├── types/                # TypeScript interfaces and global definitions
└── context/              # React Context providers
```

## 🛠️ Getting Started

### 1. Prerequisite

Ensure you have Node.js (v18+) and an active Supabase project.

### 2. Installation

```bash
git clone https://github.com/adeniji-adebanjo/App-Testing-Dashboard.git
cd App-Testing-Dashboard
npm install
```

### 3. Environment Setup

Create a `.env.local` file in the root:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### 4. Database Schema

Apply the latest SQL migration (found in the "Project Settings" or provided separately) to your Supabase SQL editor to set up the following:

- `projects` & `project_tabs`
- `functional_modules` & `functional_module_templates`
- `default_test_scenarios`
- `test_data` & `defects`

### 5. Run Locally

```bash
npm run dev
```

## ⚙️ Configuration

You can customize the testing matrix via the **"Configure Modules"** button on the Functional and Non-Functional testing pages. This allows you to:

- Rename or reorder tabs.
- Change Test Case ID prefixes.
- Pre-populate projects with standard scenarios (e.g., "Verify SSL compliance" for Security).

---

Developed with ❤️ for quality assurance excellence.

## Running tests from the hub

Executives can start a project's automated tests from **Test runs → Run automated tests**: pick what to test,
the environment and, optionally, a test ID or title. The hub starts the test repository's `hub-run.yml`
workflow on its self-hosted runner. The run shows as Queued → Running → passed/failed, and its results
appear in the Test runs list with the run's ID.

For mobile runs, **Check for builds** asks the runner to list the APKs in its `apps\` folder (with the version inside each), and **App build** picks which one to install. Runs and results are labelled with that version.

Updates are pushed to open pages over Supabase Realtime (private channel `automation:<projectId>`, marked **Live** in the panel); run `src/supabase/migrations/20261218_automation_realtime.sql` once in the Supabase SQL editor to allow signed-in users to receive them. Without it, the page falls back to checking every 5 seconds.

While a run goes, the runner sends each finished test every 5 seconds: the run shows a live progress bar, and **Show tests** lists the tests finished so far (stored per run, removed once the run completes and its results are in the Test runs list).

| Server variable | What it's for |
|---|---|
| `AUTOMATION_TARGETS` | Links projects to test repositories, e.g. `{"<projectId>":{"suite":"wma-unified","repo":"official-adebanjo/wma"}}`. Suites are defined in `src/lib/automation.ts`. |
| `GITHUB_DISPATCH_TOKEN` | Fine-grained GitHub token with **Actions: read and write** on the test repository only. |
| `EXECUTIVE_EMAILS` | Comma-separated emails allowed to start runs. Falls back to `NEXT_PUBLIC_EXECUTIVE_EMAIL`. |
| `INGEST_TOKEN` | Already used for results. The runner also uses it for status updates; set the same value as the test repo's `HUB_INGEST_TOKEN` secret. |

Runner setup for the WMA suite: `docs/HUB-RUNNER.md` in that repository.
