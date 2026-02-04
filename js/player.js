// ─── Player Client ───────────────────────────────────────────────

const socket = new GameSocket();
let myName = '';
let myRoomCode = '';
let myRole = null;
let myLocation = null;
let myVote = null;
let timerInterval = null;
let currentPhase = null;

// ─── Connect ─────────────────────────────────────────────────────
socket.connect();

socket.on('_connected', () => {
    const statusEl = document.getElementById('connection-status');
    if (statusEl) {
        statusEl.className = 'connection-status connected';
        statusEl.textContent = 'מחובר';
    }

    // Auto-rejoin if we have stored session
    const stored = sessionStorage.getItem('spygame');
    if (stored) {
        const { code, name } = JSON.parse(stored);
        if (code && name) {
            myName = name;
            myRoomCode = code;
            socket.send('join-room', { code, playerName: name });
        }
    }
});

socket.on('_disconnected', () => {
    const statusEl = document.getElementById('connection-status');
    if (statusEl) {
        statusEl.className = 'connection-status disconnected';
        statusEl.textContent = 'מנותק - מנסה להתחבר...';
    }
});

// ─── Join Room ───────────────────────────────────────────────────
document.getElementById('join-btn').addEventListener('click', joinRoom);

// Allow Enter key to join
document.getElementById('room-code-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') joinRoom();
});
document.getElementById('player-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('room-code-input').focus();
});

function joinRoom() {
    const name = document.getElementById('player-name').value.trim();
    const code = document.getElementById('room-code-input').value.trim();

    if (!name) {
        showError('הכנס את השם שלך');
        return;
    }
    if (!code || code.length !== 4) {
        showError('הכנס קוד חדר בן 4 ספרות');
        return;
    }

    myName = name;
    myRoomCode = code;
    socket.send('join-room', { code, playerName: name });
}

socket.on('join-success', (data) => {
    // Store session for reconnection
    sessionStorage.setItem('spygame', JSON.stringify({
        code: data.roomCode,
        name: data.playerName,
    }));

    document.getElementById('display-room-code').textContent = data.roomCode;
    showScreen('lobby-screen');

    // If reconnecting during a game, the server will send phase-update
    if (data.reconnected) {
        // Wait for phase-update event
    }
});

socket.on('error', (data) => {
    showError(data.message);
});

function showError(msg) {
    const box = document.getElementById('error-box');
    box.textContent = msg;
    box.classList.remove('hidden');
    setTimeout(() => box.classList.add('hidden'), 3000);
}

// ─── Lobby ───────────────────────────────────────────────────────
socket.on('player-list', (data) => {
    const container = document.getElementById('lobby-players');
    if (container) {
        container.innerHTML = data.players.map(p => `
            <div class="player-lobby-item">
                <span class="player-name">${p.name} ${p.name === myName ? '(אני)' : ''}</span>
                <span class="status-dot ${p.connected ? '' : 'disconnected'}"></span>
            </div>
        `).join('');
    }
});

// ─── Phase Updates ───────────────────────────────────────────────
socket.on('phase-update', (data) => {
    currentPhase = data.phase;
    switch (data.phase) {
        case 'roleReveal':
            showRoleRevealScreen();
            break;
        case 'questions':
            // Will be handled by questions-phase event
            break;
        case 'voting':
            // Will be handled by voting-phase event
            break;
    }
});

// ─── Role Reveal ─────────────────────────────────────────────────
socket.on('your-role', (data) => {
    myRole = data.role;
    myLocation = data.location;
    showRoleRevealScreen();
});

function showRoleRevealScreen() {
    showScreen('role-reveal-screen');
    // Reset to tap-to-reveal state
    document.getElementById('tap-to-reveal').classList.remove('hidden');
    document.getElementById('role-card').classList.add('hidden');
    document.getElementById('ready-btn').classList.add('hidden');
}

document.getElementById('tap-to-reveal').addEventListener('click', () => {
    if (!myRole) return;

    document.getElementById('tap-to-reveal').classList.add('hidden');
    const card = document.getElementById('role-card');
    card.classList.remove('hidden');

    if (myRole === 'spy') {
        card.innerHTML = `
            <div class="role-reveal spy">
                <h3>🕵️ ${myName}</h3>
                <p>אתה המרגל!</p>
                <p class="location-text">נסה לגלות את המקום</p>
            </div>
        `;
    } else {
        card.innerHTML = `
            <div class="role-reveal regular">
                <h3>👤 ${myName}</h3>
                <p>המקום הוא:</p>
                <p class="location-text">${myLocation}</p>
            </div>
        `;
    }

    document.getElementById('ready-btn').classList.remove('hidden');
});

document.getElementById('ready-btn').addEventListener('click', () => {
    socket.send('player-ready', {});
    showScreen('waiting-screen');
    document.getElementById('waiting-message').textContent = 'ממתין לשאר השחקנים שיראו את התפקיד שלהם...';
});

