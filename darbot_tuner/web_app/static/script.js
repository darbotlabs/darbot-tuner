document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('command-form');
    const resultDiv = document.getElementById('result');

    function callApi(endpoint, options) {
        fetch(endpoint, options)
            .then(response => response.json())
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
            .catch(error => {
                resultDiv.textContent = `Error: ${error}`;
            });
    }

    form.addEventListener('submit', function(event) {
        event.preventDefault();
        const command = document.getElementById('command').value;
        callApi('/api/command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ command })
        });
    });

    document.getElementById('car-info-btn').addEventListener('click', function() {
        callApi('/api/car_info', { method: 'POST' });
    });

    document.getElementById('obd-info-btn').addEventListener('click', function() {
        callApi('/api/obd_info', { method: 'POST' });
    });

    document.getElementById('scan-btn').addEventListener('click', function() {
        callApi('/api/freediag_scan', { method: 'POST' });
    });

    document.getElementById('androbd-btn').addEventListener('click', function() {
        callApi('/api/androbd', { method: 'POST' });
    });

    document.getElementById('can-ref-btn').addEventListener('click', function() {
        callApi('/api/can_reference', { method: 'POST' });
    });
});
