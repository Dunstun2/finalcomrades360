/**
 * Comrades360 Standalone WhatsApp Microservice Worker
 * 
 * Runs as an isolated PM2 process to handle Baileys (@whiskeysockets/baileys)
 * without affecting the main API server, database pools, or WebSockets.
 * 
 * Port: 5005 (Internal only: 127.0.0.1)
 */

// Polyfill for Node.js v18 and below
if (!global.crypto) {
    global.crypto = require('crypto').webcrypto || require('crypto');
}

const express = require('express');
const path = require('path');
const fs = require('fs');
const P = require('pino');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();
app.use(express.json());

const PORT = process.env.WHATSAPP_WORKER_PORT || 5005;
const HOST = '127.0.0.1';

// State management
let baileys = null;
let sock = null;
let isWhatsAppReady = false;
let latestQr = null;
let latestPairingCode = null;
let isInitializing = false;
let isShuttingDown = false;
let whatsappStatus = 'initializing'; // initializing | qr_ready | pairing | ready | disconnected | error
let reconnectTimeout = null;
let connectionAttempts = 0;
let badSessionAttempts = 0;
const MAX_FAST_RECONNECT_ATTEMPTS = 10;
const RETRY_CAP_DELAY_MS = 60000;

// Track all in-flight atomic auth-state writes so shutdown waits for them cleanly
const fileLocks = new Map();
const pendingWrites = new Set();
let tmpFileSeq = 0;

// Session directory:
// Production uses .wwebjs_auth/baileys_session (tracked / deployed)
// Local dev uses .wwebjs_auth/baileys_session_local (isolated, different phone / session)
const sessionFolder = process.env.WA_SESSION_FOLDER || (
    process.env.NODE_ENV === 'production'
        ? '.wwebjs_auth/baileys_session'
        : '.wwebjs_auth/baileys_session_local'
);
const sessionDir = process.env.WA_SESSION_DIR
    ? path.resolve(__dirname, process.env.WA_SESSION_DIR)
    : path.join(__dirname, sessionFolder);

if (!fs.existsSync(sessionDir)) {
    fs.mkdirSync(sessionDir, { recursive: true });
}

// Log helper with memory usage
const log = (msg) => {
    const timestamp = new Date().toISOString();
    const mem = Math.round(process.memoryUsage().rss / 1024 / 1024);
    console.log(`[WhatsApp-Worker ${timestamp} | ${mem}MB] ${msg}`);
};

function withFileLock(filePath, fn) {
    const prev = fileLocks.get(filePath) || Promise.resolve();
    const run = prev.then(fn, fn);
    const wrapped = run.finally(() => {
        if (fileLocks.get(filePath) === wrapped) {
            fileLocks.delete(filePath);
        }
    });
    fileLocks.set(filePath, wrapped);
    pendingWrites.add(wrapped);
    wrapped.finally(() => pendingWrites.delete(wrapped));
    return wrapped;
}

async function flushPendingAuthWrites(timeoutMs = 5000) {
    if (pendingWrites.size === 0) return;
    log(`💾 Flushing ${pendingWrites.size} pending auth write(s) before exit...`);
    const all = Promise.allSettled(Array.from(pendingWrites));
    const timeout = new Promise((resolve) => setTimeout(resolve, timeoutMs));
    await Promise.race([all, timeout]);
}

async function renameWithRetry(src, dest, retries = 5) {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            await fs.promises.rename(src, dest);
            return;
        } catch (err) {
            const retryable = err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES');
            if (!retryable || attempt === retries) {
                throw err;
            }
            await new Promise((resolve) => setTimeout(resolve, 40 * attempt));
        }
    }
}

async function atomicWriteFile(filePath, content) {
    const tmpPath = `${filePath}.tmp.${process.pid}.${++tmpFileSeq}`;
    let handle = null;
    try {
        handle = await fs.promises.open(tmpPath, 'w');
        await handle.writeFile(content, 'utf8');
        await handle.sync();
        await handle.close();
        handle = null;
        await renameWithRetry(tmpPath, filePath);
    } catch (err) {
        if (handle) {
            try { await handle.close(); } catch (_) {}
        }
        try { await fs.promises.unlink(tmpPath); } catch (_) {}
        throw err;
    }
}

