// Variables d'état fondamentales du jeu
let board = Array(14).fill(5); 
let currentPlayer = 2; 
let scores = { "1": 0, "2": 0 };
let currentTour = 1;
let isGameOver = false;
let logs = [];
let maxCaptureRecord = 0; 
let isGameActive = false;

// Variables du Quantum de temps et de Pause
let quantumDuration = 15; 
let timeLeft = 15;
let timerInterval = null;
let isPaused = false;

// VARIABLES RÉSEAU MULTIJOUEUR
let gameId = SERVER_GAME_ID || "";
let myPlayerRole = parseInt(SERVER_ROLE) || 0; // 1 = J1 (Bas), 2 = J2 (Haut), 0 = En attente/Spectateur
let pollingInterval = null;
let lastServerMoveTimestamp = 0;

// Éléments du DOM d'origine
const holesElements = document.querySelectorAll('.hole');
const turnIndicator = document.getElementById('turn-indicator');
const resetBtn = document.getElementById('reset-btn');
const statusBadge = document.getElementById('game-status');
const tourCountSpan = document.getElementById('tour-count');
const logsContainer = document.getElementById('game-logs');
const notificationElement = document.getElementById('notification');
const revanchBtn = document.getElementById('revanch-btn');

// Éléments UI Menu / Pop-ups
const mainMenu = document.getElementById('main-menu');
const gameContainer = document.getElementById('game-container');
const startGameBtn = document.getElementById('start-game-btn');
const quitGameBtn = document.getElementById('quit-game-btn');
const pauseGameBtn = document.getElementById('pause-game-btn');
const openRulesBtn = document.getElementById('open-rules-btn');
const closeRulesBtn = document.getElementById('close-rules-btn');
const rulesModal = document.getElementById('rules-modal');

// Éléments Chrono & Partage
const quantumInput = document.getElementById('quantum-input');
const timerCounter = document.getElementById('timer-counter');
const timerBarFill = document.getElementById('timer-bar-fill');
const shareBox = document.getElementById('share-box');
const shareLinkInput = document.getElementById('share-link-input');
const copyLinkBtn = document.getElementById('copy-link-btn');

// ==========================================
// INITIALISATION DE LA SESSION MULTIJOUEUR
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
    if (gameId !== "") {
        // Un lien de partage a été ouvert par l'un des deux utilisateurs
        mainMenu.style.display = "none";
        gameContainer.style.display = "block";
        isGameActive = true;

        if (myPlayerRole === 0) {
            // L'invité clique sur le lien brut : on lui attribue le rôle de Joueur 1 (Bas)
            myPlayerRole = 1; 
        }
        
        setupRoleUI();
        
        // Se connecter à la session sur le serveur PHP
        fetch(`server.php?action=join_game&game_id=${gameId}&role=${myPlayerRole}`)
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    startNetworkPolling();
                    startTimer();
                }
            });
    } else {
        // Mode Écran d'accueil classique
        mainMenu.style.display = "block";
        gameContainer.style.display = "none";
    }
});

// Configure les étiquettes "Moi" sur les cadres de scores
function setupRoleUI() {
    const badge = document.getElementById('online-role-badge');
    if (myPlayerRole === 1) {
        badge.innerText = "Vous êtes : Joueur 1 (Bas) 🟢";
        badge.style.backgroundColor = "#4CAF50";
        document.getElementById('j1-you-tag').innerText = "(Moi) 👤";
    } else if (myPlayerRole === 2) {
        badge.innerText = "Vous êtes : Joueur 2 (Haut) 🔵";
        badge.style.backgroundColor = "#2196F3";
        document.getElementById('j2-you-tag').innerText = "(Moi) 👤";
    }
    
    // Afficher le lien de partage si on est le Joueur 2 (Créateur)
    if (myPlayerRole === 2 && shareBox) {
        shareBox.style.display = "block";
        // On génère le lien d'invitation ciblant le rôle adverse (Joueur 1)
        shareLinkInput.value = window.location.origin + window.location.pathname + `?game_id=${gameId}&role=1`;
    }
}

