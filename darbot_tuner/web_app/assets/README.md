# Web App Assets

This folder stores images for the Darbot Tuner interface.

## Logo files

Place a logo in both **SVG** and **PNG** formats:

- `logo.svg` is the default scalable version.
- `logo.png` is a raster fallback.

Keep the SVG optimized and the PNG no larger than 512×512 pixels.

## Typography and color

See [STYLE_GUIDE.md](../../STYLE_GUIDE.md) for design rules.

- All interface text, controls, code, and graph labels use `--app-font`:
  OCR A Extended / OCR-A first, then local monospace fallbacks.
  No font files are bundled or fetched from remote font services. The preferred
  face must be installed locally; otherwise the next available fallback is used.
- Colors come from `--bg`, `--surface`, `--border`, `--primary-neon`,
  `--secondary-neon`, `--accent`, and `--text`.
- Status is conveyed with explicit labels, complete borders, and backgrounds,
  not emoji or decorative vertical accent rails.
- Each application page has named viewport cards with previous/next view
  navigation. Long inventories, widget lists, tables, exact reports and CAN
  references use measured content pages rather than page or panel scrollbars.
  Instrument schemas open a keyboard-accessible, paged full-viewport detail;
  Escape returns to the reading. No browser zoom or hidden-overflow mask is used.

## Organizing assets

Store all images inside this `assets` folder. Use subfolders when needed:

- `icons/` for small interface icons.
- `illustrations/` for large graphics or screenshots.

Use lowercase file names with hyphens. Keep unrelated files out of this directory.