function isValidJsonObjectString(raw) {
    if (typeof raw !== 'string') return false;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.charCodeAt(0) === 0) return false;
    try {
        const parsed = JSON.parse(trimmed);
        return Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
    } catch (_) {
        return false;
    }
}

/**
 * Crash-safe drop-in replacement for Baileys' useMultiFileAuthState.
 * - Identical file naming/JSON format (100% compatible with existing sessions).
 * - Atomic temp-file + fsync + rename writes (prevents zero-filled/truncated creds.json on restart).
 * - Automatic creds.json.bak backup & self-healing recovery on boot if creds.json is corrupted.
 */
async function useAtomicMultiFileAuthState(folder, { initAuthCreds, BufferJSON, proto }) {
    await fs.promises.mkdir(folder, { recursive: true });

    // Remove leftover temp files from any prior abrupt crash
    try {
        const entries = await fs.promises.readdir(folder);
        await Promise.all(
            entries
                .filter((name) => name.includes('.tmp.'))
                .map((name) => fs.promises.unlink(path.join(folder, name)).catch(() => {}))
        );
    } catch (_) { /* ignore */ }

    const fixFileName = (file) => file?.replace(/\//g, '__')?.replace(/:/g, '-');

    const writeData = (data, file, { createBackup = false } = {}) => {
        const filePath = path.join(folder, fixFileName(file));
        return withFileLock(filePath, async () => {
            const serialized = JSON.stringify(data, BufferJSON.replacer);

            // Snapshot current valid creds.json to creds.json.bak before replacing it
            if (createBackup) {
                try {
                    const existing = await fs.promises.readFile(filePath, 'utf8');
                    if (isValidJsonObjectString(existing)) {
                        await atomicWriteFile(`${filePath}.bak`, existing);
                    }
                } catch (_) {
                    // Existing file missing or unreadable — skip overwriting a good backup
                }
            }

            await atomicWriteFile(filePath, serialized);
        });
    };

    const readData = (file, { allowBackup = false } = {}) => {
        const filePath = path.join(folder, fixFileName(file));
        return withFileLock(filePath, async () => {
            let primaryExisted = false;
            try {
                const raw = await fs.promises.readFile(filePath, 'utf8');
                primaryExisted = true;
                if (raw && raw.trim() && raw.charCodeAt(0) !== 0) {
                    return JSON.parse(raw, BufferJSON.reviver);
                }
                log(`⚠️ Auth file "${file}" is empty or corrupted (null bytes).`);
            } catch (err) {
                if (err.code !== 'ENOENT') {
                    primaryExisted = true;
                    log(`⚠️ Failed to parse auth file "${file}": ${err.message}`);
                }
            }

            if (allowBackup) {
                const backupPath = `${filePath}.bak`;
                try {
                    const backupRaw = await fs.promises.readFile(backupPath, 'utf8');
                    if (backupRaw && backupRaw.trim() && backupRaw.charCodeAt(0) !== 0) {
                        const recovered = JSON.parse(backupRaw, BufferJSON.reviver);
                        if (recovered && typeof recovered === 'object') {
                            await atomicWriteFile(filePath, backupRaw);
                            log(`♻️ Recovered "${file}" from backup ("${file}.bak") — no re-pairing needed!`);
                            return recovered;
                        }
                    }
                } catch (bakErr) {
                    if (bakErr.code !== 'ENOENT') {
                        log(`⚠️ Backup "${file}.bak" also unreadable: ${bakErr.message}`);
                    }
                }

                if (primaryExisted) {
                    log(`❌ "${file}" was corrupted and no valid backup exists. Fresh pairing is required once; future restarts are protected by atomic writes + backup.`);
                }
            }

            return null;
        });
    };

    const removeData = (file) => {
        const filePath = path.join(folder, fixFileName(file));
        return withFileLock(filePath, async () => {
            try {
                await fs.promises.unlink(filePath);
            } catch (_) { /* ignore */ }
        });
    };

    const loadedCreds = await readData('creds.json', { allowBackup: true });
    const creds = loadedCreds || initAuthCreds();
    const isLinkedSession = Boolean(loadedCreds?.me?.id);
    log(
        isLinkedSession
            ? '🔑 Loaded existing linked WhatsApp session from disk (auto-reconnecting without QR).'
            : '🆕 No valid linked session found on disk (pairing required).'
    );

    return {
        state: {
            creds,
            keys: {
                get: async (type, ids) => {
                    const data = {};
                    await Promise.all(ids.map(async (id) => {
                        let value = await readData(`${type}-${id}.json`);
                        if (type === 'app-state-sync-key' && value) {
                            value = proto.Message.AppStateSyncKeyData.fromObject(value);
                        }
                        data[id] = value;
                    }));
                    return data;
                },
                set: async (data) => {
                    const tasks = [];
                    for (const category in data) {
                        for (const id in data[category]) {
                            const value = data[category][id];
                            const file = `${category}-${id}.json`;
                            tasks.push(value ? writeData(value, file) : removeData(file));
                        }
                    }
                    await Promise.all(tasks);
                }
            }
        },
        saveCreds: async () => {
            return writeData(creds, 'creds.json', { createBackup: true });
        }
    };
}

function wipeSessionDir(reasonLabel = '') {
    try {
        if (fs.existsSync(sessionDir)) {
            fs.rmSync(sessionDir, { recursive: true, force: true });
        }
        fs.mkdirSync(sessionDir, { recursive: true });
        log(`🧹 Session directory wiped${reasonLabel ? ` (${reasonLabel})` : ''}.`);
    } catch (e) {
        log(`⚠️ Error cleaning session: ${e.message}`);
    }
}

async function getBaileys() {
    if (!baileys) {
        log('📦 Loading @whiskeysockets/baileys...');
        baileys = await import('@whiskeysockets/baileys');
        log('✅ Baileys loaded.');
    }
    return baileys;
}

// Safely tear down the socket without crashing
function destroySocket() {
    if (sock) {
        try {
            sock.ev.removeAllListeners();
            sock.ws?.close();
        } catch (_) { /* ignore */ }
        sock = null;
    }
}

const initWhatsApp = async () => {
    if (isShuttingDown) return;
    if (isInitializing) {
        log('⚠️ Initialization already in progress, skipping...');
        return;
    }
    isInitializing = true;
    connectionAttempts++;
    log(`🔄 Initializing Baileys (attempt #${connectionAttempts})...`);
    log(`📂 Auth session path: ${sessionDir} [env: ${process.env.NODE_ENV || 'development'}]`);
    whatsappStatus = 'initializing';
    latestQr = null;
    latestPairingCode = null;

    try {
        const {
            default: makeWASocket,
            initAuthCreds,
            BufferJSON,
            proto,
            fetchLatestBaileysVersion,
            makeCacheableSignalKeyStore,
            DisconnectReason,
            Browsers
        } = await getBaileys();

        const { state, saveCreds } = await useAtomicMultiFileAuthState(sessionDir, {
            initAuthCreds,
            BufferJSON,
            proto
        });

        // Fetch latest WA version dynamically to avoid rejection by WhatsApp servers
        let version;
        try {
            const fetched = await fetchLatestBaileysVersion();
            version = fetched.version;
            log(`📡 Using WA Web version: ${version.join('.')} (fetched latest)`);
        } catch (e) {
            version = [2, 3000, 1023135256]; // safe fallback
            log(`⚠️ Could not fetch WA version, using fallback: ${version.join('.')}`);
        }

        destroySocket();

        sock = makeWASocket({
            version,
            auth: {
                creds: state.creds,
                // Use plain store (no caching layer) to save memory
                keys: makeCacheableSignalKeyStore(state.keys, P({ level: 'silent' })),
            },
            printQRInTerminal: false,          // skip terminal QR render (saves buffer)
            logger: P({ level: 'silent' }),
            // Use Baileys' official Chrome browser signature (required for reliable QR + Pairing Code handshake)
            browser: Browsers ? Browsers.macOS('Chrome') : ['Mac OS', 'Chrome', '14.4.1'],

            // ─── Disable non-essential sync to save RAM, but keep init queries ──
            syncFullHistory: false,
            shouldSyncHistoryMessage: () => false,
            fireInitQueries: true,             // MUST be true for WhatsApp mobile to complete handshake
            markOnlineOnConnect: false,
            generateHighQualityLinkPreview: false,
            downloadHistory: false,
            emitOwnEvents: false,
            msgRetryCounterCache: null,      // no retry map in memory
            linkPreviewImageThumbnailWidth: 0,
            transactionOpts: { maxCommitRetries: 1, delayBetweenTriesMs: 500 },

            // ─── Timeouts tuned for stability (omit qrTimeout so Baileys refreshes at WA's 20s ref cadence) ──
            connectTimeoutMs: 30000,
            defaultQueryTimeoutMs: 30000,
            keepAliveIntervalMs: 30000,
            retryRequestDelayMs: 2000,

            // ─── Don't buffer incoming messages in memory ─────────────────
            getMessage: async () => undefined,
        });

        // Connection Update
        sock.ev.on('connection.update', (update) => {
            const { connection, lastDisconnect, qr, isNewLogin } = update;

            if (isNewLogin) {
                log('🔐 New WhatsApp login detected — completing handshake...');
            }

            if (qr) {
                log('📱 QR Code Generated! Ready to scan.');
                latestQr = qr;
                whatsappStatus = 'qr_ready';
                if (global.gc) {
                    try { global.gc(); } catch (_) {}
                }
            }

            if (connection === 'connecting') {
                log('🔄 Connecting to WhatsApp servers...');
                whatsappStatus = 'initializing';
            }

            if (connection === 'open') {
                log('✅ WhatsApp Connected & Authenticated!');
                isWhatsAppReady = true;
                whatsappStatus = 'ready';
                latestQr = null;
                latestPairingCode = null;
                isInitializing = false;
                connectionAttempts = 0;
                badSessionAttempts = 0;
                if (reconnectTimeout) {
                    clearTimeout(reconnectTimeout);
                    reconnectTimeout = null;
                }
                // Persist a fresh valid creds.json + creds.json.bak snapshot right after open
                saveCreds().catch((err) => log(`⚠️ Post-open creds backup failed: ${err.message}`));
                // Nudge GC to free crypto buffers used during handshake
                if (global.gc) {
                    setTimeout(() => { try { global.gc(); } catch(_) {} }, 1000);
                    log('🧹 GC nudge triggered after connect.');
                }
            }

            if (connection === 'close') {
                if (isShuttingDown) {
                    log('🛑 Connection closed during graceful shutdown.');
                    return;
                }

                const statusCode = lastDisconnect?.error?.output?.statusCode;
                const errorMsg = lastDisconnect?.error?.message || 'Unknown';
                // Only treat genuine 401 (loggedOut / unlinked from phone) as a logout.
                // Do NOT wipe session files on transient 500 (badSession) errors!
                const isLoggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401;
                const isBadSession = statusCode === DisconnectReason.badSession || statusCode === 500;
                const isRestartRequired = statusCode === DisconnectReason.restartRequired || statusCode === 515;

                log(`❌ Connection closed. Code: ${statusCode} | Msg: ${errorMsg} | LoggedOut: ${isLoggedOut}`);
                isWhatsAppReady = false;
                isInitializing = false;
                destroySocket();

                if (isLoggedOut) {
                    log('🚪 WhatsApp session was logged out/unlinked (401). Clearing session and generating fresh QR...');
                    whatsappStatus = 'disconnected';
                    latestQr = null;
                    badSessionAttempts = 0;
                    wipeSessionDir('401 loggedOut');
                    if (reconnectTimeout) clearTimeout(reconnectTimeout);
                    reconnectTimeout = setTimeout(() => {
                        connectionAttempts = 0;
                        if (!isShuttingDown && !isWhatsAppReady && !isInitializing) initWhatsApp();
                    }, 2000);
                } else if (isRestartRequired) {
                    // Normal post-QR-scan stream restart (code 515): reconnect immediately to finish handshake
                    log('🔄 Stream restart required (515) after pairing. Reconnecting immediately...');
                    whatsappStatus = 'initializing';
                    latestQr = null;
                    connectionAttempts = Math.max(0, connectionAttempts - 1);
                    if (reconnectTimeout) clearTimeout(reconnectTimeout);
                    reconnectTimeout = setTimeout(() => {
                        if (!isShuttingDown && !isWhatsAppReady && !isInitializing) initWhatsApp();
                    }, 500);
                } else if (isBadSession) {
                    // Preserve session on disk and retry — avoid destroying a valid linked session on transient 500
                    badSessionAttempts++;
                    const delay = Math.min(10000 * badSessionAttempts, RETRY_CAP_DELAY_MS);
                    log(`⚠️ Transient badSession (500) #${badSessionAttempts}. Keeping session files and retrying in ${delay / 1000}s...`);
                    whatsappStatus = 'disconnected';
                    if (reconnectTimeout) clearTimeout(reconnectTimeout);
                    reconnectTimeout = setTimeout(() => {
                        if (!isShuttingDown && !isWhatsAppReady && !isInitializing) initWhatsApp();
                    }, delay);
                } else {
                    // If we were showing a QR (waiting for scan) and the connection dropped,
                    // reconnect quickly (2s) so a fresh QR appears before the user gives up.
                    // For all other generic drops use a capped backoff (5s → 60s).
                    const wasWaitingForScan = latestQr !== null;
                    const attemptIndex = Math.min(connectionAttempts, MAX_FAST_RECONNECT_ATTEMPTS);
                    const delay = wasWaitingForScan ? 2000 : Math.min(5000 * attemptIndex, RETRY_CAP_DELAY_MS);
                    log(`⏳ Reconnecting in ${delay / 1000}s... (attempt ${connectionAttempts}, wasWaitingForScan=${wasWaitingForScan})`);
                    whatsappStatus = wasWaitingForScan ? 'initializing' : 'disconnected';
                    latestQr = null;
                    if (reconnectTimeout) clearTimeout(reconnectTimeout);
                    reconnectTimeout = setTimeout(() => {
                        if (!isShuttingDown && !isWhatsAppReady && !isInitializing) initWhatsApp();
                    }, delay);
                }
            }
        });

        // Save credentials
        sock.ev.on('creds.update', async () => {
            try {
                await saveCreds();
            } catch (err) {
                log(`⚠️ Failed to save credentials: ${err.message}`);
            }
        });

    } catch (err) {
        log(`💥 Fatal Error in initWhatsApp: ${err.message}`);
        console.error(err.stack);
        whatsappStatus = 'error';
        isWhatsAppReady = false;
        isInitializing = false;
        destroySocket();
    }
};

// Start initialization
initWhatsApp();

// --- HTTP Routes ---

// Health & Status
app.get('/status', (req, res) => {
    res.json({
        success: true,
        isReady: isWhatsAppReady,
        status: whatsappStatus,
        qr: latestQr,
        pairingCode: latestPairingCode,
        uptime: Math.floor(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024)
    });
});

app.get('/health', (req, res) => {
    res.json({ status: 'ok', worker: 'comrades-whatsapp', isReady: isWhatsAppReady });
});

app.get('/qr', (req, res) => {
    if (!latestQr) {
        return res.status(404).json({
            success: false,
            message: isWhatsAppReady ? 'Already connected.' : 'QR not ready yet. Wait and retry.'
        });
    }
    res.json({ success: true, qr: latestQr });
});

// Pairing Code (alternative to QR scan)
app.post('/pairing-code', async (req, res) => {
    let { phoneNumber } = req.body;
    log(`📲 Pairing code request received (status=${whatsappStatus}, ready=${isWhatsAppReady})`);

    if (!phoneNumber) {
        return res.status(400).json({ success: false, message: 'Missing "phoneNumber" parameter' });
    }
    if (isWhatsAppReady) {
        return res.status(400).json({ success: false, message: 'Already connected. No pairing needed.' });
    }
    if (!sock) {
        return res.status(503).json({ success: false, message: 'Socket not initialized yet. Wait and retry.' });
    }
    if (whatsappStatus !== 'qr_ready' && whatsappStatus !== 'initializing') {
        log(`⚠️ Pairing rejected due to worker status: ${whatsappStatus}`);
        return res.status(503).json({
            success: false,
            message: `Not ready for pairing. Status: "${whatsappStatus}". Try /restart first.`
        });
    }

    try {
        let clean = String(phoneNumber).replace(/[\s\-\(\)\+]/g, '');
        if (clean.startsWith('0')) clean = '254' + clean.substring(1);
        else if (/^[71]/.test(clean)) clean = '254' + clean;

        if (!/^\d{10,15}$/.test(clean)) {
            return res.status(400).json({
                success: false,
                message: `Invalid phone number: "${clean}". Use format: 254712345678`
            });
        }

        log(`📲 Requesting pairing code for: ${clean}`);
        whatsappStatus = 'pairing';

        const code = await sock.requestPairingCode(clean);
        latestPairingCode = code;
        whatsappStatus = 'qr_ready';

        log(`🔑 Pairing Code: ${code}`);

        return res.json({
            success: true,
            pairingCode: code,
            message: `Open WhatsApp → Linked Devices → Link with phone number → enter: ${code}`
        });
    } catch (err) {
        log(`❌ Pairing Code Error: ${err.message}`);
        whatsappStatus = 'error';
        isInitializing = false;
        destroySocket();
        // requestPairingCode mutates creds.me before sendNode; purge partial creds so next init gets a clean QR
        wipeSessionDir('pairing failed');
        // Auto-recover
        setTimeout(() => {
            connectionAttempts = 0;
            if (!isShuttingDown) initWhatsApp();
        }, 3000);
        return res.status(500).json({
            success: false,
            message: `Pairing failed: ${err.message}. Worker restarting — retry in 10 seconds.`
        });
    }
});

// Send Message Endpoint
app.post('/send', async (req, res) => {
    const { to, message } = req.body;

    if (!to || !message) {
        return res.status(400).json({ success: false, message: 'Missing "to" or "message" parameter' });
    }

    if (!isWhatsAppReady || !sock) {
        return res.status(503).json({
            success: false,
            message: 'WhatsApp engine is not ready. Please scan the QR code first.',
            status: whatsappStatus
        });
    }

    try {
        const cleanNumber = String(to).replace(/[\s\-\(\)\+]/g, '');
        const jid = `${cleanNumber}@s.whatsapp.net`;

        log(`📤 Dispatching message to: ${jid}...`);
        const result = await sock.sendMessage(jid, { text: message });
        log(`✅ Message sent successfully! ID: ${result?.key?.id}`);

        res.json({
            success: true,
            messageId: result?.key?.id,
            status: 'sent'
        });
    } catch (err) {
        log(`❌ Send error: ${err.message}`);
        res.status(500).json({ success: false, message: err.message });
    }
});

// Soft Restart (keep session files)
app.post('/restart', async (req, res) => {
    log('🔄 Soft restart requested...');
    isWhatsAppReady = false;
    latestQr = null;
    latestPairingCode = null;
    connectionAttempts = 0;
    if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
    }
    destroySocket();
    isInitializing = false;
    setTimeout(() => initWhatsApp(), 1500);
    return res.json({ success: true, message: 'WhatsApp restart initiated.' });
});

