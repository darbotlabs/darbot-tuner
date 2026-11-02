# Darbot Tuner Style Guide

Darbot Tuner uses the **ClippyFlow** visual theme and direct, evidence-based
technical writing. The product name is **Darbot Tuner**; its native diagnostic
runtime is **OBD Bot**. Rust/Tauri is the target architecture.

## Documentation Style

### Key Elements

- Name the implemented behavior rather than the library or launcher behind it.
- Distinguish an adapter, transport connection, and responding vehicle.
- Distinguish a signal definition, observed measurement, and recorded snapshot.
- Describe source implementation, launched behavior, and hardware coverage separately.

### Guidelines

- Write in active voice with short, direct sentences.
- Keep paragraphs brief—ideally no more than three sentences.
- Use Markdown headings, bullet lists, and code blocks for readability.
- Provide practical examples whenever possible.
- Avoid ambiguous phrasing and keep instructions actionable.
- Say "implement" for work that delivers behavior. A proposed interface, renamed
  module, catalog entry, or launch button does not establish implementation.
- Use stable machine identifiers independently of translated display labels.
- Refer to the canonical object and naming contract in
  [the OBD Bot specification](docs/obd-bot/SPECIFICATION.md).

Adhering to this style keeps the project’s documentation approachable and consistent.

## Visual Interface Style

### Typography

- **OCR-A / OCR A Extended** is the default for headings, body text, controls,
  code, and graph labels, with local monospace and system fallbacks.
- Do not require remote font requests to render the local application.

### Color Variables

Use semantic CSS variables for surfaces, text, borders, controls, and state.
Existing `--neon-` variables remain compatibility aliases while the shared
presentation is migrated; variable names are not a reason to discard working UI.

- `--neon-bg` - page background.
- `--neon-surface` - containers and cards.
- `--neon-border` - subtle outlines.
- `--neon-accent` - primary action color.
- `--neon-accent-hover` - accent hover state.
- `--neon-text` - foreground text color.

### Layout

Use readable contrast, restrained surfaces, consistent spacing, and accessible
keyboard focus. Do not add emojis or decorative colored vertical accent rails to
cards, panels, or navigation. Communicate state with text and accessible control
styling, not decoration alone.

Missing readings use an em dash. Valid zero is a measurement. Display presets,
gauge ranges, and recorded observations must never imply vehicle identification,
engine limits, or a live connection.
