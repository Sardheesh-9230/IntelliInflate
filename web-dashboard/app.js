// IntelliInflate Dashboard - Main JavaScript

class IntelliInflateDashboard {
    constructor() {
        this.isConnected = false;
        this.isDemoMode = false;
        this.demoInterval = null;
        this.bluetoothDevice = null;
        this.bluetoothCharacteristic = null;
        this.websocket = null;
        this.serialPort = null;
        
        // Data storage
        this.currentData = {
            tires: [
                { position: 0, pressure: 0, temperature: 0 },
                { position: 1, pressure: 0, temperature: 0 },
                { position: 2, pressure: 0, temperature: 0 },
                { position: 3, pressure: 0, temperature: 0 }
            ],
            vehicle: {
                speed: 0,
                battery: 0,
                engineTemp: 0,
                fuel: 0,
                odometer: 0,
                engineStatus: 0
            }
        };
        
        this.alerts = [];
        this.pressureHistory = { labels: [], datasets: [] };
        this.temperatureHistory = { labels: [], datasets: [] };
        
        this.init();
    }
    
    init() {
        this.setupEventListeners();
        this.initializeCharts();
        this.updateUI();
    }
    
    setupEventListeners() {
        // Demo mode button
        document.getElementById('demoModeBtn').addEventListener('click', () => {
            this.toggleDemoMode();
        });
        
        // Connect button
        document.getElementById('connectBtn').addEventListener('click', () => {
            this.showConnectionModal();
        });
        
        // Modal close
        document.getElementById('modalClose').addEventListener('click', () => {
            this.hideConnectionModal();
        });
        
        // Connection options
        document.getElementById('bluetoothConnect').addEventListener('click', () => {
            this.connectViaBluetooth();
        });
        
        document.getElementById('websocketConnect').addEventListener('click', () => {
            this.connectViaWebSocket();
        });
        
        document.getElementById('serialConnect').addEventListener('click', () => {
            this.connectViaSerial();
        });
        
        // Close modal on outside click
        document.getElementById('connectionModal').addEventListener('click', (e) => {
            if (e.target.id === 'connectionModal') {
                this.hideConnectionModal();
            }
        });
    }
    
    // Demo Mode
    toggleDemoMode() {
        this.isDemoMode = !this.isDemoMode;
        const btn = document.getElementById('demoModeBtn');
        
        if (this.isDemoMode) {
            btn.textContent = '⏸️ Stop Demo';
            btn.classList.add('active');
            this.startDemoMode();
            this.updateConnectionStatus('Demo Mode', true);
            document.getElementById('dataSource').textContent = 'Data source: Demo Mode (Simulated)';
        } else {
            btn.textContent = '🎮 Demo Mode';
            btn.classList.remove('active');
            this.stopDemoMode();
            this.updateConnectionStatus('Disconnected', false);
            document.getElementById('dataSource').textContent = 'Data source: Not connected';
        }
    }
    
    startDemoMode() {
        this.demoInterval = setInterval(() => {
            this.generateDemoData();
        }, 2000);
        this.generateDemoData(); // Initial data
    }
    
    stopDemoMode() {
        if (this.demoInterval) {
            clearInterval(this.demoInterval);
            this.demoInterval = null;
        }
    }
    
    generateDemoData() {
        // Generate realistic demo data
        const tires = [
            { pos: 0, pressure: 30 + Math.random() * 5, temp: 25 + Math.random() * 15 },
            { pos: 1, pressure: 30 + Math.random() * 5, temp: 25 + Math.random() * 15 },
            { pos: 2, pressure: 30 + Math.random() * 5, temp: 25 + Math.random() * 15 },
            { pos: 3, pressure: 30 + Math.random() * 5, temp: 25 + Math.random() * 15 }
        ];
        
        const vehicle = {
            speed: Math.random() * 120,
            battery: 11.5 + Math.random() * 1.5,
            engineTemp: 70 + Math.random() * 40,
            fuel: 20 + Math.random() * 80,
            odometer: 12345 + Math.random() * 100,
            engineStatus: Math.floor(Math.random() * 5)
        };
        
        this.processData({ tires, vehicle });
    }
    
