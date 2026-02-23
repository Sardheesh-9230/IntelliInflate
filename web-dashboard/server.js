const WebSocket = require('ws');
const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

// Configuration
const WS_PORT = 8080;
const SERIAL_PORT = 'COM3'; // Change this to your ESP32 serial port
const BAUD_RATE = 115200;

// Create WebSocket server
const wss = new WebSocket.Server({ port: WS_PORT });

console.log(`🌐 WebSocket server started on ws://localhost:${WS_PORT}`);

// Serial port connection
let serialPort = null;
let parser = null;
let connectedClients = new Set();

// Try to connect to serial port
function connectToSerial() {
    try {
        serialPort = new SerialPort({
            path: SERIAL_PORT,
            baudRate: BAUD_RATE
        });

        parser = serialPort.pipe(new ReadlineParser({ delimiter: '\n' }));

        serialPort.on('open', () => {
            console.log(`📡 Serial port ${SERIAL_PORT} opened successfully`);
        });

        parser.on('data', (data) => {
            try {
                // Parse JSON data from ESP32
                const jsonData = JSON.parse(data);
                console.log('📊 Data received:', data);

                // Broadcast to all connected WebSocket clients
                broadcastToClients(jsonData);
            } catch (error) {
                // Ignore parse errors
                console.error('Parse error:', error.message);
            }
        });

        serialPort.on('error', (error) => {
            console.error('❌ Serial port error:', error.message);
        });

        serialPort.on('close', () => {
            console.log('📴 Serial port closed');
            setTimeout(connectToSerial, 5000); // Retry after 5 seconds
        });

    } catch (error) {
        console.error('❌ Failed to connect to serial port:', error.message);
        console.log('⏳ Retrying in 5 seconds...');
        setTimeout(connectToSerial, 5000);
    }
}

// WebSocket server events
wss.on('connection', (ws, req) => {
    const clientIp = req.socket.remoteAddress;
    console.log(`✅ New client connected from ${clientIp}`);
    connectedClients.add(ws);

    // Send welcome message
    ws.send(JSON.stringify({
        type: 'connection',
        message: 'Connected to IntelliInflate WebSocket Server',
        timestamp: new Date().toISOString()
    }));

    ws.on('message', (message) => {
        console.log(`📨 Received from client: ${message}`);
        
        // Forward commands to ESP32 if serial is connected
        if (serialPort && serialPort.isOpen) {
            serialPort.write(message + '\n');
        }
    });

    ws.on('close', () => {
        console.log(`👋 Client disconnected from ${clientIp}`);
        connectedClients.delete(ws);
    });

    ws.on('error', (error) => {
        console.error('❌ WebSocket error:', error.message);
        connectedClients.delete(ws);
    });
});

// Broadcast data to all connected clients
function broadcastToClients(data) {
    const message = JSON.stringify(data);
    let sentCount = 0;

    connectedClients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
            sentCount++;
        }
    });

    if (sentCount > 0) {
        console.log(`📤 Broadcasted to ${sentCount} client(s)`);
    }
}

// Start serial connection
connectToSerial();

// Demo mode - Generate mock data if serial is not connected
let demoInterval = null;

function startDemoMode() {
    console.log('🎮 Starting demo mode (no serial connection)');
    
    demoInterval = setInterval(() => {
        const mockData = {
            tires: [
                { pos: 0, pressure: 30 + Math.random() * 5, temp: 25 + Math.random() * 15 },
                { pos: 1, pressure: 30 + Math.random() * 5, temp: 25 + Math.random() * 15 },
                { pos: 2, pressure: 30 + Math.random() * 5, temp: 25 + Math.random() * 15 },
                { pos: 3, pressure: 30 + Math.random() * 5, temp: 25 + Math.random() * 15 }
            ],
            vehicle: {
                speed: Math.random() * 120,
                battery: 11.5 + Math.random() * 1.5,
                engineTemp: 70 + Math.random() * 40,
                fuel: 20 + Math.random() * 80,
                odometer: 12345 + Math.random() * 100,
                engineStatus: Math.floor(Math.random() * 5)
            }
        };

        broadcastToClients(mockData);
    }, 2000);
}

// Enable demo mode after 10 seconds if no serial connection
setTimeout(() => {
    if (!serialPort || !serialPort.isOpen) {
        startDemoMode();
    }
}, 10000);

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down server...');
    
    if (demoInterval) {
        clearInterval(demoInterval);
    }
    
    if (serialPort && serialPort.isOpen) {
        serialPort.close();
    }
    
    wss.close(() => {
        console.log('👋 WebSocket server closed');
        process.exit(0);
    });
});

console.log('ℹ️  Press Ctrl+C to stop the server');
