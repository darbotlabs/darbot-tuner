document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('command-form');
    const resultDiv = document.getElementById('result');

    form.addEventListener('submit', function(event) {
        event.preventDefault();
        const command = document.getElementById('command').value;

        fetch('/api/command', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ command: command })
        })
        .then(response => response.json())
        .then(data => {
            if (data.error) {
                resultDiv.textContent = `Error: ${data.error}`;
            } else {
                resultDiv.textContent = `Response: ${data.response}`;
            }
        })
        .catch(error => {
            resultDiv.textContent = `Error: ${error}`;
        });
    });
});
