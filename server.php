<?php
header('Content-Type: application/json');
header('Cache-Control: no-store, no-cache, must-revalidate');

// Récupération des paramètres
$action = $_GET['action'] ?? '';
$game_id = $_GET['game_id'] ?? '';

if (empty($game_id) || !preg_match('/^[a-zA-Z0-9_-]+$/', $game_id)) {
    echo json_encode(['error' => 'Identifiant de partie invalide ou manquant.']);
    exit;
}

$filepath = '/tmp/game_' . $game_id . '.json';

// --- ACTION 1 : RÉCUPÉRER L'ÉTAT DU JEU ---
if ($action === 'get_state') {
    if (!file_exists($filepath)) {
        echo json_encode(['status' => 'not_found']);
        exit;
    }
    
    $data = json_decode(file_get_contents($filepath), true);
    
    // Système de détection de présence (Heartbeat / Présence de l'adversaire)
    $role = $_GET['role'] ?? '';
    if ($role == '1' || $role == '2') {
        $data['player' . $role . '_last_seen'] = time();
        file_put_contents($filepath, json_encode($data));
    }
    
    // Déterminer si l'adversaire est en ligne (vu il y a moins de 4 secondes)
    $data['p1_online'] = (isset($data['player1_last_seen']) && (time() - $data['player1_last_seen'] < 4));
    $data['p2_online'] = (isset($data['player2_last_seen']) && (time() - $data['player2_last_seen'] < 4));

    echo json_encode($data);
    exit;
}

// --- ACTION 2 : CRÉER OU REJOINDRE UNE PARTIE ---
if ($action === 'join_game') {
    $role_requested = $_GET['role'] ?? '';
    
    if (!file_exists($filepath)) {
        // La partie n'existe pas, on l'initialise (Le créateur est Joueur 1 par défaut)
        $initialState = [
            'status' => 'active',
            'board' => array_fill(0, 14, 5),
            'currentPlayer' => 2, // J2 commence par défaut ou selon config
            'scores' => ['1' => 0, '2' => 0],
            'currentTour' => 1,
            'isGameOver' => false,
            'maxCaptureRecord' => 0,
            'isPaused' => false,
            'logs' => ['🟢 Partie multijoueur créée. En attente de l\'adversaire...'],
            'quantumDuration' => 15,
            'last_move_timestamp' => time(),
            'last_move_by' => 0,
            'player1_last_seen' => ($role_requested == '1') ? time() : 0,
            'player2_last_seen' => ($role_requested == '2') ? time() : 0
        ];
        file_put_contents($filepath, json_encode($initialState));
        echo json_encode(['success' => true, 'assigned_role' => $role_requested]);
        exit;
    } else {
        // La partie existe, on lit l'état
        $data = json_decode(file_get_contents($filepath), true);
        echo json_encode(['success' => true, 'assigned_role' => $role_requested]);
        exit;
    }
}

// --- ACTION 3 : ENREGISTRER UN COUP OU METTRE EN PAUSE (SYNCHRONISATION GLOBALE) ---
if ($action === 'sync_write') {
    if (!file_exists($filepath)) {
        echo json_encode(['error' => 'Partie introuvable']);
        exit;
    }

    // Récupération des données brutes envoyées par AJAX
    $input = json_decode(file_get_contents('php://input'), true);
    if (!$input) {
        echo json_encode(['error' => 'Données reçues invalides']);
        exit;
    }

    $serverData = json_decode(file_get_contents($filepath), true);
    
    // On met à jour l'état de la partie sur le serveur avec ce que l'acteur légitime a envoyé
    $serverData['board'] = $input['board'];
    $serverData['currentPlayer'] = $input['currentPlayer'];
    $serverData['scores'] = $input['scores'];
    $serverData['currentTour'] = $input['currentTour'];
    $serverData['isGameOver'] = $input['isGameOver'];
    $serverData['logs'] = $input['logs'];
    $serverData['maxCaptureRecord'] = $input['maxCaptureRecord'];
    $serverData['isPaused'] = $input['isPaused'];
    $serverData['quantumDuration'] = $input['quantumDuration'];
    $serverData['last_move_timestamp'] = time();
    $serverData['last_move_by'] = $input['last_move_by'] ?? 0;

    file_put_contents($filepath, json_encode($serverData));
    echo json_encode(['success' => true]);
    exit;
}

echo json_encode(['error' => 'Action inconnue']);