// ─── Questions Phase ─────────────────────────────────────────────
socket.on('questions-phase', (data) => {
    showScreen('questions-screen');
    document.getElementById('current-player').textContent = data.currentPlayer;
    updateTurnIndicator(data.currentPlayer);
    startLocalTimer(data.timerEndTime);
});

socket.on('turn-changed', (data) => {
    document.getElementById('current-player').textContent = data.currentPlayer;
    updateTurnIndicator(data.currentPlayer);
});

function updateTurnIndicator(currentPlayer) {
    const indicator = document.getElementById('turn-indicator');
    const subtitle = document.getElementById('turn-subtitle');
    if (currentPlayer === myName) {
        indicator.classList.add('my-turn');
        subtitle.textContent = 'התור שלך! שאל שאלה לאחד השחקנים';
    } else {
        indicator.classList.remove('my-turn');
        subtitle.textContent = 'שאל שאלה לאחד השחקנים!';
    }
}

function startLocalTimer(timerEndTime) {
    if (timerInterval) clearInterval(timerInterval);
    const timerEl = document.getElementById('timer');

    function update() {
        const remaining = timerEndTime - Date.now();
        timerEl.textContent = formatTime(remaining);
        if (remaining <= 30000) {
            timerEl.classList.add('warning');
        } else {
            timerEl.classList.remove('warning');
        }
        if (remaining <= 0) {
            clearInterval(timerInterval);
            timerEl.textContent = '00:00';
        }
    }
    update();
    timerInterval = setInterval(update, 250);
}

// ─── Voting Phase ────────────────────────────────────────────────
socket.on('voting-phase', (data) => {
    showScreen('voting-screen');
    if (timerInterval) clearInterval(timerInterval);
    myVote = null;

    const container = document.getElementById('vote-options');
    const otherPlayers = data.players.filter(p => p.name !== myName);

    container.innerHTML = otherPlayers.map(p => `
        <div class="vote-option" data-name="${p.name}">
            <span class="player-name">${p.name}</span>
        </div>
    `).join('');

    // Add click handlers
    container.querySelectorAll('.vote-option').forEach(el => {
        el.addEventListener('click', () => {
            container.querySelectorAll('.vote-option').forEach(o => o.classList.remove('selected'));
            el.classList.add('selected');
            myVote = el.dataset.name;
            document.getElementById('confirm-vote-btn').disabled = false;
        });
    });

    document.getElementById('confirm-vote-btn').disabled = true;
});

document.getElementById('confirm-vote-btn').addEventListener('click', () => {
    if (!myVote) return;
    socket.send('cast-vote', { votedFor: myVote });
    showScreen('vote-submitted-screen');
});

socket.on('vote-confirmed', () => {
    // Already showing vote-submitted screen
});

// ─── Results ─────────────────────────────────────────────────────
socket.on('results', (data) => {
    showScreen('results-screen');
    if (timerInterval) clearInterval(timerInterval);

    const content = document.getElementById('results-content');
    content.innerHTML = `
        <div class="result-box ${data.spyCaught ? 'win' : 'lose'}">
            <div class="emoji">${data.spyCaught ? '🎉' : '😈'}</div>
            <h3>${data.spyCaught ? 'המרגל נתפס!' : 'המרגל ניצח!'}</h3>
            <p>המרגל היה: <strong>${data.spyName}</strong></p>
            <p>המקום היה: <strong>${data.location}</strong></p>
            ${!data.spyCaught ? `<p>הואשם: <strong>${data.accusedPlayer}</strong></p>` : ''}
        </div>
    `;

    const scoreBoard = document.getElementById('score-board');
    scoreBoard.innerHTML = Object.entries(data.scores)
        .sort((a, b) => b[1] - a[1])
        .map(([name, score]) => `
            <div class="score-item">
                <span>${name} ${name === data.spyName ? '🕵️' : ''} ${name === myName ? '(אני)' : ''}</span>
                <span>${score} נקודות</span>
            </div>
        `).join('');
});

// ─── Game Reset ──────────────────────────────────────────────────
socket.on('game-reset', () => {
    showScreen('lobby-screen');
    if (timerInterval) clearInterval(timerInterval);
    myRole = null;
    myLocation = null;
    myVote = null;
});

// ─── Host Disconnected ──────────────────────────────────────────
socket.on('host-disconnected', () => {
    showScreen('host-disconnected-screen');
});

// ─── Screen Wake Lock (keep screen on during game) ──────────────
async function requestWakeLock() {
    try {
        if ('wakeLock' in navigator) {
            await navigator.wakeLock.request('screen');
        }
    } catch (e) {
        // Wake lock not supported or denied - that's ok
    }
}
requestWakeLock();