    // Connection Methods
    showConnectionModal() {
        document.getElementById('connectionModal').classList.add('active');
    }
    
    hideConnectionModal() {
        document.getElementById('connectionModal').classList.remove('active');
    }
    
    async connectViaBluetooth() {
        try {
            if (!navigator.bluetooth) {
                alert('Web Bluetooth is not supported in this browser. Please use Chrome or Edge.');
                return;
            }
            
            this.showConnectionProgress('Scanning for ESP32 devices...');
            
            // Request Bluetooth device
            this.bluetoothDevice = await navigator.bluetooth.requestDevice({
                filters: [{ namePrefix: 'ESP32' }],
                optionalServices: ['0000ffe0-0000-1000-8000-00805f9b34fb']
            });
            
            this.showConnectionProgress('Connecting to ' + this.bluetoothDevice.name + '...');
            
            // Connect to GATT server
            const server = await this.bluetoothDevice.gatt.connect();
            const service = await server.getPrimaryService('0000ffe0-0000-1000-8000-00805f9b34fb');
            this.bluetoothCharacteristic = await service.getCharacteristic('0000ffe1-0000-1000-8000-00805f9b34fb');
            
            // Start notifications
            await this.bluetoothCharacteristic.startNotifications();
            this.bluetoothCharacteristic.addEventListener('characteristicvaluechanged', (event) => {
                const value = new TextDecoder().decode(event.target.value);
                this.handleBluetoothData(value);
            });
            
            this.isConnected = true;
            this.updateConnectionStatus('Connected via Bluetooth', true);
            document.getElementById('dataSource').textContent = 'Data source: ESP32 Bluetooth';
            this.hideConnectionModal();
            
        } catch (error) {
            console.error('Bluetooth connection error:', error);
            alert('Failed to connect via Bluetooth: ' + error.message);
            this.hideConnectionModal();
        }
    }
    
    async connectViaWebSocket() {
        try {
            this.showConnectionProgress('Connecting to WebSocket server...');
            
            // Connect to local WebSocket server
            const wsUrl = prompt('Enter WebSocket URL:', 'ws://localhost:8080');
            if (!wsUrl) return;
            
            this.websocket = new WebSocket(wsUrl);
            
            this.websocket.onopen = () => {
                this.isConnected = true;
                this.updateConnectionStatus('Connected via WebSocket', true);
                document.getElementById('dataSource').textContent = 'Data source: WebSocket Server';
                this.hideConnectionModal();
            };
            
            this.websocket.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    this.processData(data);
                } catch (error) {
                    console.error('WebSocket data parse error:', error);
                }
            };
            
            this.websocket.onerror = (error) => {
                console.error('WebSocket error:', error);
                alert('WebSocket connection failed. Make sure the server is running.');
                this.hideConnectionModal();
            };
            
