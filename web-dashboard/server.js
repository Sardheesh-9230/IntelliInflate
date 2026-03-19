require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const WebSocket  = require('ws');
const { MongoClient } = require('mongodb');
const { SerialPort }  = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

// ── Config ───────────────────────────────────────────────────────────────────
const HTTP_PORT  = parseInt(process.env.PORT || process.env.HTTP_PORT || '3000', 10);
const WS_PATH    = process.env.WS_PATH || '/ws';
const ENABLE_SERIAL = process.env.ENABLE_SERIAL !== 'false' && !process.env.RENDER;
const SERIAL_PORT = process.env.SERIAL_PORT || 'COM3';
const BAUD_RATE  = parseInt(process.env.BAUD_RATE) || 115200;
const MONGODB_URI = process.env.MONGODB_URI || '';
const MONGODB_DB  = process.env.MONGODB_DB  || 'intellinflate_db';

// ── MongoDB ──────────────────────────────────────────────────────────────────
let db = null;

async function connectMongo() {
    if (!MONGODB_URI || MONGODB_URI.includes('<username>')) {
        console.warn('⚠️  MongoDB URI not set in .env — database writes disabled');
        return;
    }
    try {
        const client = new MongoClient(MONGODB_URI, {
            // Prefer IPv4 to avoid IPv6/NAT64 TLS issues seen on some networks.
            family: 4,
            serverSelectionTimeoutMS: 30000,
            connectTimeoutMS: 30000
        });
        await client.connect();
        db = client.db(MONGODB_DB);
        console.log(`✅ MongoDB connected → ${MONGODB_DB}`);

        // Explicitly create collections when they do not exist yet.
        const requiredCollections = ['tire_scans', 'vehicles', 'service_history', 'users'];
        const existing = await db.listCollections({}, { nameOnly: true }).toArray();
        const existingNames = new Set(existing.map(c => c.name));
        for (const name of requiredCollections) {
            if (!existingNames.has(name)) {
                await db.createCollection(name);
                console.log(`🆕 Collection created: ${name}`);
            }
        }

        // Ensure indexes on the collections
        await db.collection('tire_scans').createIndex({ licensePlate: 1, timestampMillis: -1 });
        await db.collection('vehicles').createIndex({ licensePlate: 1 }, { unique: true });
        await db.collection('service_history').createIndex({ licensePlate: 1, performedAtMillis: -1 });
        await db.collection('users').createIndex({ email: 1 }, { unique: true });
        console.log('📑 Indexes ensured on all collections');
    } catch (err) {
        console.error('❌ MongoDB connection failed:', err.message);
        if (err.cause?.message) {
            console.error('   cause:', err.cause.message);
        }
        console.error('   hint: verify Atlas IP allowlist, DB user, and local TLS/proxy path');
    }
}

// Save a scan document (called from serial parser + HTTP route)
async function saveScan(doc) {
    if (!db) return;
    try {
        await db.collection('tire_scans').insertOne({ ...doc, insertedAt: new Date() });
        console.log(`💾 tire_scans saved [${doc.tirePosition}] score=${doc.overallScore}`);

        // Auto-log service event
        await db.collection('service_history').insertOne({
            serviceId: require('crypto').randomUUID(),
            vehicleId: doc.vehicleId || '',
            licensePlate: doc.licensePlate || '',
            serviceType: 'TYRE_SCAN',
            description: `Tyre scan: ${doc.tirePosition} — score ${doc.overallScore}/100`,
            performedAtMillis: doc.timestampMillis || Date.now(),
            costEstimate: 0,
            insertedAt: new Date()
        });
    } catch (err) {
        console.error('❌ saveScan error:', err.message);
    }
}

// ── Express HTTP server (ESP32 WiFi endpoint) ─────────────────────────────────
const app = express();
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', db: db ? 'connected' : 'disconnected', ts: Date.now() });
});

/**
 * POST /api/scan
 * ESP32 sends a tire scan payload over WiFi to this endpoint.
 *
 * Expected JSON body:
 * {
 *   "licensePlate": "ABC-1234",
 *   "vehicleId": "VEH-001",
 *   "tirePosition": "FRONT_LEFT",    // FRONT_LEFT | FRONT_RIGHT | REAR_LEFT | REAR_RIGHT
 *   "overallScore": 88,
 *   "healthStatus": "GOOD",
 *   "hasCracks": false,
 *   "crackSeverity": "NONE",
 *   "hasForeignObjects": false,
 *   "hasSidewallDamage": false,
 *   "averageTreadDepth": 6.5,
 *   "estimatedRemainingLifeKm": 18000,
 *   "aiModelVersion": "v2.1.0"
 * }
 */
app.post('/api/scan', async (req, res) => {
    const data = req.body;
    if (!data.tirePosition || data.overallScore === undefined) {
        return res.status(400).json({ error: 'tirePosition and overallScore are required' });
    }
    const doc = {
        scanId: require('crypto').randomUUID(),
        timestampMillis: Date.now(),
        ...data
    };
    await saveScan(doc);
    broadcastToClients({ type: 'scan', ...doc });
    res.status(201).json({ ok: true, scanId: doc.scanId });
});

/**
 * POST /api/vehicle
 * Register or update a vehicle (upsert by licensePlate).
 */
