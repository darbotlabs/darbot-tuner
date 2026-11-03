document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    const results = document.getElementById('results');
    const search = document.getElementById('search');
    let data = {};
    const traceStatus = document.getElementById('can-trace-status');
    const traceRecords = document.getElementById('can-trace-records');
    const traceFilter = document.getElementById('can-trace-filter');
    const previous = document.getElementById('can-trace-previous');
    const next = document.getElementById('can-trace-next');
    let trace = null;
    let page = 0;
    const pageSize = 15;

    function renderTrace() {
        traceRecords.replaceChildren();
        const query = traceFilter.value.trim().toLowerCase();
        const records = trace ? trace.records.filter(function (record) {
            return record.raw_line.toLowerCase().includes(query);
        }) : [];
        page = Math.min(page, Math.max(0, Math.ceil(records.length / pageSize) - 1));
        const table = document.createElement('table');
        const heading = table.createTHead().insertRow();
        ['Line', 'Recorded time', 'Interface', 'CAN ID', 'Format / direction', 'Payload / request'].forEach(function (label) {
            const cell = document.createElement('th');
            cell.scope = 'col';
            cell.textContent = label;
            heading.appendChild(cell);
        });
        const body = table.createTBody();
        records.slice(page * pageSize, (page + 1) * pageSize).forEach(function (record) {
            const row = body.insertRow();
            row.title = record.raw_line;
            const payload = record.format === 'remote_request' ? 'RTR length ' + record.remote_request_length :
                record.payload.map(function (byte) { return byte.toString(16).padStart(2, '0').toUpperCase(); }).join(' ');
            [record.line_number, record.timestamp.text, record.interface,
                record.identifier_hex + (record.extended ? ' (29-bit)' : ' (11-bit)'),
                record.format + ' / ' + (record.direction || 'direction unreported') +
                    (record.fd_flags === null ? '' : ' flags 0x' + record.fd_flags.toString(16)), payload]
                .forEach(function (value) { row.insertCell().textContent = String(value); });
        });
        if (records.length) traceRecords.appendChild(table);
        document.getElementById('can-trace-page').textContent = records.length ?
            'Recorded frames ' + (page * pageSize + 1) + '-' + Math.min((page + 1) * pageSize, records.length) +
            ' of ' + records.length + ' matching frames. Clock basis is not inferred.' : 'No matching imported frames.';
        previous.disabled = page === 0;
        next.disabled = (page + 1) * pageSize >= records.length;
    }

    document.getElementById('can-trace-import').addEventListener('click', async function () {
        const button = this;
        const file = document.getElementById('can-trace-file').files[0];
        trace = null;
        page = 0;
        renderTrace();
        document.getElementById('can-trace-report').textContent = 'No import report.';
        if (!file) { traceStatus.textContent = 'Select a saved compact CAN log first.'; return; }
        if (file.size > 65536) { traceStatus.textContent = 'Log exceeds the 64 KiB import limit. No data was sent.'; return; }
        button.disabled = true;
        traceStatus.textContent = 'Reading recorded log with the native decoder...';
        const controller = new AbortController();
        const timeout = window.setTimeout(function () { controller.abort(); }, 10000);
        try {
            const source = await file.text();
            const response = await fetch('/api/v1/can/trace/import', {
                method: 'POST', headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: source,
                signal: controller.signal
            });
            if (!response.ok) {
                let reason = 'HTTP ' + response.status;
                try {
                    const error = await response.json();
                    if (typeof error.message === 'string') reason += ': ' + error.message.slice(0, 500);
                } catch { /* A non-JSON response still has its actual HTTP status. */ }
                throw new Error('Native import returned ' + reason + '. No live data was changed.');
            }
            const payload = await response.json();
            if (payload.is_live !== false || payload.provenance !== 'recorded_log' ||
                !Array.isArray(payload.records) || !Array.isArray(payload.errors)) throw new Error('Unexpected native trace contract.');
            trace = payload;
            traceStatus.textContent = file.name + ': ' + trace.records.length + ' recorded frames; ' +
                trace.errors.length + ' rejected lines. Offline import only; origin and vehicle identity are unverified.';
            document.getElementById('can-trace-report').textContent = JSON.stringify(trace, null, 2);
            renderTrace();
        } catch (error) {
            traceStatus.textContent = 'Import unavailable: ' + error.message;
        } finally {
            window.clearTimeout(timeout);
            button.disabled = false;
        }
    });
    traceFilter.addEventListener('input', function () { page = 0; renderTrace(); });
    previous.addEventListener('click', function () { page -= 1; renderTrace(); });
    next.addEventListener('click', function () { page += 1; renderTrace(); });

    function render() {
        const query = search.value.trim().toLowerCase();
        results.textContent = '';
        Object.keys(data).forEach(function (section) {
            const group = data[section];
            const items = (group.items || []).concat(
                ...Object.values(group.subsections || {}).map(function (child) {
                    return child.items || [];
                })
            ).filter(function (item) {
                return (item.title + ' ' + (item.description || '')).toLowerCase().includes(query);
            });
            if (!items.length) return;

            items.forEach(function (item, index) {
                const row = document.createElement('article');
                row.className = 'reference-item';
                row.tabIndex = -1;
                if (index === 0) row.id = section.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-');
                const heading = document.createElement('h2');
                heading.textContent = section;
                row.appendChild(heading);
                const link = document.createElement('a');
                link.href = item.url;
                link.textContent = item.title;
                if (!item.url.startsWith('#')) {
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                }
                row.appendChild(link);
                if (item.description) {
                    const description = document.createElement('p');
                    description.textContent = item.description;
                    row.appendChild(description);
                }
                results.appendChild(row);
            });
        });
        if (!results.children.length) {
            const empty = document.createElement('p');
            empty.textContent = 'No CAN reference entries match this search.';
            results.appendChild(empty);
        }
        if (window.DarbotViewportCards) window.DarbotViewportCards.refresh();
    }

    search.addEventListener('input', render);
    results.addEventListener('click', function (event) {
        const link = event.target.closest('a[href^="#"]');
        if (!link) return;
        const target = document.getElementById(link.hash.slice(1));
        if (target && window.DarbotViewportCards) {
            event.preventDefault();
            window.DarbotViewportCards.reveal(target);
            target.focus({ preventScroll: true });
        }
    });
    fetch('/reference/canbus/data')
        .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
        })
        .then(function (payload) {
            data = payload;
            render();
        })
        .catch(function (error) {
            const unavailable = document.createElement('p');
            unavailable.textContent = 'CAN reference unavailable: ' + error.message;
            results.replaceChildren(unavailable);
        });
});
