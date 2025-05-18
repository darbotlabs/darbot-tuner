document.addEventListener('DOMContentLoaded', function() {
    const resultsDiv = document.getElementById('results');
    const searchInput = document.getElementById('search');
    let data = {};

    fetch('/reference/canbus/data')
        .then(r => r.json())
        .then(json => {
            data = json;
            renderResults('');
        });

    searchInput.addEventListener('input', function() {
        renderResults(this.value.toLowerCase());
    });

    function renderResults(query) {
        resultsDiv.innerHTML = '';
        Object.keys(data).forEach(section => {
            const sec = data[section];
            const items = sec.items.concat(...Object.values(sec.subsections || {}).map(s => s.items));
            const filtered = items.filter(item => item.title.toLowerCase().includes(query) || (item.description || '').toLowerCase().includes(query));
            if (filtered.length) {
                const h2 = document.createElement('h2');
                h2.textContent = section;
                resultsDiv.appendChild(h2);
                const ul = document.createElement('ul');
                filtered.forEach(it => {
                    const li = document.createElement('li');
                    const a = document.createElement('a');
                    a.href = it.url;
                    a.textContent = it.title;
                    a.target = '_blank';
                    li.appendChild(a);
                    if (it.description) {
                        const span = document.createElement('span');
                        span.textContent = ' - ' + it.description;
                        li.appendChild(span);
                    }
                    ul.appendChild(li);
                });
                resultsDiv.appendChild(ul);
            }
        });
    }
});