app.post('/api/vehicle', async (req, res) => {
    const data = req.body;
    if (!data.licensePlate) return res.status(400).json({ error: 'licensePlate required' });
    if (db) {
        await db.collection('vehicles').updateOne(
            { licensePlate: data.licensePlate },
            { $set: { ...data, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
            { upsert: true }
        );
    }
    broadcastToClients({ type: 'vehicle', ...data });
    res.status(200).json({ ok: true });
});

/**
 * GET /api/scans/:licensePlate
 * Fetch latest 50 scans for a plate — used by Android app.
 */
app.get('/api/scans/:licensePlate', async (req, res) => {
    if (!db) return res.json([]);
    const scans = await db.collection('tire_scans')
        .find({ licensePlate: req.params.licensePlate })
        .sort({ timestampMillis: -1 })
        .limit(50)
        .toArray();
    res.json(scans);
});

/**
 * GET /api/history/:licensePlate
 * Fetch service history for a plate.
 */
app.get('/api/history/:licensePlate', async (req, res) => {
    if (!db) return res.json([]);
    const history = await db.collection('service_history')
        .find({ licensePlate: req.params.licensePlate })
        .sort({ performedAtMillis: -1 })
        .limit(100)
        .toArray();
    res.json(history);
});

const httpServer = app.listen(HTTP_PORT, () => {
    console.log(`🚀 HTTP API running on http://localhost:${HTTP_PORT}`);
    console.log(`   ESP32 WiFi endpoint → POST http://<server-ip>:${HTTP_PORT}/api/scan`);
});

// ── WebSocket server (Android app real-time feed) ─────────────────────────────
const wss = new WebSocket.Server({ server: httpServer, path: WS_PATH });
let connectedClients = new Set();

console.log(`🌐 WebSocket server started on ws://localhost:${HTTP_PORT}${WS_PATH}`);

wss.on('connection', (ws, req) => {
    const ip = req.socket.remoteAddress;
    console.log(`✅ WS client connected: ${ip}`);
    connectedClients.add(ws);
    ws.send(JSON.stringify({ type: 'connection', message: 'Connected to IntelliInflate Server', ts: Date.now() }));

    ws.on('message', (msg) => {
        console.log(`📨 WS message: ${msg}`);
        if (serialPort && serialPort.isOpen) serialPort.write(msg.toString() + '\n');
    });
    ws.on('close', () => { connectedClients.delete(ws); console.log(`👋 WS client left: ${ip}`); });
    ws.on('error', () => connectedClients.delete(ws));
});

function broadcastToClients(data) {
    const msg = JSON.stringify(data);
    connectedClients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(msg); });
}

// ── Serial (USB cable mode) ───────────────────────────────────────────────────
let serialPort = null;

function connectToSerial() {
    try {
        serialPort = new SerialPort({ path: SERIAL_PORT, baudRate: BAUD_RATE });
        const parser = serialPort.pipe(new ReadlineParser({ delimiter: '\n' }));

        serialPort.on('open', () => console.log(`📡 Serial ${SERIAL_PORT} opened`));
        serialPort.on('error', err => { console.error('❌ Serial error:', err.message); });
        serialPort.on('close', () => { console.log('📴 Serial closed'); setTimeout(connectToSerial, 5000); });

        parser.on('data', async (raw) => {
            try {
                const data = JSON.parse(raw.trim());
                console.log('📊 Serial data:', data);
                broadcastToClients({ type: 'serial', ...data });

                // If the ESP32 sends a full scan payload, persist it
                if (data.tirePosition !== undefined && data.overallScore !== undefined) {
                    await saveScan({ scanId: require('crypto').randomUUID(), timestampMillis: Date.now(), ...data });
                }
            } catch (e) { /* not JSON, ignore */ }
        });
    } catch (err) {
        console.error('❌ Serial open failed:', err.message);
        setTimeout(connectToSerial, 5000);
    }
}
if (ENABLE_SERIAL) {
    connectToSerial();
} else {
    console.log('ℹ️  Serial bridge disabled (ENABLE_SERIAL=false or cloud environment)');
}

// ── Demo mode (no hardware) ───────────────────────────────────────────────────
setTimeout(() => {
    if (!serialPort || !serialPort.isOpen) {
        console.log('🎮 Demo mode active (simulated ESP32 data)');
        const positions = ['FRONT_LEFT', 'FRONT_RIGHT', 'REAR_LEFT', 'REAR_RIGHT'];
        setInterval(() => {
            broadcastToClients({
                type: 'demo',
                tires: positions.map(pos => ({
                    pos,
                    pressure: +(30 + Math.random() * 5).toFixed(1),
                    temp: +(25 + Math.random() * 15).toFixed(1)
                })),
                ts: Date.now()
            });
        }, 2000);
    }
}, 10000);

// ── Startup ───────────────────────────────────────────────────────────────────
connectMongo();

process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down...');
    if (serialPort && serialPort.isOpen) serialPort.close();
    wss.close(() => {
        httpServer.close(() => process.exit(0));
    });
});

process.on('SIGTERM', () => {
    console.log('\n🛑 Received SIGTERM, shutting down...');
    if (serialPort && serialPort.isOpen) serialPort.close();
    wss.close(() => {
        httpServer.close(() => process.exit(0));
    });
});

console.log('ℹ️  Press Ctrl+C to stop');
