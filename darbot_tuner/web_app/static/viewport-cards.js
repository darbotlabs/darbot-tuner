(function () {
    'use strict';

    const pages = new Map();
    const hiddenByPager = new Set();
    const textSources = new WeakMap();
    const roots = new Set();
    let ready = false;
    let scheduled = false;
    let expanded = null;
    let detail = null;
    let observer = null;
    const atomicSelector = [
        '.viewport-field', '.viewport-fact', '.live-flipcard', '.live-view-center',
        '.drive-mode-banner', '.mode-scene',
        '.live-view-control', '.sensor-widget', '.sensor-inventory-card', '.stream-status-card',
        '.tool-card', '.external-tool-card', '.reference-item', '.message',
        'h1', 'h2', 'h3', 'h4', 'h5', 'p', 'pre', 'output', 'summary',
        '.live-gauge-face', '.live-tile-reading', '.live-history',
        'button', 'label', 'input', 'select', 'textarea', 'li', 'a', 'tr', 'svg'
    ].join(',');

    function element(tag, className, value) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (value !== undefined) node.textContent = value;
        return node;
    }

    function hide(node, value) {
        if (value && !node.hidden) {
            node.hidden = true;
            hiddenByPager.add(node);
        } else if (!value && hiddenByPager.has(node)) {
            node.hidden = false;
            hiddenByPager.delete(node);
        }
    }

    function restore(root) {
        [...hiddenByPager].forEach(function (node) {
            if (!node.isConnected) hiddenByPager.delete(node);
            else if (root.contains(node)) hide(node, false);
        });
    }

    function setText(node, value) {
        if (node.textContent === value) return;
        node.dataset.viewportWriting = 'true';
        node.textContent = value;
        queueMicrotask(function () { delete node.dataset.viewportWriting; });
    }

    function sourceFor(node) {
        const current = node.textContent;
        let source = textSources.get(node);
        if (!source || current !== source.rendered) {
            source = { full: current, rendered: current };
            textSources.set(node, source);
        }
        return source;
    }

    function prepareFields(root) {
        root.querySelectorAll('details').forEach(function (disclosure) {
            const section = element('section');
            [...disclosure.attributes].forEach(function (attribute) {
                if (attribute.name !== 'open') section.setAttribute(attribute.name, attribute.value);
            });
            const summary = disclosure.querySelector(':scope > summary');
            if (summary) {
                const heading = element('h3', 'viewport-disclosure-heading');
                if (summary.id) heading.id = summary.id;
                heading.append(...summary.childNodes);
                summary.replaceWith(heading);
            }
            section.append(...disclosure.childNodes);
            disclosure.replaceWith(section);
        });
        root.querySelectorAll('label[for]').forEach(function (label) {
            const control = document.getElementById(label.htmlFor);
            if (!control || control.parentElement !== label.parentElement ||
                label.contains(control) || label.closest('.viewport-field,.live-view-control')) return;
            if (label.nextElementSibling !== control) return;
            const group = element('div', 'viewport-field');
            label.before(group);
            group.append(label, control);
            if (group.parentElement.classList.contains('font-scaling')) {
                const value = group.nextElementSibling;
                if (value && value.tagName === 'SPAN') group.appendChild(value);
            }
        });
        root.querySelectorAll('dl').forEach(function (list) {
            [...list.children].filter(function (node) { return node.tagName === 'DT'; }).forEach(function (term) {
                const value = term.nextElementSibling;
                if (!value || value.tagName !== 'DD') return;
                const pair = element('div', 'viewport-fact');
                term.before(pair);
                pair.append(term, value);
            });
        });
        root.querySelectorAll('table').forEach(function (table) {
            const headers = [...table.querySelectorAll('thead th')].map(function (cell) { return cell.textContent; });
            table.querySelectorAll('tbody tr').forEach(function (row) {
                [...row.children].forEach(function (cell, index) {
                    if (cell.colSpan === 1 && headers[index]) cell.dataset.columnLabel = headers[index];
                });
            });
        });
    }

    function unitsFor(root) {
        const units = [];
        function visit(node) {
            if (node.hidden || node.inert || node.getAttribute('aria-hidden') === 'true') return;
            if (node.tagName === 'TABLE') {
                node.querySelectorAll('tbody > tr').forEach(visit);
                return;
            }
            if (node.matches(atomicSelector) || !node.children.length) {
                if (node.textContent.trim() || node.matches('input,select,textarea,button')) {
                    const textOnly = !node.children.length && !node.matches('input,select,textarea,button,svg');
                    units.push({ node: node, source: textOnly ? sourceFor(node) : null, start: 0 });
                }
                return;
            }
            [...node.children].forEach(visit);
        }
        [...root.children].forEach(visit);
        return units;
    }

    function showUnits(state, selected) {
        const containers = new Set();
        state.units.forEach(function (unit) {
            hide(unit.node, true);
            let parent = unit.node.parentElement;
            while (parent && parent !== state.root) {
                containers.add(parent);
                parent = parent.parentElement;
            }
        });
        containers.forEach(function (node) { hide(node, true); });
        selected.forEach(function (unit) {
            hide(unit.node, false);
            let parent = unit.node.parentElement;
            while (parent && parent !== state.root) {
                hide(parent, false);
                parent = parent.parentElement;
            }
            if (unit.source) {
                const value = unit.source.full.slice(unit.start, unit.end);
                unit.source.rendered = value;
                setText(unit.node, value);
            }
        });
    }

    function fits(state) {
        return state.root.scrollHeight <= state.root.clientHeight + 1 &&
            state.root.scrollWidth <= state.root.clientWidth + 1;
    }

    function showContent(state, index, focus) {
        if (focus) state.root.focus({ preventScroll: true });
        state.index = Math.max(0, Math.min(index, state.pages.length - 1));
        showUnits(state, state.pages[state.index] || []);
        state.previous.disabled = state.index === 0;
        state.next.disabled = state.index >= state.pages.length - 1;
        setText(state.position, 'Content ' + (state.index + 1) + ' of ' + Math.max(1, state.pages.length));
        state.root.dataset.contentPage = String(state.index + 1);
        state.root.dataset.contentPages = String(Math.max(1, state.pages.length));
    }

    function layout(state) {
        if (!state.root.isConnected || !state.root.getClientRects().length || state.root.clientHeight < 60) return;
        const focused = document.activeElement;
        const preserveFocus = focused !== state.root && state.root.contains(focused);
        restore(state.root);
        state.root.querySelectorAll('[data-compact-viewport]').forEach(function (node) {
            delete node.dataset.compactViewport;
        });
        prepareFields(state.root);
        state.units = unitsFor(state.root);
        state.pages = [];
        state.root.style.setProperty('--viewport-card-height', state.root.clientHeight + 'px');
        let index = 0;
        while (index < state.units.length) {
            let low = 1;
            let high = state.units.length - index;
            let count = 0;
            while (low <= high) {
                const middle = Math.floor((low + high) / 2);
                showUnits(state, state.units.slice(index, index + middle));
                if (fits(state)) { count = middle; low = middle + 1; }
                else high = middle - 1;
            }
            if (count) {
                state.pages.push(state.units.slice(index, index + count));
                index += count;
                continue;
            }
            const unit = state.units[index];
            if (unit.source && unit.source.full.length > unit.start + 1) {
                low = unit.start + 1;
                high = unit.source.full.length;
                let end = low;
                while (low <= high) {
                    const middle = Math.floor((low + high) / 2);
                    showUnits(state, [Object.assign({}, unit, { end: middle })]);
                    if (fits(state)) { end = middle; low = middle + 1; }
                    else high = middle - 1;
                }
                showUnits(state, [Object.assign({}, unit, { end: end })]);
                if (!fits(state)) {
                    state.pages.push([unit]);
                    index += 1;
                    continue;
                }
                const newline = unit.source.full.lastIndexOf('\n', end - 1);
                if (newline > unit.start + (end - unit.start) * 0.6) end = newline + 1;
                state.pages.push([Object.assign({}, unit, { end: end })]);
                state.units[index] = Object.assign({}, unit, { start: end });
                if (end >= unit.source.full.length) index += 1;
            } else {
                unit.node.dataset.compactViewport = 'true';
                showUnits(state, [unit]);
                if (!fits(state) && unit.node.children.length &&
                    !unit.node.matches('label,button,select,.viewport-field,svg,.mode-scene,.live-gauge-face,.live-tile-reading,.live-history')) {
                    [...unit.node.childNodes].filter(function (node) {
                        return node.nodeType === Node.TEXT_NODE && node.textContent.trim();
                    }).forEach(function (node) {
                        const part = element('span', 'viewport-text');
                        node.before(part);
                        part.appendChild(node);
                    });
                    const children = [...unit.node.children].filter(function (node) {
                        return !node.hidden && !node.inert && node.getAttribute('aria-hidden') !== 'true';
                    }).map(function (node) {
                        const textOnly = !node.children.length && !node.matches('input,select,textarea,button');
                        return { node: node, source: textOnly ? sourceFor(node) : null, start: 0 };
                    });
                    if (children.length) {
                        state.units.splice(index, 1, ...children);
                        continue;
                    }
                }
                state.pages.push([unit]);
                index += 1;
            }
        }
        if (!state.pages.length) state.pages.push([]);
        if (state.firstLayout && state.root.querySelector('.live-view-stage')) {
            const instrumentPage = state.pages.findIndex(function (page) {
                return page.some(function (unit) { return unit.node.classList.contains('live-flipcard'); });
            });
            if (instrumentPage >= 0) state.index = instrumentPage;
        }
        state.firstLayout = false;
        if (preserveFocus) {
            const focusedPage = state.pages.findIndex(function (page) {
                return page.some(function (unit) { return unit.node.contains(focused); });
            });
            if (focusedPage >= 0) state.index = focusedPage;
        }
        showContent(state, state.index);
        if (preserveFocus && focused.isConnected && focused.getClientRects().length && document.activeElement !== focused) {
            focused.focus({ preventScroll: true });
        }
    }

    function contentPager(root, owner, id) {
        root.classList.add('viewport-card-body');
        root.tabIndex = -1;
        const pager = element('nav', 'viewport-content-nav');
        pager.dataset.viewportUi = 'true';
        pager.setAttribute('aria-label', 'Content pages');
        const previous = element('button', 'viewport-previous-content', 'Previous content');
        const next = element('button', 'viewport-next-content', 'Next content');
        previous.type = next.type = 'button';
        previous.setAttribute('aria-controls', root.id);
        next.setAttribute('aria-controls', root.id);
        const position = element('output', 'viewport-content-status', 'Content 1 of 1');
        position.id = id + '-content-status';
        position.setAttribute('aria-live', 'polite');
        const leave = element('button', 'viewport-leave-expanded', 'Exit full viewport');
        leave.type = 'button';
        leave.hidden = true;
        leave.addEventListener('click', closeExpanded);
        pager.append(previous, position, next, leave);
        owner.appendChild(pager);
        const state = { root: root, pager: pager, previous: previous, next: next, position: position,
            leave: leave, units: [], pages: [], index: 0, firstLayout: true };
        previous.addEventListener('click', function () { showContent(state, state.index - 1, true); });
        next.addEventListener('click', function () { showContent(state, state.index + 1, true); });
        roots.add(state);
        return state;
    }

    function addCard(page, id, label, nodes) {
        const existing = nodes.filter(Boolean);
        if (!existing.length) return null;
        const card = element('section', 'viewport-card');
        card.id = page.node.id + '-card-' + id;
        card.setAttribute('aria-label', label);
        const body = element('div');
        body.id = card.id + '-body';
        existing.forEach(function (node) { body.appendChild(node); });
        card.appendChild(body);
        page.node.appendChild(card);
        const state = contentPager(body, card, card.id);
        const view = { id: id, label: label, node: card, state: state };
        page.cards.push(view);
        return view;
    }

    function take(page, selectors) {
        return selectors.flatMap(function (selector) {
            return [...page.node.querySelectorAll(selector)].filter(function (node) {
                return !node.closest('.viewport-card,.viewport-page-header,.viewport-view-nav');
            });
        });
    }

    function group(page, id, label, selectors) {
        return addCard(page, id, label, take(page, selectors));
    }

    function instrumentCards(page, viewId) {
        const view = document.getElementById(viewId);
        if (!view) return;
        const setup = [...view.children].filter(function (node) {
            return !node.matches('.live-view-health,.live-view-stage');
        });
        const instrument = addCard(page, 'instruments', 'Instruments', [view]);
        if (instrument) instrument.node.dataset.instrumentView = viewId;
        const setupCard = addCard(page, 'instrument-setup', 'Display, widgets & sources', setup);
        if (setupCard) setupCard.node.dataset.instrumentSetup = viewId;
    }

    function synchronizeInstruments() {
        document.querySelectorAll('.viewport-card[data-instrument-view]').forEach(function (card) {
            const view = document.getElementById(card.dataset.instrumentView);
            const setup = document.querySelector('[data-instrument-setup="' + card.dataset.instrumentView + '"] .viewport-card-body');
            if (!view || !setup) return;
            const stage = view.querySelector('.live-view-stage');
            if (!stage) return;
            const gauges = stage.querySelector(':scope > .live-view-gauges');
            if (gauges && stage.firstElementChild !== gauges) stage.prepend(gauges);
            const metadata = [...stage.querySelectorAll('.drive-mode-description,.drive-mode-truth,.drive-mode-data-status')];
            if (metadata.length) {
                let holder = setup.querySelector('.viewport-mode-information');
                if (!holder) {
                    holder = element('section', 'viewport-mode-information');
                    setup.appendChild(holder);
                }
                holder.replaceChildren(...metadata);
            }
        });
    }

    function configurePage(page) {
        const id = page.node.id;
        if (id === 'dashboard') {
            const designer = element('button', '', 'Design dash');
            designer.type = 'button';
            designer.id = 'design-dash';
            designer.addEventListener('click', function () { window.DarbotDesigner.open(); });
            page.header.appendChild(designer);
            instrumentCards(page, 'dashboard-live-view');
            group(page, 'connection', 'Adapter connection', ['.connection-panel']);
            group(page, 'task-layouts', 'Task-specific layouts', ['.task-sensor-layouts']);
            group(page, 'recording', 'Live recording controls', ['.telemetry-logging-card']);
            group(page, 'inventory', 'Signal inventory & providers', ['.stream-inventory']);
            group(page, 'query', 'Read-only query & response', ['.dashboard-overview > .command-bar', '#quick-command-output']);
            group(page, 'tools', 'Quick tools', ['.quick-tools']);
        } else if (id === 'live-data') {
            instrumentCards(page, 'live-data-view');
            group(page, 'raw', 'OBD-II observations', ['#raw-samples-heading', '#live-data-grid']);
            if (window.DarbotNativeApi.isNative()) group(page, 'semantic', 'Native definitions & observations', ['#native-observations-panel']);
        } else if (id === 'diagnostics') {
            const button = document.getElementById('read-codes');
            page.header.append(button, document.getElementById('diagnostics-status'));
            if (window.DarbotNativeApi.isNative()) {
                group(page, 'identity', 'Vehicle identity', ['#diagnostics-connection', '[aria-labelledby="diagnostic-vehicle-heading"]']);
                group(page, 'readiness', 'Emissions readiness', ['[aria-labelledby="diagnostic-readiness-heading"]']);
                group(page, 'dtc', 'Stored, pending & permanent DTCs', ['#diagnostics-dtc-categories']);
                group(page, 'errors', 'Diagnostic errors & unsupported fields', ['[aria-labelledby="diagnostic-errors-heading"]']);
            }
            group(page, 'response', 'Exact diagnostic response', ['.dtc-list']);
            group(page, 'write-policy', 'Clear-DTC policy', ['.dtc-detail']);
            group(page, 'about', 'Diagnostic availability', ['#diagnostics-description', '#diagnostics-native-availability']);
        } else if (id === 'recordings') {
            if (window.DarbotNativeApi.isNative()) {
                group(page, 'browser', 'Recording browser & export', ['.recording-browser']);
                group(page, 'observations', 'Stored observations', ['#recording-observations']);
                group(page, 'seek', 'Stored snapshot selector', ['[aria-labelledby="recording-replay-heading"]']);
            }
            group(page, 'about', 'Recording availability', [':scope > p']);
        } else if (id === 'external-tools') {
            page.header.appendChild(document.getElementById('tools-refresh'));
            if (window.DarbotNativeApi.isNative()) group(page, 'native', 'Native provider capabilities', ['#native-capabilities-panel']);
            group(page, 'references', 'Reference applications', ['.tool-grid']);
            group(page, 'capability-response', 'Exact capability response', ['details']);
            group(page, 'action-response', 'Last external action response', [':scope > h3', '#tools-output']);
            group(page, 'arguments', 'Legacy action arguments', ['.tool-fields']);
            group(page, 'about', 'Native scope & launch policy', ['.tool-description', '#external-tools-policy']);
        } else if (id === 'holley') {
            group(page, 'transport', 'Legacy transport controls', ['#holley-connect-form', '#holley-status']);
            group(page, 'message', 'Raw-message safety policy', ['#holley-send-form']);
            group(page, 'response', 'Transport response', ['#holley-output']);
            group(page, 'about', 'Holley provider & display references', ['.tool-description']);
        } else if (id === 'fobd') {
            instrumentCards(page, 'fobd-live-view');
            group(page, 'query', 'Source-attributed Ford signal read', ['#fobd-signal-query']);
            group(page, 'capabilities', 'Ford provider capability response', ['#fobd-refresh', '#fobd-output']);
            group(page, 'about', 'Ford presentation & provider scope', ['.tool-description']);
        } else if (id === 'commands') {
            group(page, 'query', 'Read-only query', ['#commands-description', '#command-form']);
            group(page, 'response', 'Exact query response', ['#result']);
        } else if (id === 'telemetry-summary') {
            group(page, 'summary', 'Observed telemetry summary', ['.chat-container']);
            group(page, 'about', 'Summary scope', ['.tool-description']);
        } else if (id === 'settings') {
            [...page.node.querySelectorAll(':scope > details')].forEach(function (section, index) {
                addCard(page, 'setting-' + index, section.querySelector('summary').textContent, [section]);
            });
        } else if (id === 'canbus') {
            group(page, 'discovery', 'CAN provider & discovery', ['.tool-description', ':scope > a', '.canbus-tools']);
            group(page, 'manual', 'Manual frame fields / safety policy', ['#canbus-send-form']);
            group(page, 'send-response', 'Manual frame response', ['#canbus-send-output']);
            group(page, 'monitor-response', 'Discovery & monitor response', ['.tool-output']);
        }
        const wrappers = [...page.node.querySelectorAll('.dashboard-overview,.native-diagnostic-grid,.diag-container,#native-diagnostics-panel,#native-recordings-panel,.button-container,.native-table-scroll')];
        wrappers.reverse().forEach(function (node) {
            if (!node.children.length && !node.textContent.trim()) {
                if (node.id) node.classList.add('viewport-empty-scaffold');
                else node.remove();
            }
        });
        const leftovers = [...page.node.children].filter(function (node) {
            return !node.matches('.viewport-card,.viewport-page-header,.viewport-empty-scaffold') &&
                !node.hidden && node.textContent.trim();
        });
        if (leftovers.length) addCard(page, 'information', 'Additional information', leftovers);
    }

    function selectCard(page, id, focus) {
        const target = page.cards.find(function (card) { return card.id === id; }) || page.cards[0];
        if (!target) return;
        page.selected = target;
        page.cards.forEach(function (card) { card.node.hidden = card !== target; });
        page.select.value = target.id;
        const index = page.cards.indexOf(target);
        page.previous.disabled = index === 0;
        page.next.disabled = index === page.cards.length - 1;
        setText(page.position, 'View ' + (index + 1) + ' of ' + page.cards.length);
        page.node.dataset.viewportCard = target.id;
        if (focus) page.select.focus({ preventScroll: true });
        schedule();
    }

    function pageNavigation(page) {
        const nav = element('nav', 'viewport-view-nav');
        nav.id = page.node.id + '-view-nav';
        nav.dataset.viewportUi = 'true';
        nav.setAttribute('aria-label', page.label + ' views');
        const previous = element('button', 'viewport-previous-view', 'Previous view');
        const next = element('button', 'viewport-next-view', 'Next view');
        previous.type = next.type = 'button';
        const label = element('label', 'viewport-view-label', 'View');
        const select = element('select', 'viewport-view-select');
        select.id = page.node.id + '-view-select';
        label.htmlFor = select.id;
        page.cards.forEach(function (card) {
            const option = element('option', '', card.label);
            option.value = card.id;
            select.appendChild(option);
        });
        label.appendChild(select);
        const position = element('output', 'viewport-view-status');
        const expand = element('button', 'viewport-expand-view', 'Full viewport');
        expand.type = 'button';
        expand.dataset.viewportLabel = 'Full viewport';
        expand.setAttribute('aria-pressed', 'false');
        expand.addEventListener('click', function () { toggleExpanded(page.selected.state.root, expand); });
        nav.append(previous, label, position, next, expand);
        page.header.after(nav);
        Object.assign(page, { select: select, previous: previous, next: next, position: position });
        select.addEventListener('change', function () { selectCard(page, select.value); });
        previous.addEventListener('click', function () { selectCard(page, page.cards[page.cards.indexOf(page.selected) - 1].id, true); });
        next.addEventListener('click', function () { selectCard(page, page.cards[page.cards.indexOf(page.selected) + 1].id, true); });
        selectCard(page, page.cards.some(function (card) { return card.id === 'instruments'; }) ? 'instruments' : page.cards[0].id);
    }

    function showPage(id, cardId, focus) {
        if (expanded) closeExpanded();
        const page = pages.get(id);
        if (!page) return;
        selectCard(page, cardId || page.selected.id);
        const compact = document.getElementById('compact-page-select');
        if (compact) compact.value = id;
        const focused = document.activeElement;
        if (focus || (focused && focused.closest('.page') && !focused.closest('.page.active'))) page.select.focus({ preventScroll: true });
    }

    function closeExpanded() {
        if (!expanded) return;
        const previous = expanded;
        expanded = null;
        previous.card.node.classList.remove('is-full-viewport');
        previous.card.state.leave.hidden = true;
        document.querySelectorAll('[data-viewport-expanded-inert]').forEach(function (node) {
            node.inert = false;
            delete node.dataset.viewportExpandedInert;
        });
        if (previous.button) {
            previous.button.textContent = previous.button.dataset.viewportLabel || 'Expand viewport';
            previous.button.setAttribute('aria-pressed', 'false');
        }
        selectCard(previous.page, previous.previousId);
        if (previous.button && previous.button.isConnected) previous.button.focus({ preventScroll: true });
        schedule();
    }

    function toggleExpanded(container, button) {
        if (expanded) { closeExpanded(); return; }
        const page = pages.get(container.closest('.page').id);
        const card = page.cards.find(function (entry) { return entry.node.contains(container); });
        const previousId = page.selected.id;
        selectCard(page, card.id);
        expanded = { page: page, card: card, previousId: previousId, button: button };
        card.node.classList.add('is-full-viewport');
        card.state.leave.hidden = false;
        document.querySelectorAll('#nav-pane,.presentation-context,.viewport-page-header,.viewport-view-nav').forEach(function (node) {
            if (!node.inert) {
                node.inert = true;
                node.dataset.viewportExpandedInert = 'true';
            }
        });
        button.textContent = 'Exit expanded view';
        button.setAttribute('aria-pressed', 'true');
        card.state.leave.focus({ preventScroll: true });
        schedule();
    }

    function openSchema(card, back, label, onClose) {
        if (detail) closeDetail();
        const owner = back.parentElement;
        const dialog = element('section', 'viewport-detail');
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-label', label + ' schema and provenance');
        const header = element('div', 'viewport-detail-header');
        const close = element('button', '', 'Return to reading');
        close.type = 'button';
        header.append(element('h2', '', label + ' / schema'), close);
        dialog.append(header, back);
        back.id = back.id || 'viewport-schema-body';
        document.body.appendChild(dialog);
        const state = contentPager(back, dialog, back.id);
        document.getElementById('app').inert = true;
        detail = { card: card, back: back, owner: owner, dialog: dialog, state: state, onClose: onClose };
        close.addEventListener('click', closeDetail);
        dialog.addEventListener('click', function (event) {
            if (event.target.closest('.live-card-return')) closeDetail(false);
        }, true);
        close.focus({ preventScroll: true });
        schedule();
    }

    function closeDetail(invoke) {
        if (!detail) return;
        const previous = detail;
        detail = null;
        previous.owner.appendChild(previous.back);
        previous.dialog.remove();
        roots.delete(previous.state);
        document.getElementById('app').inert = false;
        if (invoke !== false) previous.onClose();
        schedule();
    }

    function reveal(node) {
        const card = node.closest('.viewport-card');
        if (card) {
            const page = pages.get(card.closest('.page').id);
            selectCard(page, page.cards.find(function (entry) { return entry.node === card; }).id);
        }
        roots.forEach(function (state) {
            if (!state.root.contains(node)) return;
            layout(state);
            const index = state.pages.findIndex(function (content) {
                return content.some(function (unit) { return unit.node.contains(node) || node.contains(unit.node); });
            });
            if (index >= 0) showContent(state, index);
        });
    }

    function schedule() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(function () {
            scheduled = false;
            if (detail) {
                if (!detail.card.isConnected) closeDetail();
                else layout(detail.state);
                return;
            }
            synchronizeInstruments();
            roots.forEach(function (state) {
                if (!state.root.isConnected) roots.delete(state);
                else if (state.root.closest('.page.active,.reference-document') && state.root.getClientRects().length) layout(state);
            });
        });
    }

    function observe() {
        observer = new MutationObserver(function (mutations) {
            let changed = false;
            mutations.forEach(function (mutation) {
                const target = mutation.target.nodeType === Node.ELEMENT_NODE ? mutation.target : mutation.target.parentElement;
                if (!target || target.closest('[data-viewport-ui],[data-viewport-writing]')) return;
                const source = textSources.get(target);
                if (source && target.textContent === source.full) {
                    if (source.rendered !== source.full) setText(target, source.rendered);
                    return;
                }
                textSources.delete(target);
                if (target.closest('.page.active .viewport-card:not([hidden]),.viewport-detail,.reference-document,.viewport-page-header,.presentation-context')) {
                    changed = true;
                }
            });
            if (changed) schedule();
        });
        observer.observe(document.body, { childList: true, characterData: true, subtree: true });
        const resize = new ResizeObserver(schedule);
        resize.observe(document.getElementById('page-frame') || document.body);
        window.addEventListener('resize', schedule);
        document.addEventListener('toggle', schedule, true);
        document.addEventListener('invalid', function (event) {
            const card = event.target.closest('.viewport-card');
            if (!card) return;
            const page = pages.get(card.closest('.page').id);
            selectCard(page, page.cards.find(function (entry) { return entry.node === card; }).id);
            layout(page.selected.state);
            const index = page.selected.state.pages.findIndex(function (content) {
                return content.some(function (unit) { return unit.node.contains(event.target); });
            });
            if (index >= 0) showContent(page.selected.state, index);
            event.target.focus({ preventScroll: true });
        }, true);
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && detail) { event.preventDefault(); closeDetail(); }
            else if (event.key === 'Escape' && expanded) { event.preventDefault(); closeExpanded(); }
            else if (event.key === 'Tab' && (detail || expanded)) {
                const root = detail ? detail.dialog : expanded.card.node;
                const controls = [...root.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')]
                    .filter(function (node) { return !node.closest('[inert]') && node.getClientRects().length; });
                const destination = event.shiftKey ? controls[controls.length - 1] : controls[0];
                if (!root.contains(document.activeElement) ||
                    document.activeElement === (event.shiftKey ? controls[0] : controls[controls.length - 1])) {
                    if (destination) {
                        event.preventDefault();
                        destination.focus({ preventScroll: true });
                    }
                }
            }
        }, true);
    }

    function initialize() {
        if (ready) return;
        document.querySelectorAll('#page-frame > .page').forEach(function (node) {
            const link = document.querySelector('#nav-pane [data-page="' + node.id + '"]');
            const page = { node: node, label: link ? link.textContent : node.id, cards: [] };
            const header = element('header', 'viewport-page-header');
            const heading = node.querySelector(':scope > h2') || element('h2', '', page.label);
            header.appendChild(heading);
            node.prepend(header);
            page.header = header;
            pages.set(node.id, page);
            configurePage(page);
            pageNavigation(page);
        });
        const compact = element('select');
        compact.id = 'compact-page-select';
        compact.setAttribute('aria-label', 'Application page');
        pages.forEach(function (page, id) {
            const option = element('option', '', page.label);
            option.value = id;
            compact.appendChild(option);
        });
        document.querySelector('#nav-pane ul').before(compact);
        compact.addEventListener('change', function () {
            const link = document.querySelector('#nav-pane [data-page="' + compact.value + '"]');
            if (link) link.click();
        });
        const compactLayout = window.matchMedia('(max-width: 48rem), (max-height: 46rem)');
        compactLayout.addEventListener('change', function () {
            const focused = document.activeElement;
            if (compactLayout.matches && focused && focused.closest('#nav-pane ul')) compact.focus({ preventScroll: true });
            else if (!compactLayout.matches && focused === compact) {
                document.querySelector('#nav-pane [data-page="' + compact.value + '"]').focus({ preventScroll: true });
            }
        });
        document.body.dataset.viewportsReady = 'true';
        ready = true;
        showPage(document.querySelector('.page.active').id);
        observe();
        schedule();
    }

    function initializeReference() {
        const results = document.getElementById('results');
        if (!results || document.getElementById('app')) return;
        document.body.classList.add('reference-document');
        results.id = 'results';
        contentPager(results, results.parentElement, 'can-reference');
        ready = true;
        observe();
        schedule();
    }

    window.DarbotViewportCards = {
        initialize: initialize,
        showPage: showPage,
        refresh: schedule,
        isReady: function () { return ready; },
        toggleExpanded: toggleExpanded,
        openSchema: openSchema,
        reveal: reveal
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initializeReference);
    else initializeReference();
}());
