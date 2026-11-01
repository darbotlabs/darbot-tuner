document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    const results = document.getElementById('results');
    const search = document.getElementById('search');
    let data = {};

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

            const heading = document.createElement('h2');
            heading.textContent = section;
            heading.id = section.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-');
            results.appendChild(heading);
            const list = document.createElement('ul');
            items.forEach(function (item) {
                const row = document.createElement('li');
                const link = document.createElement('a');
                link.href = item.url;
                link.textContent = item.title;
                if (!item.url.startsWith('#')) {
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                }
                row.appendChild(link);
                if (item.description) {
                    row.appendChild(document.createTextNode(' — ' + item.description));
                }
                list.appendChild(row);
            });
            results.appendChild(list);
        });
    }

    search.addEventListener('input', render);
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
            results.textContent = 'CAN reference unavailable: ' + error.message;
        });
});
