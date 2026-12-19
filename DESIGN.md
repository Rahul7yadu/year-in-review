# Design system

The UI should read as an edited publication, not a generated dashboard: warm paper neutrals, one ink-blue accent, serif headings, mono figures, borders instead of shadows, and quiet motion.

Values live in code. This file holds the rules and the reasons.
- Tokens (colors, light and dark): `src/app/globals.css`
- Scale, radius, motion timing, keyframes: `tailwind.config.ts`
- Fonts (Geist, Geist Mono, Fraunces): `src/app/layout.tsx`
- Primitives: `src/components/ui/` (import from `@/components/ui`)

## Color

- Use only the semantic token classes: `bg-bg`, `bg-surface`, `bg-sunken`, `border-line`, `border-line-strong`, `text-ink`, `text-ink-2`, `text-muted`, `accent`, `accent-soft`, `accent-fg`.
- Domain colors carry meaning, so use each one only for its concept: `pattern`, `turning` (turning point), `blind` (blind spot), `private`. Status colors: `success`, `danger`, `warn`.
- For tints, use opacity on the token (`bg-private/10`, `border-warn/30`).
- Every token has a dark value under `.dark`. A new color is a new variable in both blocks of `globals.css` plus one line in `tailwind.config.ts`.
- Keep the accent for the single primary action per view and for links. Everything else is neutral.

## Type

- Scale is fixed: `text-xs` 12, `text-sm` 14 (body), `text-base` 16, `text-lg` 20, `text-xl` 28, `text-2xl` 40. Arbitrary sizes (`text-[11px]`) break the scale.
- `font-display` (Fraunces) for page titles, card titles, and story prose. `font-sans` for the interface.
- Dates, counts, IDs, and anything numeric use the `figure` class (mono plus tabular numbers).
- Small uppercase labels use the `eyebrow` class.
- Copy is sentence case ("Analyze my year"). Loading labels have no ellipsis ("Saving").

## Shape and space

- Radius: `rounded` (6px) for controls, `rounded-lg` (10px) for cards, `rounded-full` for pills and dots.
- Separate things with `border-line` and spacing. `shadow-pop` is reserved for floating layers (popover, toast).
- Page sections are spaced `space-y-8`, card padding is `p-5`, and the content width is `max-w-content`.

## Primitives

Build from these before writing raw markup:

- `PageHeader`: every tab opens with eyebrow ("Step N"), serif title, one-line description, and actions on the right.
- `Button`: `variant` primary / secondary / ghost / danger, `size` sm / md / icon. Pass `loading` instead of swapping in a spinner yourself: it keeps the label so the width holds. Icon-only buttons need `aria-label`.
- `Input`, `Textarea`, `Select`, wrapped in `Field` for label, hint, and error.
- `Card`, `SectionTitle` (with an optional mono `count`), `Badge` (tone per domain color), `ConfidenceMeter`.
- `EmptyState`: one sentence of instruction and exactly one action that moves the user forward.
- `Skeleton` / `SkeletonText`, `StagedStatus`, `Spinner`, `Toast`, `Popover`.
- Merge classes with `cn()`, so a `className` prop overrides cleanly.

A primitive that two screens need goes in `src/components/ui/` and is exported from its `index.ts`.

## Loading

Each async state shows what is coming, in its final shape:

- Requests under a second: `Button loading`.
- AI generation: `StagedStatus` naming real stages, above skeletons laid out like the result. `StagedStatus` holds on its last step, so it never claims to be done early.
- Chat: show the user's message right away, then a typing indicator.
- First load: a skeleton of the app shell (`WorkspaceSkeleton` in `src/app/page.tsx`).
- Results go to `showInfo` / `showError` from the `Notify` props, which render as a toast. Info toasts dismiss themselves; errors stay.

## Motion

- Library: `motion/react`. The app root wraps everything in `<MotionConfig reducedMotion="user">`, and `globals.css` turns CSS animation off under `prefers-reduced-motion`.
- Easing `[0.2, 0.8, 0.2, 1]` (`ease-out` in Tailwind). Durations 120 to 240ms for interface, up to 500ms for one-time reveals such as chart bars and the story.
- Patterns already in use, to copy:
  - Enter: fade plus an 8px rise.
  - Lists: stagger 40ms per item.
  - Removal: `AnimatePresence` collapsing height.
  - Active indicators: a shared `layoutId` (tab underline, auth toggle).
- Animate opacity and transform. Use height only for expand and collapse.

## Accessibility

- Keep the existing ARIA: the tablist keyboard handling in `TabBar`, `role="log"` on chat, `role="status"` / `alert` on toasts.
- Focus rings come from the global `:focus-visible` style. Keep visible focus on every custom control.
- Text tokens meet WCAG AA on `bg` and `surface`. Use `muted` only for secondary text, never for essential information.
- Check every new screen in light and dark mode.
