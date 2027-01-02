'use strict';
// Build an offline, network-isolated editor directly from the embedded dashboard source.
const path = require('node:path');
const fs = require('node:fs');
function buildStudio() {
    const dir = path.resolve(__dirname, '../darbot_tuner/web_app/static/');
    const files = [
        'sources',
        'layout',
        'painter',
        'ini',
        'studio',
        'import',
        'can',
        'tables',
        'builder',
        'designer'
    ];
    const styles = ['designer', 'studio', 'tables', 'builder', 'import', 'can'];
    const read = (f) => {
        const p = path.join(dir, 'dash-' + f);
        return fs.readFileSync(p, 'utf8');
    };
    const standalone = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Darbot Tuner · Dash Designer</title>
<style>html,body{margin:0;background:#111317;color:#eee;font:14px Arial,sans-serif}</style>
<style id="designer-css" media="not all">${styles.map((f) => read(f + '.css')).join('\n')}</style>
</head><body id="standalone-dash">
<noscript>Open this file in a browser with JavaScript enabled to use Darbot Tuner.</noscript>
${files.map((f) => '<script>\n' + read(f + '.js').replaceAll('</script', '<\\/script') + '\n</script>').join('\n')}
</body></html>\n`;
    return standalone;
}
module.exports = buildStudio;
if (require.main === module) {
    const dest = path.resolve(process.argv[2] || 'artifacts/Darbot-Tuner-Studio.html');
    if (!/\.html$/i.test(dest)) throw new Error('Output must be an HTML file.');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buildStudio(), { encoding: 'utf8', flag: 'wx' });
    console.log('Created ' + dest);
}
