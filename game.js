const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreValue = document.getElementById('score-value');
const gameOverOverlay = document.getElementById('game-over-overlay');
const startScreen = document.getElementById('start-screen');
const tutorialBtn = document.getElementById('tutorial-btn');
const freePlayBtn = document.getElementById('free-play-btn');
const levelSelectionScreen = document.getElementById('level-selection-screen');
const levelGrid = document.getElementById('level-grid');
const backToMainBtn = document.getElementById('back-to-main');
const levelInfo = document.getElementById('level-info');
const currentLevelVal = document.getElementById('current-level-val');
const livesContainer = document.getElementById('lives-container');
const rhythmModeBtn = document.getElementById('rhythm-mode-btn');
const musicUploadScreen = document.getElementById('music-upload-screen');
const musicUploadInput = document.getElementById('music-upload');
const processingStatus = document.getElementById('processing-status');
const progressFill = document.getElementById('progress-fill');
const musicBackBtn = document.getElementById('music-back-btn');
const nextLevelBtn = document.getElementById('next-level-btn');
const finalScore = document.getElementById('final-score');
const restartBtn = document.getElementById('restart-btn');
const nextTrackBtn = document.getElementById('next-track-btn');
const trackNameDisplay = document.getElementById('current-track-name');

// Configuration
const COLORS = {
    'Q': '#ff4d4d', // Red
    'W': '#4dff88', // Green
    'E': '#4d94ff', // Blue
    'R': '#ffeb3b'  // Yellow
};

const HEIGHTS = {
    'ARROWDOWN': 0,
    'ARROWLEFT': 1,
    'ARROWRIGHT': 2,
    'ARROWUP': 3
};

const HEIGHT_ICONS = {
    0: '↓',
    1: '←',
    2: '→',
    3: '↑'
};

const LANE_COUNT = 4;
let canvasWidth, canvasHeight, laneHeight;

// Game State
let isGameStarted = false;
let isGameOver = false;
let score = 0;
let gameSpeed = 5;
let frameCount = 0;
let gameMode = 'free'; // 'free', 'tutorial', or 'rhythm'
let currentLevel = 1;
let unlockedLevels = JSON.parse(localStorage.getItem('unlockedLevels')) || [1];

// Rhythm Mode State
let audioBuffer = null;
let beatMap = []; // Timestamps of beats
let songStartTime = 0;
let lives = 3;
let screenShake = 0;
let lastBeatIndex = -1;

let aubioInstance = null;
async function getAubio() {
    if (!aubioInstance) aubioInstance = await aubio();
    return aubioInstance;
}

const LEVEL_CONFIGS = {
    1: { colors: ['Q'], spawnRate: 120, speed: 4 },
    2: { colors: ['Q', 'E'], spawnRate: 110, speed: 4.5 },
    3: { colors: ['Q', 'E', 'W'], spawnRate: 100, speed: 5 },
    4: { colors: ['Q', 'E', 'W', 'R'], spawnRate: 90, speed: 5.5 },
    5: { colors: ['Q', 'E', 'W', 'R'], spawnRate: 70, speed: 6.5 }
};

const player = {
    width: 60,
    height: 100,
    x: 180,
    targetLane: 0,
    currentY: 0,
    velocityY: 0,
    targetY: 0,
    isRolling: false,
    color: COLORS['Q'],
    colorKey: 'Q',
    lerpSpeed: 0.1,
    particles: []
};

let obstacles = [];

function resize() {
    canvasWidth = window.innerWidth;
    canvasHeight = window.innerHeight;
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    laneHeight = canvasHeight / LANE_COUNT;

    // Position player initially
    player.currentY = canvasHeight - laneHeight / 2;
}

// Music Management
const tracks = [
    { name: "Tron Legacy - Derezzed Style", freq: 110 },
    { name: "Neon Nights - Synthwave", freq: 130 },
    { name: "Grid Runner - Electro", freq: 90 },
    { name: "Cyber Dash - High Tempo", freq: 150 }
];
let currentTrackIndex = 0;
let audioContext = null;
let oscillator = null;
let musicInterval = null;

function initAudio() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
}