// Bouton Créer une Partie (Joueur Hôte = Joueur 2 par défaut)
if (startGameBtn) {
    startGameBtn.addEventListener('click', () => {
        quantumDuration = parseInt(quantumInput.value) || 15;
        gameId = Math.random().toString(36).substring(2, 10); // ID Unique Aléatoire
        myPlayerRole = 2; // L'hôte prend le contrôle du haut

        mainMenu.style.display = "none";
        gameContainer.style.display = "block";
        isGameActive = true;
        isPaused = false;

        setupRoleUI();

        // Enregistrer la session neuve sur le serveur
        fetch(`server.php?action=join_game&game_id=${gameId}&role=2`)
            .then(res => res.json())
            .then(data => {
                if(data.success) {
                    // Envoyer la configuration initiale
                    pushStateToServer();
                    startNetworkPolling();
                    startTimer();
                }
            });
    });
}

// Copie rapide du lien d'invitation
if (copyLinkBtn) {
    copyLinkBtn.addEventListener('click', () => {
        shareLinkInput.select();
        navigator.clipboard.writeText(shareLinkInput.value);
        copyLinkBtn.innerText = "Copié ! ✔️";
        copyLinkBtn.style.backgroundColor = "#2ec4b6";
        setTimeout(() => {
            copyLinkBtn.innerText = "Copier 📋";
            copyLinkBtn.style.backgroundColor = "#2196F3";
        }, 2000);
    });
}

if (quitGameBtn) {
    quitGameBtn.addEventListener('click', () => {
        if (confirm("Quitter la partie déconnectera votre session de ce salon réseau.")) {
            stopTimer();
            stopNetworkPolling();
            window.location.href = window.location.pathname; // Recharge la page à blanc
        }
    });
}

// ==========================================
// REQUÊTES AJAX DE SYNCHRONISATION (POLLING)
// ==========================================
function startNetworkPolling() {
    if (pollingInterval) clearInterval(pollingInterval);
    // Demande au serveur l'état du jeu toutes les 1000ms
    pollingInterval = setInterval(fetchStateFromServer, 1000);
}

function stopNetworkPolling() {
    if (pollingInterval) clearInterval(pollingInterval);
}

function fetchStateFromServer() {
    if (!isGameActive || isGameOver) return;

    fetch(`server.php?action=get_state&game_id=${gameId}&role=${myPlayerRole}`)
        .then(res => res.json())
        .then(data => {
            if (data.status === 'not_found') return;

            // Affichage de la présence en ligne des joueurs
            if(document.getElementById('p1-status')) document.getElementById('p1-status').innerText = data.p1_online ? "En ligne" : "Déconnecté";
            if(document.getElementById('p2-status')) document.getElementById('p2-status').innerText = data.p2_online ? "En ligne" : "Déconnecté";

            // Si l'adversaire a joué un coup valide, on se met à jour
            if (data.last_move_by !== myPlayerRole && data.last_move_timestamp > lastServerMoveTimestamp) {
                lastServerMoveTimestamp = data.last_move_timestamp;
                
                // Mettre à jour les structures de données locales
                board = data.board;
                currentPlayer = data.currentPlayer;
                scores = data.scores;
                currentTour = data.currentTour;
                isGameOver = data.isGameOver;
                logs = data.logs;
                maxCaptureRecord = data.maxCaptureRecord;
                
                // Synchroniser le chronomètre
                if (quantumDuration !== data.quantumDuration) {
                    quantumDuration = data.quantumDuration;
                }

                // Gérer les transitions d'affichage
                updateDisplay();
                if (isGameOver) showVictoryModal(false); // Pas besoin de rejouer le son de victoire en boucle
                else startTimer();
            }

            // Gestion synchronisée de la pause initiée par l'autre joueur
            if (isPaused !== data.isPaused) {
                isPaused = data.isPaused;
                applyPauseUI();
            }
        })
        .catch(err => console.error("Erreur de synchronisation AJAX:", err));
}

