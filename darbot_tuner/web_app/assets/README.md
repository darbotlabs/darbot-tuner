# Web App Assets

This folder stores images for the Darbot Tuner interface.

## Logo files

Place a logo in both **SVG** and **PNG** formats:

- `logo.svg` is the default scalable version.
- `logo.png` is a raster fallback.

Keep the SVG optimized and the PNG no larger than 512×512 pixels.

## Typography and color

See [STYLE_GUIDE.md](../../STYLE_GUIDE.md) for design rules.

- Inter is the body font.
- IBM Plex Mono is used for headings and labels.
- Neon colors come from the CSS variables `--neon-bg`, `--neon-surface`, `--neon-border`, `--neon-accent`, `--neon-accent-hover` and `--neon-text`.

## Organizing assets

Store all images inside this `assets` folder. Use subfolders when needed:

- `icons/` for small interface icons.
- `illustrations/` for large graphics or screenshots.

Use lowercase file names with hyphens. Keep unrelated files out of this directory.