function playMusic() {
    stopMusic();
    initAudio();

    if (gameMode === 'rhythm' && audioBuffer) {
        // Play uploaded music
        oscillator = audioContext.createBufferSource();
        oscillator.buffer = audioBuffer;
        oscillator.connect(audioContext.destination);
        oscillator.start(0);
        songStartTime = audioContext.currentTime;
        return;
    }

    const track = tracks[currentTrackIndex];
    trackNameDisplay.textContent = `MÚSICA: ${track.name}`;

    oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(track.freq, audioContext.currentTime);

    // Improved procedural sequence logic
    let beat = 0;
    musicInterval = setInterval(() => {
        const time = audioContext.currentTime;
        const noteFreq = track.freq * (beat % 4 === 0 ? 1 : (beat % 2 === 0 ? 1.2 : 0.8));

        oscillator.frequency.cancelScheduledValues(time);
        oscillator.frequency.setTargetAtTime(noteFreq, time, 0.05);

        gainNode.gain.cancelScheduledValues(time);
        gainNode.gain.setValueAtTime(0.04, time);
        gainNode.gain.exponentialRampToValueAtTime(0.01, time + 0.2);

        beat++;
    }, 250);

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    oscillator.start();
}

function stopMusic() {
    if (oscillator) {
        oscillator.stop();
        oscillator = null;
    }
    if (musicInterval) {
        clearInterval(musicInterval);
        musicInterval = null;
    }
}

function nextTrack() {
    currentTrackIndex = (currentTrackIndex + 1) % tracks.length;
    playMusic();
}

// Input Handling
function updateLevelGrid() {
    const buttons = document.querySelectorAll('.level-btn');
    buttons.forEach(btn => {
        const lv = parseInt(btn.dataset.level);
        if (unlockedLevels.includes(lv)) {
            btn.classList.remove('locked');
        } else {
            btn.classList.add('locked');
        }
    });
}

tutorialBtn.addEventListener('click', () => {
    startScreen.classList.add('hidden');
    levelSelectionScreen.classList.remove('hidden');
    updateLevelGrid();
});

freePlayBtn.addEventListener('click', () => {
    gameMode = 'free';
    levelInfo.classList.add('hidden');
    start();
});

backToMainBtn.addEventListener('click', () => {
    levelSelectionScreen.classList.add('hidden');
    startScreen.classList.remove('hidden');
});

levelGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.level-btn');
    if (!btn || btn.classList.contains('locked')) return;

    currentLevel = parseInt(btn.dataset.level);
    gameMode = 'tutorial';
    levelSelectionScreen.classList.add('hidden');
    levelInfo.classList.remove('hidden');
    livesContainer.classList.add('hidden');
    currentLevelVal.textContent = currentLevel;
    start();
});

rhythmModeBtn.addEventListener('click', () => {
    startScreen.classList.add('hidden');
    musicUploadScreen.classList.remove('hidden');
});

musicBackBtn.addEventListener('click', () => {
    musicUploadScreen.classList.add('hidden');
    startScreen.classList.remove('hidden');
});

musicUploadInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    processingStatus.classList.remove('hidden');
    progressFill.style.width = '10%';

    const reader = new FileReader();
    reader.onload = async (event) => {
        initAudio();
        const arrayBuffer = event.target.result;
        progressFill.style.width = '30%';

        try {
            // Use promise-based decodeAudioData
            const buffer = await new Promise((resolve, reject) => {
                audioContext.decodeAudioData(arrayBuffer, resolve, reject);
            });
            audioBuffer = buffer;
            progressFill.style.width = '60%';

            await processMusic(buffer);

            progressFill.style.width = '100%';
            setTimeout(() => {
                gameMode = 'rhythm';
                levelInfo.classList.add('hidden');
                livesContainer.classList.remove('hidden');
                updateLivesDisplay();
                start();
            }, 500);
        } catch (err) {
            console.error("Erro ao processar áudio:", err);
            alert("Erro ao carregar a música. Tente outro arquivo ou formato.");
            processingStatus.classList.add('hidden');
        }
    };
    reader.readAsArrayBuffer(file);
});