function pushStateToServer() {
    if (!isGameActive) return;

    const payload = {
        board: board,
        currentPlayer: currentPlayer,
        scores: scores,
        currentTour: currentTour,
        isGameOver: isGameOver,
        logs: logs,
        maxCaptureRecord: maxCaptureRecord,
        isPaused: isPaused,
        quantumDuration: quantumDuration,
        last_move_by: myPlayerRole
    };

    fetch(`server.php?action=sync_write&game_id=${gameId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    }).then(() => {
        lastServerMoveTimestamp = Math.floor(Date.now() / 1000);
    });
}

// ==========================================
// GESTION SYNCHRONE DU BOUTON PAUSE
// ==========================================
if (pauseGameBtn) {
    pauseGameBtn.addEventListener('click', () => {
        if (isGameOver || !isGameActive) return;

        // Validation : Seul le joueur dont c'est le tour peut mettre en pause (ou les deux)
        isPaused = !isPaused;
        
        if (isPaused) {
            logs.push(`⏸️ Partie mise en pause par le Joueur ${myPlayerRole}.`);
        } else {
            logs.push(`▶️ Reprise de la partie par le Joueur ${myPlayerRole} !`);
        }
        
        applyPauseUI();
        updateDisplay();
        pushStateToServer(); // Pousse le changement d'état immédiat vers l'autre navigateur
    });
}

function applyPauseUI() {
    if (isPaused) {
        pauseGameBtn.innerText = "Reprendre ▶️";
        pauseGameBtn.style.backgroundColor = "#27ae60";
        if (timerBarFill) timerBarFill.style.backgroundColor = "#7f8c8d";
    } else {
        pauseGameBtn.innerText = "Pause ⏸️";
        pauseGameBtn.style.backgroundColor = "#f39c12";
        if (timerBarFill) timerBarFill.style.backgroundColor = timeLeft <= 4 ? "#d32f2f" : "#4CAF50";
    }
}

// Modals d'origine
if (openRulesBtn) openRulesBtn.addEventListener('click', () => rulesModal.style.display = "flex");
if (closeRulesBtn) closeRulesBtn.addEventListener('click', () => rulesModal.style.display = "none");

if (revanchBtn) {
    revanchBtn.addEventListener('click', () => {
        document.getElementById('victory-modal').style.display = "none";
        resetLocalGame();
    });
}

// ==========================================
// CHRONOMÈTRE (QUANTUM DE TEMPS)
// ==========================================
function startTimer() {
    stopTimer(); 
    if (isGameOver) return;

    timeLeft = quantumDuration;
    updateTimerUI();

    timerInterval = setInterval(() => {
        if (isPaused) return; 

        timeLeft--;
        updateTimerUI();

        // Si le temps expire, le joueur dont c'est le tour perd la main !
        if (timeLeft <= 0) {
            stopTimer();
            if (currentPlayer === myPlayerRole) {
                handleTimeOut();
            }
        }
    }, 1000);
}

function stopTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

function updateTimerUI() {
    if (timerCounter) timerCounter.innerText = timeLeft;
    if (timerBarFill) {
        const percentage = (timeLeft / quantumDuration) * 100;
        timerBarFill.style.width = `${percentage}%`;
        if (!isPaused) {
            timerBarFill.style.backgroundColor = timeLeft <= 4 ? "#d32f2f" : "#4CAF50";
        }
    }
}

function handleTimeOut() {
    playSound('error');
    logs.push(`⏱️ Tour ${currentTour} : Temps écoulé pour le Joueur ${currentPlayer} ! Son tour est sauté.`);
    
    let nextPlayer = currentPlayer === 1 ? 2 : 1;
    if (currentPlayer === 1) currentTour++;
    currentPlayer = nextPlayer;

    updateDisplay();
    pushStateToServer();
    startTimer(); 
}

// ==========================================
// INTERCEPTION ET BLOCAGE DES CLICS DE JEU
// ==========================================
holesElements.forEach(hole => {
    hole.addEventListener('click', async (e) => {
        if (!isGameActive || isGameOver) return;

        // SÉCURITÉ 1 : Jeu en pause
        if (isPaused) {
            showNotification("⏸️ Le jeu est en pause. Attendez la reprise !");
            return;
        }

        // SÉCURITÉ 2 : Vérifier que c'est le tour de CE navigateur
        if (currentPlayer !== myPlayerRole) {
            showNotification("⏳ Ce n'est pas votre tour ! Attendez le coup de votre adversaire.");
            return;
        }

        const targetHole = e.target.closest('.hole');
        if (!targetHole) return;

        const selectedIndex = parseInt(targetHole.getAttribute('data-index'));
        
        // SÉCURITÉ 3 : Clic dans le camp adverse interdit
        if ((currentPlayer === 1 && (selectedIndex < 0 || selectedIndex > 6)) ||
            (currentPlayer === 2 && (selectedIndex < 7 || selectedIndex > 13))) {
            showNotification(`🚫 Ce n'est pas votre camp ! Jouez dans vos cases.`);
            return;
        }
        
        if (board[selectedIndex] === 0) {
            showNotification("🕳️ Cette case ne contient aucun pion.");
            return;
        }

        let adversaire = currentPlayer === 1 ? 2 : 1;
        let startAdversaire = (adversaire === 1) ? 0 : 7;
        let totalAdversaire = 0;
        for (let i = startAdversaire; i < startAdversaire + 7; i++) totalAdversaire += board[i];

        if (totalAdversaire === 0) {
            if (!moveNutritif(selectedIndex, currentPlayer)) {
                let peutNourrir = false;
                let startCamp = (currentPlayer === 1) ? 0 : 7;
                for (let i = startCamp; i < startCamp + 7; i++) {
                    if (board[i] > 0 && moveNutritif(i, currentPlayer)) {
                        peutNourrir = true; break;
                    }
                }
                if (peutNourrir) {
                    showNotification("🌾 Règle de Famine : Vous devez nourrir votre adversaire !");
                    return;
                }
            }
        }

        // Bloquer graphiquement le tablier le temps du semis
        document.getElementById('board').style.pointerEvents = "none";
        stopTimer();
        
        await executeMove(selectedIndex);
        
        document.getElementById('board').style.pointerEvents = "auto";
    });
});

