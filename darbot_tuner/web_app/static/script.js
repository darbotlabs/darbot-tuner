document.addEventListener('DOMContentLoaded', () => {
    const pages = document.querySelectorAll('.page');
    const navItems = document.querySelectorAll('#nav-pane li');

    function showPage(id) {
        pages.forEach(p => p.classList.toggle('active', p.id === id));
        navItems.forEach(li => li.classList.toggle('active', li.dataset.page === id));
    }

    navItems.forEach(li => {
        li.addEventListener('click', () => showPage(li.dataset.page));
    });

    const form = document.getElementById('command-form');
    const resultDiv = document.getElementById('result');

    function callApi(endpoint, options) {
        fetch(endpoint, options)
            .then(r => r.json())
            .then(data => {
                if (data.error) {
                    resultDiv.textContent = `Error: ${data.error}`;
                } else if (data.output) {
                    resultDiv.textContent = data.output;
                } else if (data.path) {
                    resultDiv.textContent = data.path;
                } else if (data.response) {
                    resultDiv.textContent = `Response: ${data.response}`;
                } else {
                    resultDiv.textContent = JSON.stringify(data);
                }
            })
            .catch(err => {
                resultDiv.textContent = `Error: ${err}`;
            });
    }

    if (form) {
        form.addEventListener('submit', e => {
            e.preventDefault();
            const command = document.getElementById('command-input').value;
            callApi('/api/command', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command })
            });
        });
    }
});
