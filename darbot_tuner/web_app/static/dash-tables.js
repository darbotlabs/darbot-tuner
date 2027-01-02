(function () {
    'use strict';
    const schema = 'darbot.table/v1';
    const maxSize = 1024 * 1024;
    function check(ok, message) {
        if (!ok) throw new Error(message);
    }
    function number(x) {
        if (typeof x === 'string') {
            const value = x.trim();
            check(
                /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value),
                'Use decimal numbers. Empty cells and expressions are not accepted.'
            );
            x = Number(value);
        }
        check(
            Number.isFinite(x) && Math.abs(x) <= 1e12,
            'Value is missing, non-numeric or outside the file format range.'
        );
        return x;
    }
    function axis(list) {
        check(
            Array.isArray(list) && list.length >= 2 && list.length <= 64,
            'An axis needs 2 to 64 breakpoints.'
        );
        const result = list.map(number);
        const sign = Math.sign(result[1] - result[0]);
        check(
            sign !== 0 && result.every((v, i) => i === 0 || Math.sign(v - result[i - 1]) === sign),
            'Each axis must be strictly increasing or decreasing.'
        );
        return result;
    }
    function validate(obj) {
        check(obj?.schema === schema, 'Unsupported document. Choose a Darbot table or a delimited matrix.');
        const x = axis(obj.x),
            y = axis(obj.y);
        check(
            typeof obj.label === 'string' &&
                !/[\p{Cc},;"\t]/u.test(obj.label) &&
                !/^\s*[=+@-]/.test(obj.label) &&
                obj.label.length <= 80,
            'Use a plain axis title in the top left cell.'
        );
        const grid = (rows) => {
            check(Array.isArray(rows) && rows.length === y.length, 'Incorrect row count.');
            return rows.map((row) => {
                check(Array.isArray(row) && row.length === x.length, 'Ragged matrix. Check all columns.');
                return row.map(number);
            });
        };
        return { schema, label: obj.label, x, y, base: grid(obj.base), values: grid(obj.values) };
    }
    function parse(input) {
        check(typeof input === 'string' && input.length <= maxSize, 'File limit is 1 MiB.');
        const s = input.replace(/^\uFEFF/, '').replace(/[\r\n]+$/, '');
        if (s.trimStart().startsWith('{')) return validate(JSON.parse(s));
        const lines = s.split(/\r?\n/);
        check(
            lines.length >= 3 && lines.length <= 65,
            'Choose a table with one header and 2 to 64 data rows.'
        );
        const delim = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
        const matrix = lines.map((line) =>
            line.split(delim).map((x) => x.trim().replace(/^"([^"]*)"$/, '$1'))
        );
        const [label, ...x] = matrix.shift(),
            y = matrix.map((row) => row[0]),
            values = matrix.map((row) => row.slice(1));
        return validate({ schema, label, x, y, values, base: values });
    }
    function compare(current, next) {
        check(
            current.label === next.label &&
                JSON.stringify(current.x) === JSON.stringify(next.x) &&
                JSON.stringify(current.y) === JSON.stringify(next.y),
            'Axis labels or breakpoints differ. No cells were changed.'
        );
        return validate({ ...current, values: next.values });
    }
    function diff(model) {
        const result = [];
        model.values.forEach((row, j) =>
            row.forEach((v, i) => {
                const previous = model.base[j][i];
                if (v !== previous)
                    result.push({
                        x: model.x[i],
                        y: model.y[j],
                        before: previous,
                        after: v,
                        delta: v - previous
                    });
            })
        );
        return result;
    }
    function csv(model) {
        const m = validate(model);
        return (
            [[m.label, ...m.x], ...m.values.map((row, i) => [m.y[i], ...row])]
                .map((row) => row.join(','))
                .join('\r\n') + '\r\n'
        );
    }
    // Keep the active review in this WebView only. No autosaving imported tune files.
    let data = null,
        source = '',
        undo = [],
        redo = [];
    function open(root) {
        const { d, body } = window.DarbotStudio.panel(root, 'Tune tables', 'dt-tables');
        body.innerHTML = `<p class="tb-disclosure">Offline comparison · edit a working copy of a numeric table. No ECU connection, flash or automatic calibration.</p>
        <div class="dt-tools">
          <button data-t="file" class="accent">Open table</button>
          <button data-t="compare">Compare revision</button>
          <button data-t="undo">Undo</button>
          <button data-t="redo">Redo</button>
          <button data-t="reset">Restore original</button>
          <button data-t="json">Save review</button>
          <button data-t="csv">Export matrix</button>
          <button data-t="forget">Clear</button>
          <input data-hidden type="file" hidden accept=".csv,.tsv,.txt,.json">
        </div>
        <p data-info role="status"></p>
        <div data-entry><p>Paste a spreadsheet range, including both axes. Use a blank or text corner, then numeric breakpoints across the first row and down the first column. CSV, TSV and semicolon separators are supported.</p>
        <textarea aria-label="Paste a numeric matrix" spellcheck="false" placeholder="Paste a 2D matrix from your calibration software"></textarea>
        <button data-t="paste">Use pasted matrix</button> <button data-t="example">Try display test data</button></div>
        <div data-table hidden>
            <div class="dt-tools"><b data-title></b><small data-count></small><span class="spacer"></span><button data-t="diff">Show differences</button></div>
            <div class="tb-sheet"><table></table></div>
            <div class="tb-bottom"><span data-coordinate></span><label>Working value <input data-input type="text" inputmode="decimal" autocomplete="off"></label><button class="accent" data-t="apply">Set cell</button><button data-t="revert">Revert cell</button></div>
            <details><summary>Change list</summary><div data-changes></div></details>
        </div>`;
        const el = (s) => body.querySelector(s),
            op = (a) => el('[data-t="' + a + '"]');
        let x = 0,
            y = 0,
            delta = false,
            comparing = false,
            request = 0;
        const value = el('[data-input]'),
            status = el('[data-info]');
        const say = (message) => {
            status.textContent = message;
        };
        function choose(i, j) {
            x = i;
            y = j;
            el('.tb-selected')?.classList.remove('tb-selected');
            const selected = el('table').rows[j + 1].cells[i + 1].querySelector('button');
            selected.classList.add('tb-selected');
            value.value = data.values[j][i];
            el('[data-coordinate]').textContent =
                'X ' + data.x[i] + '  /  Y ' + data.y[j] + '  ·  Original ' + data.base[j][i];
        }
        function draw() {
            el('[data-entry]').hidden = !!data;
            el('[data-table]').hidden = !data;
            for (const name of ['forget', 'compare', 'json', 'csv']) op(name).disabled = !data;
            op('undo').disabled = !undo.length;
            op('redo').disabled = !redo.length;
            if (!data) return;
            const changes = diff(data);
            op('reset').disabled = !changes.length;
            el('[data-title]').textContent = source + ' · ' + data.x.length + ' × ' + data.y.length;
            el('[data-count]').textContent = changes.length + ' changes';
            const table = el('table');
            table.replaceChildren();
            const th = (row, v) => {
                const cell = document.createElement('th');
                cell.textContent = v;
                row.append(cell);
            };
            const header = table.insertRow();
            th(header, data.label || 'Y / X');
            for (const v of data.x) th(header, v);
            const vals = data.values.flat(),
                lo = Math.min(...vals),
                hi = Math.max(...vals);
            data.values.forEach((row, j) => {
                const tr = table.insertRow();
                th(tr, data.y[j]);
                row.forEach((v, i) => {
                    const orig = data.base[j][i],
                        change = v - orig;
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.textContent = delta ? (change === 0 ? '·' : Number(change.toPrecision(8))) : v;
                    button.title = 'X ' + data.x[i] + ', Y ' + data.y[j] + ' · ' + orig + ' → ' + v;
                    button.setAttribute('aria-label', button.title);
                    if (change) button.className = 'tb-changed';
                    const intensity = hi === lo ? 0.25 : (v - lo) / (hi - lo);
                    button.style.background = delta
                        ? change < 0
                            ? '#264b70'
                            : change > 0
                              ? '#784326'
                              : '#181b20'
                        : 'hsl(' + (218 - intensity * 196) + ' 39% ' + (17 + intensity * 16) + '%)';
                    button.onclick = () => {
                        choose(i, j);
                        value.focus({ preventScroll: true });
                        value.select();
                    };
                    tr.insertCell().append(button);
                });
            });
            choose(x, y);
            el('[data-changes]').textContent =
                changes
                    .map((r) => 'X ' + r.x + ' / Y ' + r.y + '     ' + r.before + ' → ' + r.after)
                    .join('\n') || 'No changed cells.';
            op('diff').textContent = delta ? 'Show values' : 'Show differences';
        }
        function commit(next) {
            if (JSON.stringify(next.values) === JSON.stringify(data.values)) return;
            undo.push(data.values);
            if (undo.length > 40) undo.shift();
            data = next;
            redo = [];
            draw();
        }
        function replace(next, name) {
            data = next;
            source = String(name).slice(0, 100);
            undo = [];
            redo = [];
            x = y = 0;
            delta = false;
            draw();
        }
        const picker = el('[data-hidden]');
        const chooseFile = (compareMode) => {
            if (
                !compareMode &&
                data &&
                diff(data).length &&
                !window.confirm('Replace this working copy? Save review first if you want to keep it.')
            )
                return;
            comparing = compareMode;
            picker.value = '';
            picker.click();
        };
        picker.onchange = async () => {
            const file = picker.files[0];
            if (!file) return;
            const ticket = ++request,
                asCompare = comparing,
                old = data;
            try {
                check(file.size <= maxSize, 'File limit is 1 MiB.');
                const next = parse(await file.text());
                if (!d.open || ticket !== request || data !== old) return;
                if (asCompare) {
                    commit(compare(data, next));
                    delta = true;
                    draw();
                    say('Comparing ' + file.name + ' against the original. Undo returns to your last edit.');
                } else {
                    replace(next, file.name);
                    say('Original values are preserved in Save review.');
                }
            } catch (err) {
                say(err instanceof SyntaxError ? 'Invalid table JSON.' : err.message);
            }
        };
        op('file').onclick = () => chooseFile(false);
        op('compare').onclick = () => chooseFile(true);
        op('paste').onclick = () => {
            try {
                replace(parse(el('textarea').value), 'Pasted matrix');
                say('Matrix loaded.');
            } catch (e) {
                say(e.message);
            }
        };
        op('example').onclick = () => {
            replace(
                parse(
                    'Screen brightness (%),0,25,50,75,100\n0,5,15,25,32,40\n1,10,25,40,55,65\n2,20,40,60,75,90\n3,30,50,70,90,100'
                ),
                'Display test · synthetic'
            );
            say('Synthetic screen brightness matrix for testing the editor only.');
        };
        op('apply').onclick = () => {
            try {
                const rows = data.values.map((r) => r.slice());
                rows[y][x] = number(value.value);
                commit({ ...data, values: rows });
                say('Cell updated in the working copy.');
            } catch (e) {
                say(e.message);
            }
        };
        value.onkeydown = (e) => {
            if (e.key === 'Enter') op('apply').click();
        };
        op('revert').onclick = () => {
            value.value = data.base[y][x];
            op('apply').click();
        };
        op('reset').onclick = () => {
            commit({ ...data, values: data.base });
            say('Original restored. Undo recovers the last working copy.');
        };
        op('diff').onclick = () => {
            delta = !delta;
            draw();
        };
        function history(from, to) {
            if (!from.length) return;
            to.push(data.values);
            data = { ...data, values: from.pop() };
            draw();
            say('');
        }
        op('undo').onclick = () => history(undo, redo);
        op('redo').onclick = () => history(redo, undo);
        op('json').onclick = () => window.DarbotStudio.file(root, validate(data), 'Darbot-Table-Review.json');
        op('csv').onclick = () => {
            const a = document.createElement('a'),
                url = URL.createObjectURL(new Blob([csv(data)], { type: 'text/csv' }));
            a.download = 'Darbot-Working-Matrix.csv';
            a.href = url;
            d.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
        };
        op('forget').onclick = () => {
            if (diff(data).length && !window.confirm('Clear this table and its undo history?')) return;
            replace(null, '');
            el('textarea').value = '';
            el('table').replaceChildren();
            el('[data-changes]').textContent = '';
            picker.value = '';
            say('Table cleared.');
        };
        draw();
    }
    window.DarbotTables = Object.freeze({ open, parse, validate, compare, diff, csv });
})();