// Le reste des fonctions internes (Semis, Audio, Famine) reste identique mais pousse l'état au serveur à la fin du coup
async function executeMove(startIndex) {
    let seeds = board[startIndex];
    board[startIndex] = 0;
    let currentIndex = startIndex;

    while (seeds > 0) {
        currentIndex = (currentIndex + 1) % 14;
        if (currentIndex === startIndex) continue;
        
        board[currentIndex]++;
        seeds--;

        const holeEl = document.querySelector(`.hole[data-index="${currentIndex}"]`);
        if (holeEl) holeEl.classList.add('sowing-active');
        
        playSound('sow');
        updateDisplay(); 

        await new Promise(resolve => setTimeout(resolve, 90)); 
        if (holeEl) holeEl.classList.remove('sowing-active');
    }

    let captured = 0;
    const isJ1Hole = (currentIndex >= 0 && currentIndex <= 6);
    const isOwnHole = (currentPlayer === 1 && isJ1Hole) || (currentPlayer === 2 && !isJ1Hole);

    if (!isOwnHole) {
        let checkIndex = currentIndex;
        let tempBoardBeforeCapture = [...board]; 
        let localCaptured = 0;

        while (((currentPlayer === 1 && (checkIndex >= 7 && checkIndex <= 13)) || (currentPlayer === 2 && (checkIndex >= 0 && checkIndex <= 6))) && 
               (board[checkIndex] === 2 || board[checkIndex] === 3 || board[checkIndex] === 4)) {
            localCaptured += board[checkIndex];
            board[checkIndex] = 0;
            checkIndex = (checkIndex - 1 + 14) % 14; 
        }

        let adversaire = currentPlayer === 1 ? 2 : 1;
        let startAdversaire = (adversaire === 1) ? 0 : 7;
        let totalAdversaireApresCapture = 0;
        for (let i = startAdversaire; i < startAdversaire + 7; i++) totalAdversaireApresCapture += board[i];

        if (totalAdversaireApresCapture === 0 && localCaptured > 0) {
            board = tempBoardBeforeCapture;
            logs.push(`⚠️ Tour ${currentTour} : Capture annulée par le système (Famine empêchée).`);
        } else {
            captured = localCaptured;
            if (captured > maxCaptureRecord) maxCaptureRecord = captured; 
            scores[currentPlayer] += captured;
            let logMessage = `Tour ${currentTour} : Joueur ${currentPlayer} a joué la case ${startIndex}.`;
            if (captured > 0) {
                logMessage += ` Extraction de ${captured} pions !`;
                playSound('capture'); 
            }
            logs.push(logMessage);
        }
    } else {
        logs.push(`Tour ${currentTour} : Joueur ${currentPlayer} a joué la case ${startIndex}.`);
    }

    let nextPlayer = currentPlayer === 1 ? 2 : 1;
    let j1Total = board.slice(0, 7).reduce((a, b) => a + b, 0);
    let j2Total = board.slice(7, 14).reduce((a, b) => a + b, 0);

    if (nextPlayer === 1 && j1Total === 0) {
        isGameOver = true; scores["2"] += j2Total; board.fill(0, 7, 14);
        logs.push("❌ FIN : Le Joueur 1 est affamé. Joueur 2 l'emporte.");
    } else if (nextPlayer === 2 && j2Total === 0) {
        isGameOver = true; scores["1"] += j1Total; board.fill(0, 0, 7);
        logs.push("❌ FIN : Le Joueur 2 est affamé. Joueur 1 l'emporte.");
    }

    if (scores["1"] > 35 || scores["2"] > 35) {
        isGameOver = true;
        let gagnant = scores["1"] > 35 ? "Joueur 1" : "Joueur 2";
        logs.push(`🏆 VICTOIRE : Le ${gagnant} obtient la majorité.`);
    }

    if (isGameOver) {
        showVictoryModal(true);
    } else {
        if (currentPlayer === 1) currentTour++;
        currentPlayer = nextPlayer;
        startTimer(); 
    }
    
    // IMPORTANT : Envoyer le nouvel état de fin de tour au serveur JSON immédiatement !
    pushStateToServer(); 
    updateDisplay();
}

