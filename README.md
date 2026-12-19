# Jaidwrld

Personal portfolio website by **Mujahid Azzam Darmawan**, a UI/UX and Graphic Designer. It showcases design projects through an animation-heavy interface built with Next.js, GSAP, and Three.js.

**Live site:** https://jaidwrld.vercel.app

<!-- Add a screenshot or short GIF: save it to public/readme/ and show it here -->
<!-- ![Home](./public/readme/home.png) -->

## Tech Stack

| Area            | Tools                                              |
| --------------- | -------------------------------------------------- |
| Framework       | Next.js 16 (App Router), React 19, TypeScript      |
| Styling         | Tailwind CSS v4                                    |
| Animation       | GSAP (`@gsap/react`), Framer Motion, Lenis         |
| 3D              | Three.js                                           |
| UI components   | React Bits (adapted, e.g. `TextType`)              |
| Icons           | Lucide, Radix Icons                                |
| Backend         | Go (coming soon)                                   |
| Tooling         | pnpm, ESLint, Prettier                             |
| Deployment      | Vercel                                             |

## Getting Started

Requirements: Node.js 20 or newer and pnpm.

```bash
git clone https://github.com/joiexiao/jaidwrld.git
cd jaidwrld
pnpm install
cp .env.example .env.local
pnpm dev
```

Open http://localhost:3000 in your browser.

### Scripts

| Command             | Description                  |
| ------------------- | ---------------------------- |
| `pnpm dev`          | Start the dev server         |
| `pnpm build`        | Create a production build    |
| `pnpm start`        | Run the production build     |
| `pnpm lint`         | Run ESLint                   |
| `pnpm typecheck`    | Run the TypeScript compiler  |
| `pnpm format`       | Format the code with Prettier |

## Project Structure

The project is organized by **layer** and by **area** (public portfolio vs. dashboard). See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full map.

```text
app/
  (portfolio)/   # Public area: home, about, contact, project/[slug]
  (dashboard)/   # Private area: login and dashboard (auth coming later)
components/
  ui/            # Design primitives (buttons, cards, carousel)
  animation/     # Motion and 3D components
  portfolio/     # Portfolio sections and layout
  dashboard/     # Dashboard widgets and layout
content/         # Portfolio content as typed TS objects (projects, about, contact)
hooks/           # Custom React hooks
lib/             # Utilities
types/           # Shared TypeScript types
backend/         # Go service (coming soon, deployed separately)
```

## Roadmap

- [x] Home page and project detail pages (`/project/[slug]`)
- [x] Dashboard shell and login page
- [ ] About, contact, and project list pages
- [ ] Go backend (REST API)
- [ ] Authentication for the dashboard

## Backend (coming soon)

The `backend/` folder is reserved for a Go service. The planned pattern is:

```text
Browser → Next.js (Server Component / Route Handler) → Go API
```

Next.js will act as a Backend-for-Frontend, calling the Go REST API server to server. Until the backend exists, the frontend runs on its own with local content from `content/`.

## Implementation Notes

- GSAP animations are sequenced through callback chains instead of hardcoded delays, which keeps timing stable when page load speed varies.
- Page transitions expose an `onReady` callback so in-page animations start only after the transition finishes.
- Portfolio content lives in typed TypeScript objects, so adding a project means adding one entry and one image.

## Development Approach

Built with AI-assisted development. I directed the design and structure, reviewed the generated code, debugged the animation sequencing, and handled the deployment.

## Contact

- Email: mujahidazzam16@gmail.com
- LinkedIn: https://linkedin.com/in/mujahidazzam