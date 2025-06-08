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
    const connectBtnCmd = document.getElementById('cmd-connect-btn');
    const disconnectBtnCmd = document.getElementById('cmd-disconnect-btn');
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
    const launchCarHackingBtn = document.getElementById('launch-carhacking-tool');
    
    // Holley Sniper elements
    const sniperConnect = document.getElementById('sniper-connect');
    const sniperTune = document.getElementById('sniper-tune');
    const sniperLogs = document.getElementById('sniper-logs');
    
    // CAN Bus elements
    const canbusScan = document.getElementById('canbus-scan');
    const canbusMonitor = document.getElementById('canbus-monitor');
    const canbusInject = document.getElementById('canbus-inject');
    
    // Display elements
    const displayTabs = document.querySelectorAll('.tab-btn');
    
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

    if (connectBtnCmd) {
        connectBtnCmd.addEventListener('click', connectDevice);
    }
    
    if (disconnectBtn) {
        disconnectBtn.addEventListener('click', disconnectDevice);
    }

    if (disconnectBtnCmd) {
        disconnectBtnCmd.addEventListener('click', disconnectDevice);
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
    
    if (launchCarHackingBtn) {
        launchCarHackingBtn.addEventListener('click', launchCarHackingTool);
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
    
    // Holley Sniper Integration
    if (sniperConnect) {
        sniperConnect.addEventListener('click', async () => {
            const address = prompt('Enter Holley Sniper Bluetooth address:');
            if (address) {
                try {
                    const response = await fetch('/api/holley/connect', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ address: address })
                    });
                    const result = await response.json();
                    showMessage(result.error || `Connected to Holley Sniper at ${result.address}`);
                } catch (error) {
                    showMessage(`Connection failed: ${error.message}`);
                }
            }
        });
    }
    
    // CAN Bus Tools
    if (canbusScan) {
        canbusScan.addEventListener('click', async () => {
            try {
                const response = await fetch('/api/tools/comprehensive_scan');
                const result = await response.json();
                updateOutput('canbus-output', JSON.stringify(result.results, null, 2));
            } catch (error) {
                updateOutput('canbus-output', `CAN scan failed: ${error.message}`);
            }
        });
    }
    
    if (canbusMonitor) {
        canbusMonitor.addEventListener('click', () => {
            showMessage('CAN monitoring would start here - requires hardware integration');
        });
    }
    
    if (canbusInject) {
        canbusInject.addEventListener('click', () => {
            showMessage('CAN message injection - requires hardware integration');
        });
    }
    
    // Display tab switching
    if (displayTabs.length) {
        displayTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                displayTabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                // Switch display content based on tab
                const tabName = tab.dataset.tab;
                switchDisplayTab(tabName);
            });
        });
    }
    
    // Quick tool access
    const toolCards = document.querySelectorAll('.tool-card');
    if (toolCards.length) {
        toolCards.forEach(card => {
            card.addEventListener('click', () => {
                const tool = card.dataset.tool;
                showPage(tool);
            });
        });
    }
    
    // Comprehensive vehicle info
    async function loadComprehensiveInfo() {
        try {
            const response = await fetch('/api/tools/vehicle_info');
            const result = await response.json();
            updateDashboardInfo(result.vehicle_info);
        } catch (error) {
            console.error('Failed to load comprehensive info:', error);
        }
    }
    
    // Tool capabilities check
    async function checkToolCapabilities() {
        try {
            const response = await fetch('/api/tools/capabilities');
            const result = await response.json();
            updateToolStatus(result.capabilities);
        } catch (error) {
            console.error('Failed to check tool capabilities:', error);
        }
    }
    
    // Microsoft NLWeb integration
    async function analyzeWithNLWeb(query) {
        try {
            const response = await fetch('/api/nlweb/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: query })
            });
            const result = await response.json();
            return result.analysis;
        } catch (error) {
            return `NLWeb analysis failed: ${error.message}`;
        }
    }
    
    // MCP integration
    async function integrateMCP() {
        try {
            const response = await fetch('/api/mcp/integrate', { method: 'POST' });
            const result = await response.json();
            console.log('MCP Integration:', result);
            return result;
        } catch (error) {
            console.error('MCP integration failed:', error);
        }
    }
    
    // Helper functions
    function switchDisplayTab(tabName) {
        // This would switch the Holley display content
        console.log(`Switching to ${tabName} tab`);
    }
    
    function updateDashboardInfo(info) {
        // Update dashboard with comprehensive vehicle info
        if (info.basic_info && info.basic_info.connected) {
            updateConnectionStatus(true);
        }
    }
    
    function updateToolStatus(capabilities) {
        // Update UI to show which tools are available
        console.log('Tool capabilities:', capabilities);
    }
    
    function showMessage(message) {
        // Show user messages
        alert(message); // Replace with better UI notification
    }
    
    function updateOutput(elementId, content) {
        const element = document.getElementById(elementId);
        if (element) {
            element.textContent = content;
        }
    }
    
    // Enhanced LLM integration with NLWeb
    async function sendToLLM(message) {
        if (!llmChat) return;
        
        // Add user message
        const userMsg = document.createElement('div');
        userMsg.className = 'message user';
        userMsg.textContent = message;
        llmChat.appendChild(userMsg);
        
        // Try NLWeb first, fallback to basic LLM
        try {
            const nlwebResponse = await analyzeWithNLWeb(message);
            const botMsg = document.createElement('div');
            botMsg.className = 'message bot';
            botMsg.textContent = nlwebResponse;
            llmChat.appendChild(botMsg);
        } catch (error) {
            // Fallback to basic LLM
            try {
                const response = await fetch('/api/llm/analyze', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ message: message })
                });
                const result = await response.json();
                const botMsg = document.createElement('div');
                botMsg.className = 'message bot';
                botMsg.textContent = result.response;
                llmChat.appendChild(botMsg);
            } catch (fallbackError) {
                const errorMsg = document.createElement('div');
                errorMsg.className = 'message error';
                errorMsg.textContent = 'Analysis failed. Please check connection.';
                llmChat.appendChild(errorMsg);
            }
        }
        
        llmChat.scrollTop = llmChat.scrollHeight;
    }
    
    // Initialize comprehensive functionality
    function initializeComprehensive() {
        loadComprehensiveInfo();
        checkToolCapabilities();
        integrateMCP();
    }
    
    // Initialize
    checkConnectionStatus();
    initializeComprehensive();
});