// Fonctions graphiques d'origine
function updateDisplay() {
    holesElements.forEach(hole => {
        const index = parseInt(hole.getAttribute('data-index'));
        if (!isNaN(index)) generateVisualSeeds(hole, board[index]);
    });
    
    if (document.getElementById('score-j1')) document.getElementById('score-j1').innerText = scores["1"];
    if (document.getElementById('score-j2')) document.getElementById('score-j2').innerText = scores["2"];
    if (tourCountSpan) tourCountSpan.innerText = currentTour;

    if (logsContainer) {
        logsContainer.innerHTML = logs.map(log => {
            let cl = "system";
            if(log.includes("Joueur 1")) cl = "j1";
            if(log.includes("Joueur 2")) cl = "j2";
            return `<div class="log-entry ${cl}">${log}</div>`;
        }).join('');
        logsContainer.scrollTop = logsContainer.scrollHeight;
    }

    if (isGameOver) {
        if (statusBadge) { statusBadge.innerText = "Terminé"; statusBadge.className = "badge over-badge"; }
        if (turnIndicator) { turnIndicator.innerText = "Partie terminée !"; turnIndicator.style.color = "red"; }
        return;
    }

    if (statusBadge) { statusBadge.innerText = "En cours"; statusBadge.className = "badge progress-badge"; }

    if (turnIndicator) {
        if (currentPlayer === myPlayerRole) {
            turnIndicator.innerText = "🟢 C'EST À VOUS DE JOUER !";
            turnIndicator.style.color = "#4CAF50";
        } else {
            turnIndicator.innerText = `⏳ Attente du coup du Joueur ${currentPlayer}...`;
            turnIndicator.style.color = "#8b5a2b";
        }
    }
}

