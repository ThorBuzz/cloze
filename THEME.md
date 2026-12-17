# ClozeForge theme

## Placeholder identity
The current visual identity is neutral and placeholder. `src/styles/theme.css` is the sole source of visual tokens: colours, radii, shadows, spacing, fonts, type scale, and motion.

## Components
All shared components live in `src/components/ui/index.tsx` with reusable CSS in `src/components/ui/components.css`. Components include Button, IconButton, Input, Textarea, Select, Switch, Tabs, Chip, Badge, Card, Stat, DeckTile, Stepper, Sheet/Drawer, Dialog, Menu, Toast, EmptyState, Skeleton, ErrorState, ProgressBar, and Logo.

## Restyling
1. Replace token values in `src/styles/theme.css`.
2. Adjust only shared component internals in `src/components/ui/components.css` if a component shape or density changes.
3. Keep component prop names and variants stable.
4. Keep pages composed from shared components and semantic layout classes. Do not add page-local raw colours, font stacks, radii, or shadows.
