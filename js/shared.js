// ─── WebSocket Client Wrapper ────────────────────────────────────
// Provides a simple event-based API over native WebSocket

class GameSocket {
    constructor() {
        this.ws = null;
        this.handlers = {};
        this.connected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 10;
        this.socketId = null;
    }

    connect() {
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${protocol}//${location.host}`;
        this.ws = new WebSocket(url);

        this.ws.onopen = () => {
            this.connected = true;
            this.reconnectAttempts = 0;
            this._emit('_connected');
        };

        this.ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);
                if (msg.event === 'connected') {
                    this.socketId = msg.data.id;
                }
                this._emit(msg.event, msg.data);
            } catch (e) {
                // Ignore malformed messages
            }
        };

        this.ws.onclose = () => {
            this.connected = false;
            this._emit('_disconnected');
            this._tryReconnect();
        };

        this.ws.onerror = () => {
            // onclose will fire after this
        };
    }

    _tryReconnect() {
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            const delay = Math.min(1000 * this.reconnectAttempts, 5000);
            setTimeout(() => this.connect(), delay);
        }
    }

    send(event, data) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ event, data }));
        }
    }

    on(event, callback) {
        if (!this.handlers[event]) this.handlers[event] = [];
        this.handlers[event].push(callback);
    }

    off(event, callback) {
        if (this.handlers[event]) {
            this.handlers[event] = this.handlers[event].filter(cb => cb !== callback);
        }
    }

    _emit(event, data) {
        if (this.handlers[event]) {
            this.handlers[event].forEach(cb => cb(data));
        }
    }
}

// ─── Location Data ──────────────────────────────────────────────

const LOCATIONS = {
    easy: [
        'חוף הים', 'בית ספר', 'בית חולים', 'מסעדה', 'קניון',
        'גן חיות', 'תחנת דלק', 'בנק', 'ספרייה', 'חדר כושר',
        'פארק', 'קולנוע', 'סופרמרקט', 'תחנת רכבת', 'שדה תעופה'
    ],
    medium: [
        'מוזיאון', 'אולם קונצרטים', 'בית משפט', 'תחנת משטרה', 'מכבסה',
        'מספרה', 'חנות ספרים', 'בית קפה', 'מלון', 'אוניברסיטה',
        'מגרש כדורגל', 'בריכת שחייה', 'מועדון לילה', 'חנות בגדים', 'מרפאה'
    ],
    hard: [
        'צוללת', 'תחנת חלל', 'קזינו', 'אופרה', 'שגרירות',
        'מנזר', 'בית קברות', 'מחסן נשק', 'סטודיו לצילום', 'מתקן גרעיני',
        'ספינת קרוז', 'קרקס', 'בית מרקחת', 'נמל', 'מפעל'
    ],
};

// ─── Helpers ─────────────────────────────────────────────────────

function hideAllScreens() {
    document.querySelectorAll('#app > div').forEach(screen => {
        screen.classList.add('hidden');
    });
}

function showScreen(id) {
    hideAllScreens();
    document.getElementById(id).classList.remove('hidden');
}

function formatTime(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