function moveNutritif(index, joueur) {
    let tempBoard = [...board];
    let seeds = tempBoard[index];
    tempBoard[index] = 0;
    let curr = index;
    while (seeds > 0) {
        curr = (curr + 1) % 14;
        if (curr === index) continue;
        tempBoard[curr]++;
        seeds--;
    }
    let adversaire = joueur === 1 ? 2 : 1;
    let totalAdversaire = 0;
    let start = (adversaire === 1) ? 0 : 7;
    for (let i = start; i < start + 7; i++) totalAdversaire += tempBoard[i];
    return totalAdversaire > 0;
}

function generateVisualSeeds(holeElement, count) {
    holeElement.innerHTML = ''; 
    const countElement = document.createElement('div');
    countElement.className = 'hole-count';
    countElement.innerText = count;
    holeElement.appendChild(countElement);

    for (let i = 0; i < count; i++) {
        const seed = document.createElement('div');
        seed.className = 'seed';
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.random() * 21; 
        const left = 50 + Math.cos(angle) * radius;
        const top = 50 + Math.sin(angle) * radius;
        seed.style.left = `calc(${left}% - 5px)`;
        seed.style.top = `calc(${top}% - 5px)`;
        holeElement.appendChild(seed);
    }
}

let notificationTimeout;
function showNotification(message) {
    clearTimeout(notificationTimeout);
    if (notificationElement) {
        notificationElement.innerText = message;
        notificationElement.style.display = "block";
        playSound('error'); 
        notificationTimeout = setTimeout(() => { notificationElement.style.display = "none"; }, 3500);
    }
}

function showVictoryModal(triggerSound) {
    stopTimer(); 
    const modal = document.getElementById('victory-modal');
    const winnerName = document.getElementById('winner-name');
    if (!modal) return;

    let gagnant = "Joueur 2 (Haut)";
    if (scores["1"] > scores["2"]) gagnant = "Joueur 1 (Bas)";
    else if (scores["1"] === scores["2"]) gagnant = "Égalité 🤝";

    winnerName.innerText = `🏆 ${gagnant} GAGNE !`;
    document.getElementById('stat-tours').innerText = currentTour;
    document.getElementById('stat-score').innerText = scores["1"] > scores["2"] ? scores["1"] : scores["2"];
    document.getElementById('stat-record').innerText = maxCaptureRecord;
    
    modal.style.display = "flex";
    if (triggerSound) playSound('win');
}

function resetLocalGame() {
    board = Array(14).fill(5);
    scores = { "1": 0, "2": 0 };
    currentTour = 1;
    isGameOver = false;
    maxCaptureRecord = 0;
    isPaused = false; 

    logs = [`🔄 La partie a été réinitialisée en ligne par le Joueur ${myPlayerRole}.`];
    applyPauseUI();
    pushStateToServer();
    updateDisplay();
    startTimer(); 
}

// --- SYSTÈME AUDIO WEB API ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSound(type) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode); gainNode.connect(audioCtx.destination);

    if (type === 'sow') { 
        osc.type = 'triangle'; osc.frequency.setValueAtTime(180, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime); osc.start(); osc.stop(audioCtx.currentTime + 0.08);
    } else if (type === 'capture') {
        osc.type = 'sine'; osc.frequency.setValueAtTime(523.25, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime); osc.start(); osc.stop(audioCtx.currentTime + 0.2);
    } else if (type === 'error') {
        osc.type = 'sawtooth'; osc.frequency.setValueAtTime(130, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.2, audioCtx.currentTime); osc.start(); osc.stop(audioCtx.currentTime + 0.15);
    } else if (type === 'win') {
        osc.type = 'sine'; osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime); osc.start(); osc.stop(audioCtx.currentTime + 0.4);
    }
}