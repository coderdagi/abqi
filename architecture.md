# Abki website architecture

## Scope

Abki is a tutoring and training platform for learners, families, and teachers in Ethiopia. This first permanent release uses the verified React/Vite dashboard base as the foundation for the product areas that will be added in the planned phases.

## Architecture

- React 19 + Vite provide the browser application and static production bundle.
- TanStack Router owns client-side route composition; the published site uses SPA fallback routing.
- shadcn/ui, Tailwind CSS, Radix UI, and Lucide provide the accessible component system.
- TanStack Query is available for server data when Supabase-backed product flows are added.
- The current release is a browser-only static frontend. Supabase, roles, booking rules, payment verification, and mobile apps remain future implementation phases and are not represented as completed functionality.
- The managed Webdev static build installs the pinned pnpm dependencies and publishes `dist/`.
- The current UI surface includes a public landing page plus learner dashboard, learning course, and admin operations previews. These screens share the starter's accessible shell while using Abki-specific content and mock state.

## Design movement

**Warm civic utility**: a calm, trustworthy education workspace that combines a dependable administrative shell with a welcoming Ethiopian learning context.

### Core principles

1. Trust before novelty: clear hierarchy, honest status, and accessible contrast.
2. Warm utility: functional surfaces are softened with gold highlights and teal success states.
3. Role clarity: learners, teachers, families, and administrators should always know where they are.
4. Progressive comfort: responsive layouts and comfort-size options support extended use.

### Color philosophy

Abki blue communicates guidance and trust, while gold signals opportunity and progress. Teal is reserved for positive learning and workflow states; the soft near-white background keeps dense dashboard information calm.

### Layout paradigm

A persistent role-aware sidebar frames a spacious working canvas. Content begins with an unmistakable page title, then moves from status summaries into focused workflows rather than competing dashboard tiles.

### Signature elements

- Abki's angular A mark in the application shell.
- Gold progress accents paired with the signature indigo primary color.
- A quiet, card-based information rhythm that can expand into booking and learning workflows.

### Interaction philosophy

Interactions should be direct, reversible, and status-rich. Primary actions use Abki blue, success uses teal, and destructive actions remain visually distinct. Disabled or future areas should explain their status rather than appearing broken.

### Animation

Keep motion brief and purposeful: use subtle entrance and state transitions for navigation and panels, never decorative looping motion. Respect reduced-motion preferences.

### Typography system

Inter is the working UI face for legibility; Manrope remains available for expressive headings. Use strong but compact headings, readable body copy, and a minimum mobile input size that avoids browser zoom.

### Brand essence

A trusted bridge between Ethiopian learners and the people who help them progress. Personality: practical, encouraging, dependable.

### Brand voice

Headlines and actions should be warm, specific, and operational.

- "Find the right support for the next step."
- "Keep every lesson moving forward."

### Wordmark & logo

The wordmark is paired with a simple outlined A mark that suggests a learner's upward path. It is used in the application shell and project metadata rather than relying on a default text-only logo.

### Signature brand color

Abki Indigo `#3142a8`.