async function processMusic(buffer) {
    const { Tempo } = await getAubio();
    const tempo = new Tempo(1024, 512, buffer.sampleRate);
    const channelData = buffer.getChannelData(0);
    beatMap = [];

    const CHUNK_SIZE = 512;
    const BATCH_SIZE = 500; // Very small batches for zero UI hang
    let i = 0;

    return new Promise((resolve) => {
        function processBatch() {
            try {
                const limit = Math.min(i + BATCH_SIZE * CHUNK_SIZE, channelData.length);

                for (; i < limit; i += CHUNK_SIZE) {
                    // subarray is much faster than slice as it doesn't copy data
                    const chunk = channelData.subarray(i, i + CHUNK_SIZE);
                    // Ensure chunk is full CHUNK_SIZE (last chunk might be shorter)
                    if (chunk.length === CHUNK_SIZE && tempo.do(chunk)) {
                        beatMap.push(i / buffer.sampleRate);
                    }
                }

                const progress = (i / channelData.length) * 40 + 60;
                progressFill.style.width = `${progress}%`;

                if (i < channelData.length) {
                    requestAnimationFrame(processBatch); // Use rAF for UI-synced batches
                } else {
                    resolve();
                }
            } catch (e) {
                console.error("Erro no processamento de batida:", e);
                resolve();
            }
        }
        processBatch();
    });
}

function updateLivesDisplay() {
    const livesHtml = Array(3).fill(0).map((_, i) =>
        `<span class="life ${i >= lives ? 'lost' : ''}">❤️</span>`
    ).join('');
    livesContainer.innerHTML = livesHtml;
}

nextLevelBtn.addEventListener('click', () => {
    currentLevel++;
    currentLevelVal.textContent = currentLevel;
    restart();
});

window.addEventListener('keydown', (e) => {
    if (!isGameStarted || isGameOver) {
        if (isGameOver && (e.code === 'Space' || e.code === 'Enter')) {
            restart();
        }
        return;
    }

    const key = e.key.toUpperCase();

    // Color Switching
    if (COLORS[key]) {
        player.color = COLORS[key];
        player.colorKey = key;
    }

    // Movement Handling
    if (HEIGHTS[key] !== undefined) {
        player.targetLane = HEIGHTS[key];
        player.isRolling = (key === 'ARROWDOWN');
    }
});

restartBtn.addEventListener('click', restart);
nextTrackBtn.addEventListener('click', nextTrack);

function start() {
    isGameStarted = true;
    startScreen.classList.add('hidden');
    levelSelectionScreen.classList.add('hidden');
    musicUploadScreen.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    playMusic();

    lives = 3;
    screenShake = 0;
    lastBeatIndex = -1;
    processingStatus.classList.add('hidden');

    // Application of level config if tutorial
    if (gameMode === 'tutorial') {
        const config = LEVEL_CONFIGS[currentLevel];
        gameSpeed = config.speed;
    } else {
        gameSpeed = 5;
    }

    loop();
}

function restart() {
    isGameOver = false;
    score = 0;
    gameSpeed = 5;
    obstacles = [];
    lives = 3;
    screenShake = 0;
    lastBeatIndex = -1;
    updateLivesDisplay();
    scoreValue.textContent = '0';
    gameOverOverlay.classList.add('hidden');
    playMusic();
    loop();
}

class Obstacle {
    constructor() {
        this.width = 120; // Thicker walls
        this.x = canvasWidth;
        this.passageLane = Math.floor(Math.random() * LANE_COUNT);

        let availableColors = Object.keys(COLORS);
        if (gameMode === 'tutorial') {
            const config = LEVEL_CONFIGS[currentLevel];
            availableColors = config.colors;
        }

        this.colorKey = availableColors[Math.floor(Math.random() * availableColors.length)];
        this.color = COLORS[this.colorKey];
    }

    update() {
        this.x -= gameSpeed;
    }

    draw() {
        ctx.save();
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;

        // Draw the "Wall" components (everything except the passage)
        for (let i = 0; i < LANE_COUNT; i++) {
            if (i !== this.passageLane) {
                const y = canvasHeight - (i + 1) * laneHeight;
                ctx.fillRect(this.x, y, this.width, laneHeight);

                // Texture/border
                ctx.strokeStyle = 'rgba(0,0,0,0.2)';
                ctx.strokeRect(this.x, y, this.width, laneHeight);
            }
        }

        // Draw a light frame around the passage
        ctx.lineWidth = 3;
        ctx.strokeStyle = this.color;
        const passageY = canvasHeight - (this.passageLane + 1) * laneHeight;
        ctx.strokeRect(this.x, passageY, this.width, laneHeight);

        // Draw Guide Pose (Ghost figure)
        ctx.save();
        ctx.translate(this.x + this.width / 2, passageY + laneHeight / 2);
        ctx.scale(0.5, 0.5); // Mini version
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#fff';
        drawPose(this.passageLane, true);
        ctx.restore();

        ctx.restore();
    }
}

