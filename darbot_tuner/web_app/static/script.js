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
    const carhackOut = document.getElementById('carhack-output');
    const androbdOut = document.getElementById('androbd-output');
    const connectBtn = document.getElementById('connect-btn');
    const disconnectBtn = document.getElementById('disconnect-btn');

    function callApi(endpoint, options, outputEl) {
        fetch(endpoint, options)
            .then(r => r.json())
            .then(data => {
                const target = outputEl || resultDiv;
                if (!target) return;
                if (data.error) {
                    target.textContent = `Error: ${data.error}`;
                } else if (data.output) {
                    target.textContent = data.output;
                } else if (data.path) {
                    target.textContent = data.path;
                } else if (data.response) {
                    target.textContent = `Response: ${data.response}`;
                } else {
                    target.textContent = JSON.stringify(data);
                }
            })
            .catch(err => {
                const target = outputEl || resultDiv;
                if (target) target.textContent = `Error: ${err}`;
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
            }, resultDiv);
        });
    }

    const carInfoBtn = document.getElementById('carinfo-btn');
    const obdInfoBtn = document.getElementById('obdinfo-btn');
    const androbdForm = document.getElementById('androbd-form');

    carInfoBtn?.addEventListener('click', () => {
        callApi('/api/carinfo', {}, carhackOut);
    });

    obdInfoBtn?.addEventListener('click', () => {
        callApi('/api/obdinfo', {}, carhackOut);
    });


    connectBtn?.addEventListener('click', () => {
        callApi('/api/connect', { method: 'POST' }, resultDiv);
    });

    disconnectBtn?.addEventListener('click', () => {
        callApi('/api/disconnect', { method: 'POST' }, resultDiv);
    });

    androbdForm?.addEventListener('submit', e => {
        e.preventDefault();
        const args = document.getElementById('androbd-args').value;
        callApi('/api/androbd', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ args })
        }, androbdOut);
    });
});