// Hard Logout (wipe session + restart)
app.post('/logout', async (req, res) => {
    log('🚪 Hard logout + session wipe requested...');
    isWhatsAppReady = false;
    latestQr = null;
    latestPairingCode = null;
    connectionAttempts = 0;
    badSessionAttempts = 0;
    if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
    }
    if (sock) {
        try { await sock.logout(); } catch (_) { /* ignore */ }
    }
    destroySocket();
    isInitializing = false;

    wipeSessionDir('manual logout');

    setTimeout(() => {
        if (!isShuttingDown) initWhatsApp();
    }, 2000);
    return res.json({ success: true, message: 'WhatsApp logged out and session cleared. Restarting...' });
});

// Prevent any uncaught exception from terminating the worker process
process.on('uncaughtException', (err) => {
    log(`⚠️ Uncaught Exception: ${err.message}`);
    console.error(err.stack);
});

process.on('unhandledRejection', (reason) => {
    log(`⚠️ Unhandled Rejection: ${reason}`);
});

// Start listening
const server = app.listen(PORT, HOST, () => {
    log(`🚀 WhatsApp Worker listening on http://${HOST}:${PORT}`);
});

// Graceful termination — flush atomic auth writes before exiting
const shutdown = async (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    log(`${signal} received. Shutting down gracefully...`);
    if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
    }
    destroySocket();
    await flushPendingAuthWrites(5000);
    server.close(() => {
        process.exit(0);
    });
    setTimeout(() => process.exit(0), 6000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
