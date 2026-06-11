<?php
// Détection automatique ou création de l'ID de partie
$game_id = $_GET['game_id'] ?? '';
$role = $_GET['role'] ?? ''; // Rôle explicite 1 ou 2 passé dans l'URL
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SONGHO LIGNE</title>
    <link rel="stylesheet" href="style.css">
</head>
<body>

    <script>
        const SERVER_GAME_ID = "<?php echo htmlspecialchars($game_id); ?>";
        const SERVER_ROLE = "<?php echo htmlspecialchars($role); ?>";
    </script>

    <div id="main-menu">
        <h1>Songho</h1>
        <p class="menu-subtitle">Le jeu de stratégie traditionnel en réseau</p>
        
        <div class="time-config-box">
            <label for="quantum-input">⏱️ Temps par tour (secondes) :</label>
            <input type="number" id="quantum-input" min="5" max="60" value="15">
            <small class="time-hint">(Choisissez entre 5s et 60s)</small>
        </div>

        <div class="menu-buttons">
            <button id="start-game-btn" class="menu-btn primary">CRÉER UNE PARTIE EN LIGNE 🌐</button>
            <button id="open-rules-btn" class="menu-btn secondary">RÈGLES DU JEU 📜</button>
        </div>
    </div>

    <div id="game-container" style="display: none;">
        <div class="header-inline">
            <h2>SÔNGHO PRO <span id="online-role-badge" style="font-size:0.8rem; background:#6c757d; padding:2px 8px; border-radius:10px; color:#fff;">Mode spectateur</span></h2>
            <div style="display: flex; gap: 10px;">
                <button id="pause-game-btn">Pause ⏸️</button>
                <button id="quit-game-btn">Quitter 🚪</button>
            </div>
        </div>
        
        <div id="status-panel">
            <div class="status-item">
                Statut : <span id="game-status" class="badge progress-badge">En cours</span>
            </div>
            <div class="status-item">
                Tour : <span id="tour-count">1</span>
            </div>
            <div class="status-item">
                🟢 J1 : <span id="p1-status">Déconnecté</span> | 🔵 J2 : <span id="p2-status">Déconnecté</span>
            </div>
            <div id="turn-indicator">Initialisation réseau...</div>
        </div>

        <div id="share-box" style="background: #fff; border: 1px solid #ccbba3; padding: 10px; border-radius: 8px; margin-bottom: 15px; display: none; text-align: left;">
            <p style="margin: 0 0 5px 0; font-size: 0.85rem; font-weight: bold; color: #5c3a21;">🔗 Invitez votre ami à jouer en lui envoyant ce lien :</p>
            <div style="display: flex; gap: 5px;">
                <input type="text" id="share-link-input" readonly style="flex: 1; padding: 6px; font-size: 0.8rem; border-radius: 4px; border: 1px solid #ccc;">
                <button id="copy-link-btn" style="width: auto; margin: 0; padding: 6px 12px; background: #2196F3; font-size: 0.8rem;">Copier 📋</button>
            </div>
        </div>
        
        <div id="timer-container">
            <div id="timer-text">⏳ Temps restant : <span id="timer-counter">15</span>s</div>
            <div id="timer-bar-bg">
                <div id="timer-bar-fill"></div>
            </div>
        </div>
        
        <div id="notification"></div>

        <div id="board">
            <div class="row row-j2">
                <div class="hole" data-index="13"></div>
                <div class="hole" data-index="12"></div>
                <div class="hole" data-index="11"></div>
                <div class="hole" data-index="10"></div>
                <div class="hole" data-index="9"></div>
                <div class="hole" data-index="8"></div>
                <div class="hole" data-index="7"></div>
            </div>

            <div class="row row-j1">
                <div class="hole" data-index="0"></div>
                <div class="hole" data-index="1"></div>
                <div class="hole" data-index="2"></div>
                <div class="hole" data-index="3"></div>
                <div class="hole" data-index="4"></div>
                <div class="hole" data-index="5"></div>
                <div class="hole" data-index="6"></div>
            </div>
        </div>

        <div id="scores">
            <div class="score-box J2">
                <h3>Joueur 2 (Haut) <span id="j2-you-tag"></span></h3>
                <p><span id="score-j2">0</span> graines</p>
            </div>
            <div class="score-box J1">
                <h3>Joueur 1 (Bas) <span id="j1-you-tag"></span></h3>
                <p><span id="score-j1">0</span> graines</p>
            </div>
        </div>

        <div id="log-container">
            <h3>Historique de la partie</h3>
            <div id="game-logs"></div>
        </div>
        
        <button id="reset-btn" style="display:none;">Réinitialiser le plateau</button>
    </div>

    <div id="rules-modal" class="modal-overlay">
        <div class="modal-content rules-content">
            <h2>📜 Règles & Principes du Sôngho Réseau</h2>
            <div class="rules-body">
                <h3>⚡ LE MODE DISTANCE</h3>
                <p style="color: #1565c0; font-weight: bold; background: #e3f2fd; padding: 8px; border-radius: 4px;">Le jeu se synchronise en temps réel à chaque seconde. Si c'est votre tour, vos clics affectent immédiatement le tableau de votre adversaire à l'autre bout du réseau !</p>
                <h3>1. Le But du Jeu</h3>
                <p>Capturer le maximum de graines possible. La partie se termine dès qu'un joueur obtient la majorité absolue (plus de 35 graines).</p>
                <h3>2. Le Semis (Distribution)</h3>
                <p>À votre tour, choisissez un trou de votre camp contenant des graines. Elles sont redistribuées une à une dans le sens antihoraire.</p>
                <h3>3. La Capture & Famine</h3>
                <p>Les captures s'effectuent uniquement dans le camp adverse si le trou atteint compte 2, 3 ou 4 graines après semis. Il est strictement interdit d'affamer délibérément l'adversaire.</p>
            </div>
            <button id="close-rules-btn">Fermer 👍</button>
        </div>
    </div>

    <div id="victory-modal" class="modal-overlay">
        <div class="modal-content">
            <h2 id="winner-name">🏆 VICTOIRE !</h2>
            <div class="stats-list">
                <p>⏱️ Tours joués : <span id="stat-tours">0</span></p>
                <p>💎 Score du vainqueur : <span id="stat-score">0</span> graines</p>
                <p>⚡ Record de capture : <span id="stat-record">0</span> pions</p>
            </div>
            <button id="revanch-btn">RECOMMENCER UNE PARTIE 🔄</button>
        </div>
    </div>

    <script src="script.js"></script>

    <script src="ia.js"></script>
</body>
</html>
