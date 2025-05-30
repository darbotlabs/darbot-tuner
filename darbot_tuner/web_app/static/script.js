document.addEventListener('DOMContentLoaded', () => {
    // Navigation
    const pages = document.querySelectorAll('.page');
    const navItems = document.querySelectorAll('#nav-pane li');
    const statusIndicator = document.getElementById('status');
    const connectionStatus = document.getElementById('connection-status');

    // Connection elements
    const scanBtn = document.getElementById('scan-btn');
    const connectBtn = document.getElementById('connect-btn');
    const disconnectBtn = document.getElementById('disconnect-btn');
    const deviceSelect = document.getElementById('bluetooth-devices');
    
    // Command elements
    const commandForm = document.getElementById('command-form');
    const quickCommandInput = document.getElementById('quick-command');
    const sendCommandBtn = document.getElementById('send-command-btn');
    const resultDiv = document.getElementById('result');

    // Tool launch buttons
    const startAndrobd = document.getElementById('start-androbd');
    const startFreediag = document.getElementById('start-freediag');
    const getCarInfo = document.getElementById('get-car-info');
    const getObdInfo = document.getElementById('get-obd-info');
    const launchCarHackingTool = document.getElementById('launch-carhacking-tool');
    
    // LLM Integration
    const llmInput = document.getElementById('llm-input');
    const llmSend = document.getElementById('llm-send');
    const llmChat = document.getElementById('llm-chat');

    // Settings
    const themeMode = document.getElementById('theme-mode');
    const unitsSelect = document.getElementById('units');
    const fontScale = document.getElementById('font-scale');
    const themeSwatches = document.querySelectorAll('.theme-swatch');
    
    // Dashboard display elements
    const rpmGauge = document.querySelector('#rpm-gauge .digital');
    const speedGauge = document.querySelector('#speed-gauge .digital');

    let isConnected = false;
    let liveDataInterval = null;
    
    // Navigation function
    function showPage(id) {
        pages.forEach(p => p.classList.toggle('active', p.id === id));
        navItems.forEach(li => li.classList.toggle('active', li.dataset.page === id));
    }

    navItems.forEach(li => {
        li.addEventListener('click', () => showPage(li.dataset.page));
    });


    // API Functions
    async function callApi(endpoint, options = {}) {
        try {
            const response = await fetch(endpoint, options);
            if (!response.ok) {
                throw new Error(`HTTP error ${response.status}`);
            }
            const data = await response.json();
            
            if (data.error) {
                throw new Error(data.error);
            }
            
            return data;
        } catch (err) {
            console.error('API Error:', err);
            throw err;
        }
    }

    async function checkConnectionStatus() {
        try {
            const data = await callApi('/api/status');
            updateConnectionStatus(data.connected);
        } catch (err) {
            updateConnectionStatus(false);
        }
    }

    function updateConnectionStatus(connected) {
        isConnected = connected;
        statusIndicator.textContent = connected ? '● Connected' : '● Disconnected';
        statusIndicator.className = connected ? 'connected' : 'disconnected';
        connectionStatus.textContent = connected ? 'Connected' : 'Disconnected';
        
        if (connected && !liveDataInterval) {
            startLiveDataUpdates();
        } else if (!connected && liveDataInterval) {
            stopLiveDataUpdates();
        }
    }

    // Connect to OBD-II device
    async function connectDevice() {
        try {
            updateConnectionStatus(false);
            connectionStatus.textContent = 'Connecting...';
            
            const data = await callApi('/api/connect');
            updateConnectionStatus(true);
            showNotification('Successfully connected to OBD-II device');
        } catch (err) {
            updateConnectionStatus(false);
            showNotification('Connection failed: ' + err.message, 'error');
        }
    }

    // Scan for Bluetooth devices
    async function scanForDevices() {
        try {
            deviceSelect.innerHTML = '<option value="">Scanning...</option>';
            const data = await callApi('/api/scan');
            
            deviceSelect.innerHTML = '<option value="">Select a device...</option>';
            data.devices.forEach(device => {
                const option = document.createElement('option');
                option.value = device.address;
                option.textContent = device.name || device.address;
                deviceSelect.appendChild(option);
            });
            
            showNotification('Found ' + data.devices.length + ' devices');
        } catch (err) {
            deviceSelect.innerHTML = '<option value="">Select a device...</option>';
            showNotification('Scan failed: ' + err.message, 'error');
        }
    }

    // Disconnect from OBD-II device
    async function disconnectDevice() {
        try {
            await callApi('/api/disconnect');
            updateConnectionStatus(false);
            showNotification('Disconnected from OBD-II device');
        } catch (err) {
            showNotification('Disconnect failed: ' + err.message, 'error');
        }
    }

    // Send OBD command
    async function sendCommand(command) {
        try {
            const data = await callApi('/api/command', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command })
            });
            
            if (resultDiv) {
                resultDiv.textContent = `Response: ${data.response}`;
            }
            return data.response;
        } catch (err) {
            if (resultDiv) {
                resultDiv.textContent = `Error: ${err.message}`;
            }
            throw err;
        }
    }

    // Tool Integration Functions
    async function launchAndrOBD() {
        try {
            const output = document.getElementById('androbd-output');
            output.textContent = 'Launching AndrOBD...';
            
            const data = await callApi('/api/launch/androbd', {
                method: 'POST'
            });
            
            output.textContent = data.output || 'AndrOBD launched successfully';
        } catch (err) {
            document.getElementById('androbd-output').textContent = 'Error: ' + err.message;
        }
    }

    async function launchFreeDiag() {
        try {
            const output = document.getElementById('freediag-output');
            output.textContent = 'Launching FreeDiag...';
            
            const data = await callApi('/api/launch/freediag', {
                method: 'POST'
            });
            
            output.textContent = data.output || 'FreeDiag launched successfully';
        } catch (err) {
            document.getElementById('freediag-output').textContent = 'Error: ' + err.message;
        }
    }

    async function getCarInformation() {
        try {
            const output = document.getElementById('carhacking-output');
            output.textContent = 'Getting car info...';
            
            const data = await callApi('/api/tools/car_info', {
                method: 'GET'
            });
            
            output.textContent = data.info || 'No car information available';
        } catch (err) {
            document.getElementById('carhacking-output').textContent = 'Error: ' + err.message;
        }
    }

    async function getObdInformation() {
        try {
            const output = document.getElementById('carhacking-output');
            output.textContent = 'Getting OBD info...';
            
            const data = await callApi('/api/tools/obd_info', {
                method: 'GET'
            });
            
            output.textContent = data.info || 'No OBD information available';
        } catch (err) {
            document.getElementById('carhacking-output').textContent = 'Error: ' + err.message;
        }
    }

    async function launchCarHackingTool() {
        const toolSelect = document.getElementById('carhacking-tool');
        const selectedTool = toolSelect.value;
        
        if (!selectedTool) {
            showNotification('Please select a tool first', 'error');
            return;
        }
        
        try {
            const output = document.getElementById('carhacking-output');
            output.textContent = `Launching ${selectedTool}...`;
            
            const data = await callApi('/api/tools/launch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tool: selectedTool })
            });
            
            output.textContent = data.output || `${selectedTool} launched successfully`;
        } catch (err) {
            document.getElementById('carhacking-output').textContent = 'Error: ' + err.message;
        }
    }

    // LLM Integration
    async function sendToLLM(message) {
        // Add user message to chat
        addChatMessage(message, 'user');
        
        try {
            // Show thinking indicator
            addChatMessage('Analyzing...', 'system thinking');
            
            // Call LLM API
            const data = await callApi('/api/llm/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message })
            });
            
            // Remove thinking indicator
            const thinkingMsg = llmChat.querySelector('.thinking');
            if (thinkingMsg) {
                llmChat.removeChild(thinkingMsg);
            }
            
            // Add AI response
            addChatMessage(data.response, 'ai');
        } catch (err) {
            // Remove thinking indicator
            const thinkingMsg = llmChat.querySelector('.thinking');
            if (thinkingMsg) {
                llmChat.removeChild(thinkingMsg);
            }
            
            // Add error message
            addChatMessage('Error: ' + err.message, 'system error');
        }
    }

    function addChatMessage(message, type) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}`;
        messageDiv.textContent = message;
        llmChat.appendChild(messageDiv);
        llmChat.scrollTop = llmChat.scrollHeight;
    }

    // Live data updates
    function startLiveDataUpdates() {
        liveDataInterval = setInterval(async () => {
            if (!isConnected) return;
            
            try {
                // Update RPM
                const rpm = await sendCommand('RPM');
                rpmGauge.textContent = typeof rpm === 'number' ? rpm.toFixed(0).padStart(4, '0') : '0000';
                
                // Update Speed
                const speed = await sendCommand('SPEED');
                speedGauge.textContent = typeof speed === 'number' ? speed.toFixed(0) : '0';
                
                // Update live data table
                updateLiveDataTable();
            } catch (err) {
                console.error('Error updating live data:', err);
            }
        }, 1000);
    }

    function stopLiveDataUpdates() {
        if (liveDataInterval) {
            clearInterval(liveDataInterval);
            liveDataInterval = null;
        }
    }

    async function updateLiveDataTable() {
        // This would typically fetch all active PIDs and update the table
        // For now, we'll just leave this as a placeholder
    }

    // Helper functions
    function showNotification(message, type = 'info') {
        // Simple notification system
        console.log(`[${type}] ${message}`);
        // Could add a proper toast notification system here
    }

    // Event Listeners
    if (connectBtn) {
        connectBtn.addEventListener('click', connectDevice);
    }
    
    if (disconnectBtn) {
        disconnectBtn.addEventListener('click', disconnectDevice);
    }
    
    if (scanBtn) {
        scanBtn.addEventListener('click', scanForDevices);
    }
    
    if (commandForm) {
        commandForm.addEventListener('submit', e => {
            e.preventDefault();
            const command = document.getElementById('command-input').value;
            if (command) {
                sendCommand(command);
            }
        });
    }
    
    if (sendCommandBtn && quickCommandInput) {
        sendCommandBtn.addEventListener('click', () => {
            const command = quickCommandInput.value;
            if (command) {
                sendCommand(command);
            }
        });
    }
    
    // Tool Integration Listeners
    if (startAndrobd) {
        startAndrobd.addEventListener('click', launchAndrOBD);
    }
    
    if (startFreediag) {
        startFreediag.addEventListener('click', launchFreeDiag);
    }
    
    if (getCarInfo) {
        getCarInfo.addEventListener('click', getCarInformation);
    }
    
    if (getObdInfo) {
        getObdInfo.addEventListener('click', getObdInformation);
    }
    
    if (launchCarHackingTool) {
        launchCarHackingTool.addEventListener('click', launchCarHackingTool);
    }
    
    // LLM Integration Listeners
    if (llmSend && llmInput) {
        llmSend.addEventListener('click', () => {
            const message = llmInput.value.trim();
            if (message) {
                sendToLLM(message);
                llmInput.value = '';
            }
        });
        
        llmInput.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                llmSend.click();
            }
        });
    }
    
    // Theme and settings listeners
    if (themeMode) {
        themeMode.addEventListener('change', () => {
            document.body.setAttribute('data-theme', themeMode.value);
        });
    }
    
    if (themeSwatches.length) {
        themeSwatches.forEach(swatch => {
            swatch.addEventListener('click', () => {
                document.body.setAttribute('data-theme-color', swatch.dataset.theme);
                themeSwatches.forEach(s => s.classList.remove('active'));
                swatch.classList.add('active');
            });
        });
    }
    
    // Initialize
    checkConnectionStatus();
=======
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
