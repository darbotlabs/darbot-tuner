# Retro Cyber Modern Fluent Style Guide

This style guide defines the look and feel for Darbot Tuner's user interfaces.

## Fonts

* **Inter** – primary sans-serif font for text.
* **IBM Plex Mono** – monospace font for code and inputs.

Both fonts can be loaded from Google Fonts:

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono&family=Inter:wght@400;700&display=swap" rel="stylesheet">
```

## Colors

Color values are provided as CSS variables using the `--neon-*` prefix.
Example variables:

```css
:root {
    --neon-bg: #1e1e1e;
    --neon-surface: #252526;
    --neon-border: #3c3c3c;
    --neon-text: #d4d4d4;
    --neon-accent: #0078d4;
    --neon-accent-hover: #005a9e;
}
```

Use these variables throughout the stylesheets to maintain a consistent retro
cyber look with a modern fluent feel.
