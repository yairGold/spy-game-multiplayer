// ─── Host Client ─────────────────────────────────────────────────

const socket = new GameSocket();
let roomCode = null;
let timerInterval = null;
let currentPlayers = [];

// ─── Connect ─────────────────────────────────────────────────────
socket.connect();

socket.on('_connected', () => {
    document.getElementById('disconnected-screen').classList.add('hidden');
});

socket.on('_disconnected', () => {
    showScreen('disconnected-screen');
});

// ─── Create Room ─────────────────────────────────────────────────
document.getElementById('create-room-btn').addEventListener('click', () => {
    socket.send('create-room', {});
});

socket.on('room-created', (data) => {
    roomCode = data.code;
    document.getElementById('room-code').textContent = roomCode;
    // On cloud (Render etc) use origin directly, on local add port
    const playerBase = location.port === '80' || location.port === '443' || location.port === ''
        ? `${location.origin}/player.html`
        : `http://${location.hostname}:${location.port}/player.html`;
    document.getElementById('player-url').textContent = playerBase;
    showScreen('lobby-screen');
    updateStartButton();
});

// ─── Lobby ───────────────────────────────────────────────────────
socket.on('player-list', (data) => {
    currentPlayers = data.players;
    renderLobbyPlayers(data.players);
    updateStartButton();
});

function renderLobbyPlayers(players) {
    const container = document.getElementById('lobby-players');
    if (players.length === 0) {
        container.innerHTML = '<p class="subtitle">ממתין לשחקנים...</p>';
        return;
    }
    container.innerHTML = players.map(p => `
        <div class="player-lobby-item">
            <span class="player-name">${p.name}</span>
            <span class="status-dot ${p.connected ? '' : 'disconnected'}"></span>
        </div>
    `).join('');
}

function updateStartButton() {
    const btn = document.getElementById('start-game-btn');
    const count = currentPlayers.length;
    if (count >= 3) {
        btn.disabled = false;
        btn.textContent = `התחל משחק (${count} שחקנים)`;
    } else {
        btn.disabled = true;
        btn.textContent = `התחל משחק (צריך עוד ${3 - count} שחקנים)`;
    }
}

// ─── Difficulty ──────────────────────────────────────────────────
document.querySelectorAll('.difficulty-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.difficulty-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        socket.send('set-difficulty', { difficulty: btn.dataset.diff });
    });
});

// ─── Custom Locations ────────────────────────────────────────────
document.getElementById('add-location-btn').addEventListener('click', () => {
    const input = document.getElementById('custom-location');
    const loc = input.value.trim();
    if (loc) {
        socket.send('add-custom-location', { location: loc });
        // Show locally
        const list = document.getElementById('custom-locations-list');
        const tag = document.createElement('span');
        tag.className = 'vote-count';
        tag.style.margin = '3px';
        tag.style.display = 'inline-block';
        tag.textContent = loc;
        list.appendChild(tag);
        input.value = '';
    }
});

// ─── Start Game ──────────────────────────────────────────────────
document.getElementById('start-game-btn').addEventListener('click', () => {
    socket.send('start-game', {});
});

socket.on('game-started', (data) => {
    showScreen('role-reveal-screen');
    document.getElementById('ready-count').textContent =
        `0/${data.playerCount} שחקנים מוכנים`;
    document.getElementById('ready-progress').style.width = '0%';
    document.getElementById('start-questions-btn').disabled = true;
});

// ─── Role Reveal Phase ──────────────────────────────────────────
socket.on('ready-update', (data) => {
    const pct = Math.round((data.readyCount / data.totalPlayers) * 100);
    document.getElementById('ready-progress').style.width = `${pct}%`;
    document.getElementById('ready-count').textContent =
        `${data.readyCount}/${data.totalPlayers} שחקנים מוכנים`;

    // Render player ready states
    const container = document.getElementById('ready-players');
    container.innerHTML = data.players.map(p => `
        <div class="player-lobby-item">
            <span class="player-name">${p.name}</span>
            <span class="status-dot ${p.ready ? 'ready' : ''}"></span>
        </div>
    `).join('');

    if (data.readyCount === data.totalPlayers) {
        document.getElementById('start-questions-btn').disabled = false;
    }
});

document.getElementById('start-questions-btn').addEventListener('click', () => {
    socket.send('start-questions', {});
});

// ─── Questions Phase ─────────────────────────────────────────────
socket.on('questions-phase', (data) => {
    showScreen('questions-screen');
    document.getElementById('current-player').textContent = data.currentPlayer;
    startLocalTimer(data.timerEndTime);
});

socket.on('turn-changed', (data) => {
    document.getElementById('current-player').textContent = data.currentPlayer;
});

document.getElementById('next-turn-btn').addEventListener('click', () => {
    socket.send('next-turn', {});
});

document.getElementById('go-voting-btn').addEventListener('click', () => {
    socket.send('start-voting', {});
});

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
    document.getElementById('vote-count').textContent =
        `0/${data.players.length} הצביעו`;
    document.getElementById('vote-progress').style.width = '0%';
    if (timerInterval) clearInterval(timerInterval);
});

socket.on('vote-update', (data) => {
    const pct = Math.round((data.votedCount / data.totalPlayers) * 100);
    document.getElementById('vote-progress').style.width = `${pct}%`;
    document.getElementById('vote-count').textContent =
        `${data.votedCount}/${data.totalPlayers} הצביעו`;
});

document.getElementById('end-voting-btn').addEventListener('click', () => {
    socket.send('end-voting', {});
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

        <h3 style="text-align: center; margin-bottom: 15px;">הצבעות</h3>
        <div class="player-list">
            ${Object.entries(data.voteCounts).map(([name, count]) => `
                <div class="player-item">
                    <span class="player-name">${name} ${name === data.spyName ? '🕵️' : ''}</span>
                    <span class="vote-count">${count} הצבעות</span>
                </div>
            `).join('')}
        </div>
    `;

    const scoreBoard = document.getElementById('score-board');
    scoreBoard.innerHTML = Object.entries(data.scores)
        .sort((a, b) => b[1] - a[1])
        .map(([name, score]) => `
            <div class="score-item">
                <span>${name} ${name === data.spyName ? '🕵️' : ''}</span>
                <span>${score} נקודות</span>
            </div>
        `).join('');
});

document.getElementById('play-again-btn').addEventListener('click', () => {
    socket.send('play-again', {});
});

document.getElementById('reset-btn').addEventListener('click', () => {
    socket.send('reset-game', {});
});

socket.on('game-reset', () => {
    showScreen('lobby-screen');
    if (timerInterval) clearInterval(timerInterval);
    document.getElementById('custom-locations-list').innerHTML = '';
});

// ─── Error Handling ──────────────────────────────────────────────
socket.on('error', (data) => {
    alert(data.message);
});
