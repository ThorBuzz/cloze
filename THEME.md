# ClozeForge theme

## Identity
Warm cream background, near-black ink, mustard yellow as the brand colour, pastel cards (yellow, lavender, blue, pink) with thick dark outlines, pill-shaped controls, and an orange-red accent for primary calls to action. `src/styles/theme.css` is the sole source of visual tokens: colours, border widths, radii, shadows, spacing, fonts, type scale, and motion.

## Components
All shared components live in `src/components/ui/index.tsx` with reusable CSS in `src/components/ui/components.css`. Components include Button (primary, secondary, ghost, accent, danger), IconButton, Input, Textarea, Select, Switch, Tabs, Chip, Badge, Card, Stat, DeckTile (optional progress bar), AvatarStack, Stepper, Sheet/Drawer, Dialog, Menu, Toast, EmptyState, Skeleton, ErrorState, ProgressBar, and Logo.

## Restyling
1. Replace token values in `src/styles/theme.css`.
2. Adjust only shared component internals in `src/components/ui/components.css` if a component shape or density changes.
3. Keep component prop names and variants stable.
4. Keep pages composed from shared components and semantic layout classes. Do not add page-local raw colours, font stacks, radii, or shadows. `npm run` the token check (`scripts/check-tokens.mjs`) after every change: `border-radius` and `box-shadow` values must start with `var(`.