            this.websocket.onclose = () => {
                this.isConnected = false;
                this.updateConnectionStatus('Disconnected', false);
                document.getElementById('dataSource').textContent = 'Data source: Not connected';
            };
            
        } catch (error) {
            console.error('WebSocket connection error:', error);
            alert('Failed to connect via WebSocket: ' + error.message);
            this.hideConnectionModal();
        }
    }
    
    async connectViaSerial() {
        try {
            if (!('serial' in navigator)) {
                alert('Web Serial is not supported in this browser. Please use Chrome or Edge.');
                return;
            }
            
            this.showConnectionProgress('Requesting serial port access...');
            
            // Request serial port
            this.serialPort = await navigator.serial.requestPort();
            await this.serialPort.open({ baudRate: 115200 });
            
            this.isConnected = true;
            this.updateConnectionStatus('Connected via Serial', true);
            document.getElementById('dataSource').textContent = 'Data source: USB Serial';
            this.hideConnectionModal();
            
            // Read data
            const decoder = new TextDecoderStream();
            this.serialPort.readable.pipeTo(decoder.writable);
            const reader = decoder.readable.getReader();
            
            let buffer = '';
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                
                buffer += value;
                const lines = buffer.split('\n');
                buffer = lines.pop();
                
                for (const line of lines) {
                    try {
                        const data = JSON.parse(line);
                        this.processData(data);
                    } catch (error) {
                        // Ignore parse errors
                    }
                }
            }
            
        } catch (error) {
            console.error('Serial connection error:', error);
            alert('Failed to connect via Serial: ' + error.message);
            this.hideConnectionModal();
        }
    }
    
    showConnectionProgress(message) {
        document.querySelector('.connection-options').style.display = 'none';
        document.getElementById('connectionDetails').style.display = 'block';
        document.getElementById('connectionMessage').textContent = message;
    }
    
    handleBluetoothData(data) {
        try {
            const jsonData = JSON.parse(data);
            this.processData(jsonData);
        } catch (error) {
            console.error('Bluetooth data parse error:', error);
        }
    }
    
    // Data Processing
    processData(data) {
        this.currentData = data;
        this.updateUI();
        this.updateCharts();
        this.checkAlerts();
        this.updateLastUpdate();
    }
    
    updateUI() {
        this.updateVehicleStats();
        this.updateTireData();
        this.updateHealthStatus();
    }
    
    updateVehicleStats() {
        const { vehicle } = this.currentData;
        
        document.getElementById('speedValue').textContent = vehicle.speed.toFixed(1);
        document.getElementById('fuelValue').textContent = vehicle.fuel.toFixed(0);
        document.getElementById('fuelFill').style.width = vehicle.fuel + '%';
        document.getElementById('engineTempValue').textContent = vehicle.engineTemp.toFixed(1);
        document.getElementById('batteryValue').textContent = vehicle.battery.toFixed(1);
        document.getElementById('odometerValue').textContent = vehicle.odometer.toFixed(1);
        
        const engineStatus = ['OFF', 'IDLE', 'RUNNING', 'WARNING', 'ERROR'][vehicle.engineStatus] || 'OFF';
        const statusElement = document.getElementById('engineStatusValue');
        statusElement.textContent = engineStatus;
        statusElement.className = 'stat-value engine-status ' + engineStatus;
    }
    
    updateTireData() {
        const { tires } = this.currentData;
        const tireIds = ['tireFrontLeft', 'tireFrontRight', 'tireRearLeft', 'tireRearRight'];
        
        tires.forEach((tire, index) => {
            const tireElement = document.getElementById(tireIds[tire.pos]);
            if (!tireElement) return;
            
            const pressureValue = tire.pressure.toFixed(1);
            const tempValue = tire.temperature.toFixed(1);
            
            tireElement.querySelector('.pressure-value').textContent = pressureValue + ' PSI';
            tireElement.querySelector('.temp-value').textContent = tempValue + ' °C';
            
            // Determine health status
            const health = this.getTireHealth(tire.pressure);
            tireElement.className = 'tire ' + tireElement.className.split(' ')[1] + ' ' + health;
        });
    }
    
    getTireHealth(pressure) {
        const optimal = 32.0;
        if (pressure < optimal * 0.8 || pressure > optimal * 1.3) return 'critical';
        if (pressure < optimal * 0.9 || pressure > optimal * 1.2) return 'warning';
        return 'good';
    }
    
    updateHealthStatus() {
        const healthLevel = this.calculateOverallHealth();
        const healthCard = document.getElementById('healthStatus');
        const healthIcon = healthCard.querySelector('.health-icon');
        const healthText = healthCard.querySelector('.health-text');
        const healthDesc = document.getElementById('healthDescription');
        
        healthCard.className = 'health-status ' + healthLevel;
        
        switch (healthLevel) {
            case 'excellent':
                healthIcon.textContent = '✓';
                healthText.textContent = 'Excellent';
                healthDesc.textContent = 'All systems operating normally';
                break;
            case 'good':
                healthIcon.textContent = '✓';
                healthText.textContent = 'Good';
                healthDesc.textContent = 'Vehicle is in good condition';
                break;
            case 'warning':
                healthIcon.textContent = '⚠️';
                healthText.textContent = 'Warning';
                healthDesc.textContent = 'Some issues require attention';
                break;
            case 'critical':
                healthIcon.textContent = '⚠️';
                healthText.textContent = 'Critical';
                healthDesc.textContent = 'Immediate action required!';
                break;
        }
    }
    
    calculateOverallHealth() {
        if (this.alerts.some(a => a.severity === 'critical')) return 'critical';
        if (this.alerts.some(a => a.severity === 'warning')) return 'warning';
        if (this.alerts.length > 0) return 'good';
        return 'excellent';
    }
    
    checkAlerts() {
        this.alerts = [];
        const { tires, vehicle } = this.currentData;
        
        // Check tires
        tires.forEach((tire, index) => {
            const positions = ['Front Left', 'Front Right', 'Rear Left', 'Rear Right'];
            const health = this.getTireHealth(tire.pressure);
            
            if (health === 'critical') {
                this.alerts.push({
                    severity: 'critical',
                    title: `${positions[tire.pos]} Tire Pressure Critical`,
                    message: `Pressure: ${tire.pressure.toFixed(1)} PSI`
                });
            } else if (health === 'warning') {
                this.alerts.push({
                    severity: 'warning',
                    title: `${positions[tire.pos]} Tire Pressure Warning`,
                    message: `Pressure: ${tire.pressure.toFixed(1)} PSI`
                });
            }
            
            if (tire.temperature > 100) {
                this.alerts.push({
                    severity: 'critical',
                    title: `${positions[tire.pos]} Tire Temperature Critical`,
                    message: `Temperature: ${tire.temperature.toFixed(1)}°C`
                });
            } else if (tire.temperature > 80) {
                this.alerts.push({
                    severity: 'warning',
                    title: `${positions[tire.pos]} Tire Temperature High`,
                    message: `Temperature: ${tire.temperature.toFixed(1)}°C`
                });
            }
        });
        
        // Check engine temp
        if (vehicle.engineTemp > 120) {
            this.alerts.push({
                severity: 'critical',
                title: 'Engine Temperature Critical',
                message: `Temperature: ${vehicle.engineTemp.toFixed(1)}°C`
            });
        } else if (vehicle.engineTemp > 100) {
            this.alerts.push({
                severity: 'warning',
                title: 'Engine Temperature High',
                message: `Temperature: ${vehicle.engineTemp.toFixed(1)}°C`
            });
        }
        
        // Check battery
        if (vehicle.battery < 11.0) {
            this.alerts.push({
                severity: 'critical',
                title: 'Battery Voltage Critical',
                message: `Voltage: ${vehicle.battery.toFixed(1)}V`
            });
        } else if (vehicle.battery < 11.5) {
            this.alerts.push({
                severity: 'warning',
                title: 'Battery Voltage Low',
                message: `Voltage: ${vehicle.battery.toFixed(1)}V`
            });
        }
        
        // Check fuel
        if (vehicle.fuel < 5) {
            this.alerts.push({
                severity: 'critical',
                title: 'Fuel Level Critical',
                message: `Fuel: ${vehicle.fuel.toFixed(0)}%`
            });
        } else if (vehicle.fuel < 15) {
            this.alerts.push({
                severity: 'warning',
                title: 'Fuel Level Low',
                message: `Fuel: ${vehicle.fuel.toFixed(0)}%`
            });
        }
        
        this.displayAlerts();
    }
    
    displayAlerts() {
        const alertsSection = document.getElementById('alertsSection');
        const alertsList = document.getElementById('alertsList');
        const alertCount = document.getElementById('alertCount');
        
        if (this.alerts.length === 0) {
            alertsSection.style.display = 'none';
            return;
        }
        
        alertsSection.style.display = 'block';
        alertCount.textContent = this.alerts.length;
        
        alertsList.innerHTML = this.alerts.map(alert => `
            <div class="alert-item ${alert.severity}">
                <div class="alert-icon">${alert.severity === 'critical' ? '🚨' : '⚠️'}</div>
                <div class="alert-content">
                    <h4>${alert.title}</h4>
                    <p>${alert.message}</p>
                </div>
            </div>
        `).join('');
    }
    
    // Charts
    initializeCharts() {
        // Pressure Chart
        const pressureCtx = document.getElementById('pressureChart').getContext('2d');
        this.pressureChart = new Chart(pressureCtx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'Front Left', borderColor: '#10b981', data: [], tension: 0.4 },
                    { label: 'Front Right', borderColor: '#3b82f6', data: [], tension: 0.4 },
                    { label: 'Rear Left', borderColor: '#f59e0b', data: [], tension: 0.4 },
                    { label: 'Rear Right', borderColor: '#ef4444', data: [], tension: 0.4 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { labels: { color: '#f1f5f9' } }
                },
                scales: {
                    x: { ticks: { color: '#cbd5e1' }, grid: { color: '#334155' } },
                    y: { ticks: { color: '#cbd5e1' }, grid: { color: '#334155' } }
                }
            }
        });
        
        // Temperature Chart
        const tempCtx = document.getElementById('temperatureChart').getContext('2d');
        this.temperatureChart = new Chart(tempCtx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    { label: 'Front Left', borderColor: '#10b981', data: [], tension: 0.4 },
                    { label: 'Front Right', borderColor: '#3b82f6', data: [], tension: 0.4 },
                    { label: 'Rear Left', borderColor: '#f59e0b', data: [], tension: 0.4 },
                    { label: 'Rear Right', borderColor: '#ef4444', data: [], tension: 0.4 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { labels: { color: '#f1f5f9' } }
                },
                scales: {
                    x: { ticks: { color: '#cbd5e1' }, grid: { color: '#334155' } },
                    y: { ticks: { color: '#cbd5e1' }, grid: { color: '#334155' } }
                }
            }
        });
    }
    
    updateCharts() {
        const timestamp = new Date().toLocaleTimeString();
        const { tires } = this.currentData;
        
        // Update pressure chart
        this.pressureChart.data.labels.push(timestamp);
        tires.forEach((tire, index) => {
            this.pressureChart.data.datasets[index].data.push(tire.pressure);
        });
        
        // Keep only last 20 data points
        if (this.pressureChart.data.labels.length > 20) {
            this.pressureChart.data.labels.shift();
            this.pressureChart.data.datasets.forEach(dataset => dataset.data.shift());
        }
        this.pressureChart.update('none');
        
        // Update temperature chart
        this.temperatureChart.data.labels.push(timestamp);
        tires.forEach((tire, index) => {
            this.temperatureChart.data.datasets[index].data.push(tire.temperature);
        });
        
        if (this.temperatureChart.data.labels.length > 20) {
            this.temperatureChart.data.labels.shift();
            this.temperatureChart.data.datasets.forEach(dataset => dataset.data.shift());
        }
        this.temperatureChart.update('none');
    }
    
    updateConnectionStatus(status, connected) {
        const statusElement = document.getElementById('connectionStatus');
        const statusDot = statusElement.querySelector('.status-dot');
        const statusText = statusElement.querySelector('.status-text');
        
        statusDot.className = 'status-dot ' + (connected ? 'connected' : 'disconnected');
        statusText.textContent = status;
    }
    
    updateLastUpdate() {
        const now = new Date().toLocaleTimeString();
        document.getElementById('lastUpdate').textContent = `Last update: ${now}`;
    }
}

// Initialize dashboard when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.dashboard = new IntelliInflateDashboard();
});