function drawPose(lane, isGuide = false) {
    if (lane === 0) { // Baixo: Bola
        ctx.rotate(isGuide ? 0 : frameCount * 0.3);
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isGuide ? '#fff' : 'rgba(255,255,255,0.5)';
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-20, 0);
        ctx.lineTo(20, 0);
        ctx.stroke();
    } else if (lane === 1) { // Esquerda: Deslizando (Pose Slide)
        const bodyLen = 50;
        ctx.translate(-5, 10);
        ctx.rotate(0.4); // Tilt back

        ctx.beginPath(); // Head
        ctx.arc(0, -bodyLen - 15, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-12, -bodyLen, 24, bodyLen); // Torso

        ctx.beginPath(); // Legs forward
        ctx.moveTo(-5, 0); ctx.lineTo(-40, 5);
        ctx.moveTo(5, 0); ctx.lineTo(-30, 15);
        ctx.stroke();

        ctx.beginPath(); // Arms up/back
        ctx.moveTo(-10, -bodyLen + 10); ctx.lineTo(-30, -bodyLen - 10);
        ctx.moveTo(10, -bodyLen + 10); ctx.lineTo(30, -bodyLen - 10);
        ctx.stroke();
    } else if (lane === 2) { // Direita: Correndo
        const bodyLen = 45;
        const legPhase = isGuide ? 0 : frameCount * 0.2;

        ctx.beginPath(); // Head
        ctx.arc(0, -bodyLen - 15, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-12, -bodyLen, 24, bodyLen); // Torso

        ctx.beginPath(); // Legs
        ctx.moveTo(-6, 0); ctx.lineTo(-15 + Math.sin(legPhase) * 20, 30);
        ctx.moveTo(6, 0); ctx.lineTo(15 - Math.sin(legPhase) * 20, 30);
        ctx.stroke();

        ctx.beginPath(); // Arms
        ctx.moveTo(-12, -bodyLen + 10); ctx.lineTo(-25 - Math.sin(legPhase) * 10, -bodyLen + 30);
        ctx.moveTo(12, -bodyLen + 10); ctx.lineTo(25 + Math.sin(legPhase) * 10, -bodyLen + 30);
        ctx.stroke();
    } else if (lane === 3) { // Cima: Superman
        ctx.rotate(-Math.PI / 2); // Horizontal
        const bodyLen = 50;

        ctx.beginPath(); // Head
        ctx.arc(0, -bodyLen - 15, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-12, -bodyLen, 24, bodyLen); // Torso

        ctx.beginPath(); // Arms forward
        ctx.moveTo(-8, -bodyLen); ctx.lineTo(-8, -bodyLen - 45);
        ctx.moveTo(8, -bodyLen); ctx.lineTo(8, -bodyLen - 45);
        ctx.stroke();

        ctx.beginPath(); // Legs back
        ctx.moveTo(-6, 0); ctx.lineTo(-6, 30);
        ctx.moveTo(6, 0); ctx.lineTo(6, 30);
        ctx.stroke();
    }
}

function drawPlayer() {
    // Physics-like interpolation
    const destY = canvasHeight - (player.targetLane + 1) * laneHeight + laneHeight / 2;
    const diff = destY - player.currentY;

    // Smooth thrust
    player.velocityY = diff * player.lerpSpeed;
    player.currentY += player.velocityY;

    // Particles (JetPack smoke/fire)
    if (Math.abs(player.velocityY) > 1 || player.targetLane > 0) {
        if (frameCount % 2 === 0) {
            player.particles.push({
                x: player.x - 10,
                y: player.currentY + 10,
                vx: -Math.random() * 5 - 2,
                vy: Math.random() * 4 - 2,
                life: 1.0,
                color: player.targetLane > 0 ? player.color : '#555'
            });
        }
    }

    // Update and draw particles
    player.particles = player.particles.filter(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.05;
        if (p.life <= 0) return false;

        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4 * p.life, 0, Math.PI * 2);
        ctx.fill();
        return true;
    });
    ctx.globalAlpha = 1.0;

    ctx.save();
    ctx.translate(player.x, player.currentY);

    ctx.shadowBlur = 30;
    ctx.shadowColor = player.color;
    ctx.fillStyle = player.color;
    ctx.strokeStyle = player.color;
    ctx.lineWidth = 5;

    drawPose(player.targetLane);

    ctx.restore();
}

