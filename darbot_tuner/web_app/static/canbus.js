document.addEventListener('DOMContentLoaded', async function() {
    const response = await fetch('../canbus_reference.json');
    const data = await response.json();
    const searchInput = document.getElementById('search');
    const resultsDiv = document.getElementById('results');

    function render(filter) {
        resultsDiv.innerHTML = '';
        data.sections.forEach(section => {
            const items = section.items.filter(it => !filter || it.text.toLowerCase().includes(filter));
            if (items.length) {
                const h2 = document.createElement('h2');
                h2.textContent = section.title;
                resultsDiv.appendChild(h2);
                const ul = document.createElement('ul');
                items.forEach(it => {
                    const li = document.createElement('li');
                    const a = document.createElement('a');
                    a.textContent = it.text;
                    if (it.link) { a.href = it.link; a.target = '_blank'; }
                    li.appendChild(a);
                    ul.appendChild(li);
                });
                resultsDiv.appendChild(ul);
            }
        });
    }

    render('');
    searchInput.addEventListener('input', () => {
        render(searchInput.value.toLowerCase());
    });
});
