# Split Check

A web app for splitting restaurant checks among multiple people. Add items, assign people, distribute costs, and view payment summaries — all in a simple 4-step workflow.

**[Live Demo](https://split-check-41cb9.web.app/)**

![Split Check Demo](./docs/demo.gif)

## Features

- **Receipt scanning** — Upload a photo of your receipt to auto-extract items (OpenAI, only inside [Tique](#embedding))
- **Drag & Drop** — Assign items to people with an intuitive drag-and-drop interface
- **Shared Items** — Split individual items across multiple people
- **Smart Calculations** — Proportional tax, tip, and service charge distribution
- **PDF Export** — Generate and share payment summaries
- **Dark Mode** — Full light/dark theme support
- **i18n** — English and Spanish translations
- **Responsive** — Mobile-first design

## Tech Stack

| Category      | Technology           |
| ------------- | -------------------- |
| Framework     | React 19             |
| Language      | TypeScript 5.9       |
| Build Tool    | Rolldown-Vite        |
| Styling       | Tailwind CSS v4      |
| UI Components | shadcn/ui + Radix UI |
| Icons         | Heroicons            |
| Animations    | Motion (React)       |
| Drag & Drop   | @dnd-kit             |
| i18n          | react-i18next        |
| Hosting       | Firebase Hosting     |
| Runtime       | Bun                  |

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) (v1.0+)
- [Node.js](https://nodejs.org/) (v26)

### Installation

```bash
# Clone the repository
git clone https://github.com/your-username/split-check.git
cd split-check

# Install dependencies
bun install
```

### Run the App

```bash
# Start development server (scans are simulated)
bun dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

## Scripts

| Command          | Description                         |
| ---------------- | ----------------------------------- |
| `bun dev`        | Start dev server in demo mode       |
| `bun run build`  | TypeScript check + production build |
| `bun preview`    | Preview production build locally    |
| `bun lint`       | Run ESLint + Prettier checks        |
| `bun run format` | Auto-format code with Prettier      |

## Embedding

The public site has no accounts, so it does not scan receipts: every scan costs money. `/embed.html` is the same app without header, footer and ads, to show in an iframe of Tique, which scans with its own API and the session of its user.

`?lng=es` sets the language. The messages are:

| #   | From                         | Message                                               |
| --- | ---------------------------- | ----------------------------------------------------- |
| 1   | app → host (`window.parent`) | `{type: 'split-check:ready'}`                         |
| 2   | host → app                   | `{type: 'split-check:connect'}` with a `MessagePort`  |
| 3   | app → host (port)            | `{type: 'scan', id, image}`: a JPEG `Blob` up to 2 MB |
| 4   | host → app (port)            | `{id, result}` or `{id, error}`                       |

- `result` is a `ReceiptScan` (`src/types/index.ts`) and `error` one of `BAD_DOCUMENT`, `DAILY_LIMIT` or `SERVICE_ERROR`.
- Without step 2, or from an origin that is not in `src/embed/host.ts`, the app works without the scanner.
- The host must check `event.source` and `event.origin` in step 1, and must never send its token.

To try both apps locally, run `bunx --bun vite --port 5174` here and Tique with `VITE_SPLIT_CHECK_URL=http://localhost:5174`.

## License

MIT