function checkCollision(obs) {
    const playerMargin = 15;
    const playerLeft = player.x - 20;
    const playerRight = player.x + 20;

    // Check if player is NOT in the passage lane horizontally
    if (playerRight > obs.x && playerLeft < obs.x + obs.width) {
        // Check Color FIRST
        if (player.colorKey !== obs.colorKey) {
            return true; // Hit the wall due to wrong color
        }

        // Check HEIGHT (Exact passage lane)
        if (player.targetLane !== obs.passageLane) {
            return true; // Hit the ceiling or floor of the passage
        }
    }
    return false;
}

function update() {
    frameCount++;

    let spawnRate = 100;
    if (gameMode === 'tutorial') {
        spawnRate = LEVEL_CONFIGS[currentLevel].spawnRate;
    }

    if (frameCount % spawnRate === 0) {
        obstacles.push(new Obstacle());
        if (gameMode === 'free' && frameCount % 300 === 0) {
            gameSpeed += 0.1; // Slower scaling for free play
        }
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
        obstacles[i].update();

        if (checkCollision(obstacles[i])) {
            if (gameMode === 'rhythm') {
                takeDamage();
                obstacles.splice(i, 1); // Remove obstacle on hit
            } else {
                isGameOver = true;
            }
        }

        if (obstacles[i].x + obstacles[i].width < 0) {
            obstacles.splice(i, 1);
            score++;
            scoreValue.textContent = score;
        }
    }

    // Handle Rhythm Spawning
    if (gameMode === 'rhythm' && beatMap.length > 0) {
        const currentTime = audioContext.currentTime - songStartTime;

        // Find if we just passed a beat
        for (let i = lastBeatIndex + 1; i < beatMap.length; i++) {
            if (currentTime >= beatMap[i]) {
                obstacles.push(new Obstacle());
                lastBeatIndex = i;
                screenShake = 15; // Trigger shake
                break;
            }
        }
    }

    if (screenShake > 0) screenShake *= 0.9; // Decay shake
}

function takeDamage() {
    lives--;
    updateLivesDisplay();
    screenShake = 30;
    playDamageSound();
    if (lives <= 0) {
        isGameOver = true;
    }
}

function playDamageSound() {
    if (!audioContext) return;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(100, audioContext.currentTime);
    osc.frequency.exponentialRampToValueAtTime(40, audioContext.currentTime + 0.2);
    gain.gain.setValueAtTime(0.1, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(audioContext.destination);
    osc.start();
    osc.stop(audioContext.currentTime + 0.2);
}

function draw() {
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    ctx.save();
    // Screen Shake
    if (screenShake > 1) {
        ctx.translate(Math.random() * screenShake - screenShake / 2, Math.random() * screenShake - screenShake / 2);
    }

    // Draw Lanes
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 2;
    for (let i = 1; i < LANE_COUNT; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * laneHeight);
        ctx.lineTo(canvasWidth, i * laneHeight);
        ctx.stroke();
    }

    obstacles.forEach(obs => obs.draw());
    drawPlayer();

    ctx.restore();
}

function loop() {
    if (!isGameStarted) return;

    if (isGameOver) {
        finalScore.textContent = score;
        gameOverOverlay.classList.remove('hidden');
        stopMusic();

        // Level Unlock Logic
        if (gameMode === 'tutorial' && score >= 15) {
            if (currentLevel < 5) {
                const nextLv = currentLevel + 1;
                if (!unlockedLevels.includes(nextLv)) {
                    unlockedLevels.push(nextLv);
                    localStorage.setItem('unlockedLevels', JSON.stringify(unlockedLevels));
                }
                nextLevelBtn.classList.remove('hidden');
            }
        } else {
            nextLevelBtn.classList.add('hidden');
        }
        return;
    }

    update();
    draw();
    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
resize();
loop();
