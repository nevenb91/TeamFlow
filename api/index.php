<?php
declare(strict_types=1);

const DEMO_EMAIL = 'demo@nevenbubnjar.dev';
const DEMO_PASSWORD = 'TeamFlowDemo2026!';

$configFile = __DIR__ . '/config.php';
if (!is_file($configFile)) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Missing api/config.php. Follow the IONOS setup instructions.']);
    exit;
}
$config = require $configFile;
$basePath = rtrim((string)($config['base_path'] ?? '/teamflow'), '/');
$secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_name('teamflow_session');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => $basePath !== '' ? $basePath : '/',
    'secure' => $secure,
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function sendJson(mixed $data, int $status = 200): never {
    http_response_code($status);
    if ($status !== 204) echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $message, int $status = 400): never { sendJson(['error' => $message], $status); }
function inputJson(): array {
    $decoded = json_decode(file_get_contents('php://input') ?: '', true);
    return is_array($decoded) ? $decoded : [];
}
function makeId(): string {
    $hex = bin2hex(random_bytes(16));
    return substr($hex, 0, 8) . '-' . substr($hex, 8, 4) . '-4' . substr($hex, 13, 3) . '-a' . substr($hex, 17, 3) . '-' . substr($hex, 20, 12);
}
function db(): PDO {
    global $config;
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;
    $host = (string)($config['db_host'] ?? '');
    $name = (string)($config['db_name'] ?? '');
    $user = (string)($config['db_user'] ?? '');
    $password = (string)($config['db_password'] ?? '');
    if ($host === '' || $name === '' || $user === '' || $password === '' || str_starts_with($host, 'YOUR_')) {
        fail('Complete api/config.php with your IONOS database details.', 503);
    }
    $pdo = new PDO("mysql:host={$host};dbname={$name};charset=utf8mb4", $user, $password, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec("SET time_zone = '+00:00'");
    return $pdo;
}
function currentUser(PDO $pdo): ?array {
    if (empty($_SESSION['user_id'])) return null;
    $stmt = $pdo->prepare('SELECT id, name, email FROM users WHERE id = ?');
    $stmt->execute([$_SESSION['user_id']]);
    return $stmt->fetch() ?: null;
}
function needUser(PDO $pdo): array {
    $user = currentUser($pdo);
    if (!$user) fail('Please sign in first.', 401);
    return $user;
}
function projectRole(PDO $pdo, string $projectId, string $userId): string {
    $stmt = $pdo->prepare('SELECT role FROM project_members WHERE project_id = ? AND user_id = ?');
    $stmt->execute([$projectId, $userId]);
    $role = $stmt->fetchColumn();
    if (!$role) fail('Project not found.', 404);
    return (string)$role;
}
function needManager(PDO $pdo, string $projectId, string $userId): string {
    $role = projectRole($pdo, $projectId, $userId);
    if (!in_array($role, ['OWNER', 'ADMIN'], true)) fail('Only the project owner or an administrator can do this.', 403);
    return $role;
}
function ensureMember(PDO $pdo, string $projectId, ?string $userId): void {
    if (!$userId) return;
    $stmt = $pdo->prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?');
    $stmt->execute([$projectId, $userId]);
    if (!$stmt->fetchColumn()) fail('The assigned user is not a member of this project.');
}
function memberRows(PDO $pdo, string $projectId): array {
    $stmt = $pdo->prepare('SELECT pm.id, pm.user_id AS userId, pm.role, u.id AS memberUserId, u.name AS memberName, u.email AS memberEmail FROM project_members pm JOIN users u ON u.id = pm.user_id WHERE pm.project_id = ? ORDER BY pm.role = \'OWNER\' DESC, u.name');
    $stmt->execute([$projectId]);
    return array_map(static fn(array $row): array => [
        'id' => $row['id'], 'userId' => $row['userId'], 'role' => $row['role'],
        'user' => ['id' => $row['memberUserId'], 'name' => $row['memberName'], 'email' => $row['memberEmail']],
    ], $stmt->fetchAll());
}
function taskRows(PDO $pdo, string $projectId): array {
    $stmt = $pdo->prepare("SELECT t.id, t.title, t.description, t.status, t.priority, DATE_FORMAT(t.due_date, '%Y-%m-%dT%H:%i:%s.000Z') AS dueDate, t.position, t.project_id AS projectId, t.assignee_id AS assigneeId, t.creator_id AS creatorId, a.id AS assigneeUserId, a.name AS assigneeName, a.email AS assigneeEmail, c.name AS creatorName, (SELECT COUNT(*) FROM comments cm WHERE cm.task_id = t.id) AS commentCount FROM tasks t LEFT JOIN users a ON a.id = t.assignee_id JOIN users c ON c.id = t.creator_id WHERE t.project_id = ? ORDER BY t.position, t.created_at DESC");
    $stmt->execute([$projectId]);
    return array_map(static function (array $row): array {
        $task = [
            'id' => $row['id'], 'title' => $row['title'], 'description' => $row['description'], 'status' => $row['status'],
            'priority' => $row['priority'], 'dueDate' => $row['dueDate'], 'position' => (int)$row['position'],
            'projectId' => $row['projectId'], 'assigneeId' => $row['assigneeId'], 'creatorId' => $row['creatorId'],
            'creator' => ['id' => $row['creatorId'], 'name' => $row['creatorName']], '_count' => ['comments' => (int)$row['commentCount']],
            'assignee' => null,
        ];
        if ($row['assigneeUserId']) $task['assignee'] = ['id' => $row['assigneeUserId'], 'name' => $row['assigneeName'], 'email' => $row['assigneeEmail']];
        return $task;
    }, $stmt->fetchAll());
}
function projectRows(PDO $pdo, string $userId): array {
    $stmt = $pdo->prepare('SELECT p.id, p.name, p.description, p.color, p.owner_id AS ownerId, p.updated_at FROM projects p JOIN project_members pm ON pm.project_id = p.id WHERE pm.user_id = ? ORDER BY p.updated_at DESC');
    $stmt->execute([$userId]);
    $projects = [];
    foreach ($stmt->fetchAll() as $row) {
        $project = ['id' => $row['id'], 'name' => $row['name'], 'description' => $row['description'], 'color' => $row['color'], 'ownerId' => $row['ownerId'], 'members' => memberRows($pdo, $row['id']), 'tasks' => taskRows($pdo, $row['id'])];
        $project['_count'] = ['tasks' => count($project['tasks'])];
        $projects[] = $project;
    }
    return $projects;
}
function demoProjectSamples(): array {
    return [
        [
            'name' => 'Website Redesign', 'description' => 'Refresh the product website with clearer messaging and a smoother user journey.', 'color' => '#7667F5',
            'tasks' => [
                ['Map the current user journey', 'Review analytics and document the main friction points.', 'DONE', 'HIGH', -3],
                ['Create homepage wireframes', 'Explore a clearer page structure for the core product story.', 'IN_PROGRESS', 'HIGH', 2],
                ['Review visual direction', 'Share the moodboard and collect feedback from the team.', 'REVIEW', 'MEDIUM', 4],
                ['Prepare responsive components', 'Build reusable sections for desktop, tablet, and mobile.', 'TODO', 'MEDIUM', 8],
            ],
        ],
        [
            'name' => 'Customer Portal', 'description' => 'Build a secure self-service portal for customers and support teams.', 'color' => '#4E9DFA',
            'tasks' => [
                ['Define portal permissions', 'Agree which customer roles can view and update account details.', 'DONE', 'URGENT', -1],
                ['Design account overview', 'Show subscriptions, recent activity, and support status.', 'IN_PROGRESS', 'HIGH', 3],
                ['Connect profile API', 'Load and update customer profile details through the API.', 'TODO', 'URGENT', 6],
                ['Add support request history', 'Display past requests with status and response summaries.', 'TODO', 'LOW', 11],
            ],
        ],
        [
            'name' => 'Mobile App Launch', 'description' => 'Coordinate the release checklist, launch content, and post-launch monitoring.', 'color' => '#27B88A',
            'tasks' => [
                ['Finalize launch checklist', 'Confirm owners and dates for every release dependency.', 'DONE', 'MEDIUM', -4],
                ['Prepare app store screenshots', 'Export the approved screenshots for supported device sizes.', 'REVIEW', 'HIGH', 5],
                ['Write release notes', 'Summarize the improvements and fixes included in the release.', 'TODO', 'LOW', 9],
                ['Set up launch monitoring', 'Track crashes, sign-ins, and support requests after release.', 'IN_PROGRESS', 'URGENT', 1],
            ],
        ],
    ];
}
function insertDemoWorkspace(PDO $pdo, array $user): array {
    $samples = demoProjectSamples(); $taskIds = [];
    foreach ($samples as $projectSample) {
        $projectId = makeId();
        $pdo->prepare('INSERT INTO projects (id, name, description, color, owner_id) VALUES (?, ?, ?, ?, ?)')->execute([$projectId, $projectSample['name'], $projectSample['description'], $projectSample['color'], $user['id']]);
        $pdo->prepare('INSERT INTO project_members (id, project_id, user_id, role) VALUES (?, ?, ?, \'OWNER\')')->execute([makeId(), $projectId, $user['id']]);
        foreach ($projectSample['tasks'] as $position => $sampleTask) {
            $taskId = makeId(); $dueDate = gmdate('Y-m-d H:i:s', time() + ($sampleTask[4] * 86400));
            $pdo->prepare('INSERT INTO tasks (id, title, description, status, priority, due_date, position, project_id, assignee_id, creator_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute([$taskId, $sampleTask[0], $sampleTask[1], $sampleTask[2], $sampleTask[3], $dueDate, $position, $projectId, $user['id'], $user['id']]);
            $taskIds[] = $taskId;
        }
    }
    foreach ([
        [$taskIds[1], 'The first draft is ready for review. Please leave feedback on the navigation and page hierarchy.'],
        [$taskIds[6], 'API access is configured in the staging environment. I will share the test account with the team.'],
        [$taskIds[11], 'Monitoring is in place. We will review the launch metrics together tomorrow.'],
    ] as [$taskId, $commentBody]) {
        $pdo->prepare('INSERT INTO comments (id, body, task_id, author_id) VALUES (?, ?, ?, ?)')->execute([makeId(), $commentBody, $taskId, $user['id']]);
    }
    return ['projects' => count($samples), 'tasks' => count($taskIds)];
}
function ensurePublicDemo(PDO $pdo): void {
    $owner = $pdo->prepare('SELECT id FROM users WHERE email <> ? ORDER BY created_at, id LIMIT 1');
    $owner->execute([DEMO_EMAIL]);
    $ownerId = $owner->fetchColumn();
    if (!$ownerId) return;
    $pdo->beginTransaction();
    try {
        $lockOwner = $pdo->prepare('SELECT id FROM users WHERE id = ? FOR UPDATE');
        $lockOwner->execute([$ownerId]);
        $find = $pdo->prepare('SELECT id, name, email FROM users WHERE email = ?');
        $find->execute([DEMO_EMAIL]); $demoUser = $find->fetch();
        if (!$demoUser) {
            $demoUser = ['id' => makeId(), 'name' => 'TeamFlow Demo', 'email' => DEMO_EMAIL];
            $pdo->prepare('INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)')->execute([$demoUser['id'], $demoUser['name'], $demoUser['email'], password_hash(DEMO_PASSWORD, PASSWORD_DEFAULT)]);
        }
        $membershipCount = $pdo->prepare('SELECT COUNT(*) FROM project_members WHERE user_id = ?');
        $membershipCount->execute([$demoUser['id']]);
        if ((int)$membershipCount->fetchColumn() === 0) insertDemoWorkspace($pdo, $demoUser);
        $pdo->commit();
    } catch (Throwable $error) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $error; }
}
function taskInput(array $data, bool $partial = false): array {
    $out = [];
    if (!$partial || array_key_exists('title', $data)) {
        $title = trim((string)($data['title'] ?? ''));
        if (mb_strlen($title) < 2 || mb_strlen($title) > 160) fail('Task name must be between 2 and 160 characters.');
        $out['title'] = $title;
    }
    foreach (['description' => 3000] as $key => $limit) {
        if (!$partial || array_key_exists($key, $data)) {
            $value = trim((string)($data[$key] ?? ''));
            if (mb_strlen($value) > $limit) fail('Task description is too long.');
            $out[$key] = $value;
        }
    }
    if (!$partial || array_key_exists('status', $data)) {
        $status = (string)($data['status'] ?? 'TODO');
        if (!in_array($status, ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'], true)) fail('Invalid task status.');
        $out['status'] = $status;
    }
    if (!$partial || array_key_exists('priority', $data)) {
        $priority = (string)($data['priority'] ?? 'MEDIUM');
        if (!in_array($priority, ['LOW', 'MEDIUM', 'HIGH', 'URGENT'], true)) fail('Invalid task priority.');
        $out['priority'] = $priority;
    }
    if (!$partial || array_key_exists('dueDate', $data)) {
        $value = $data['dueDate'] ?? null;
        if ($value !== null && $value !== '') {
            try { $out['dueDate'] = (new DateTimeImmutable((string)$value))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s'); }
            catch (Throwable) { fail('Invalid due date.'); }
        } else $out['dueDate'] = null;
    }
    if (!$partial || array_key_exists('assigneeId', $data)) $out['assigneeId'] = !empty($data['assigneeId']) ? (string)$data['assigneeId'] : null;
    return $out;
}

try {
    $pdo = db();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $apiRoot = ($basePath !== '' ? $basePath : '') . '/api';
    $path = '/' . ltrim(substr($requestPath, strlen($apiRoot)), '/');
    $body = inputJson();
    if (in_array($method, ['POST', 'PATCH', 'DELETE'], true) && !in_array($path, ['/auth/login', '/auth/register', '/auth/logout'], true)) {
        $sessionUser = currentUser($pdo);
        if ($sessionUser && $sessionUser['email'] === DEMO_EMAIL) fail('The public demo account is read-only.', 403);
    }

    if ($method === 'GET' && $path === '/health') sendJson(['status' => 'ok', 'name' => 'TeamFlow API']);
    if ($method === 'GET' && $path === '/setup/status') {
        $count = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
        if ($count > 0) ensurePublicDemo($pdo);
        sendJson(['setupRequired' => $count === 0]);
    }

    if ($method === 'POST' && $path === '/auth/register') {
        $attempts = $_SESSION['auth_attempts'] ?? ['count' => 0, 'start' => time()];
        if (time() - $attempts['start'] > 900) $attempts = ['count' => 0, 'start' => time()];
        if ($attempts['count'] >= 20) fail('Too many attempts. Please try again in 15 minutes.', 429);
        $_SESSION['auth_attempts'] = ['count' => $attempts['count'] + 1, 'start' => $attempts['start']];
        $name = trim((string)($body['name'] ?? ''));
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $password = (string)($body['password'] ?? '');
        if (mb_strlen($name) < 2 || mb_strlen($name) > 80 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 8 || strlen($password) > 100) fail('Check your name, email, and password (at least 8 characters).');
        $userCount = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
        if ($userCount === 0) {
            $setupKey = (string)($config['setup_key'] ?? '');
            if ($email !== 'admin@nevenbubnjar.dev' || $setupKey === '' || str_starts_with($setupKey, 'REPLACE_') || !hash_equals($setupKey, (string)($body['setupKey'] ?? ''))) {
                fail('For the first account, use admin@nevenbubnjar.dev and the private setup key from api/config.php.', 403);
            }
        }
        $stmt = $pdo->prepare('INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)');
        try { $stmt->execute([makeId(), $name, $email, password_hash($password, PASSWORD_DEFAULT)]); }
        catch (PDOException $error) { if ($error->getCode() === '23000') fail('An account with this email address already exists.', 409); throw $error; }
        $userId = (string)$pdo->lastInsertId();
        $find = $pdo->prepare('SELECT id, name, email FROM users WHERE email = ?'); $find->execute([$email]);
        $user = $find->fetch();
        session_regenerate_id(true); $_SESSION['user_id'] = $user['id']; unset($_SESSION['auth_attempts']);
        sendJson(['user' => $user], 201);
    }
    if ($method === 'POST' && $path === '/auth/login') {
        $attempts = $_SESSION['auth_attempts'] ?? ['count' => 0, 'start' => time()];
        if (time() - $attempts['start'] > 900) $attempts = ['count' => 0, 'start' => time()];
        if ($attempts['count'] >= 20) fail('Too many attempts. Please try again in 15 minutes.', 429);
        $email = strtolower(trim((string)($body['email'] ?? ''))); $password = (string)($body['password'] ?? '');
        $stmt = $pdo->prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?'); $stmt->execute([$email]); $record = $stmt->fetch();
        if (!$record || !password_verify($password, $record['password_hash'])) {
            $_SESSION['auth_attempts'] = ['count' => $attempts['count'] + 1, 'start' => $attempts['start']];
            fail('Incorrect email or password.', 401);
        }
        session_regenerate_id(true); $_SESSION['user_id'] = $record['id']; unset($_SESSION['auth_attempts']);
        sendJson(['user' => ['id' => $record['id'], 'name' => $record['name'], 'email' => $record['email']]]);
    }
    if ($method === 'POST' && $path === '/auth/logout') { $_SESSION = []; session_destroy(); sendJson(null, 204); }
    if ($method === 'GET' && $path === '/auth/me') sendJson(['user' => needUser($pdo)]);

    if ($method === 'GET' && $path === '/dashboard') {
        $user = needUser($pdo); $projects = projectRows($pdo, $user['id']); $tasks = [];
        foreach ($projects as $project) $tasks = array_merge($tasks, $project['tasks']);
        $active = count(array_filter($tasks, static fn($task) => $task['status'] !== 'DONE'));
        $done = count(array_filter($tasks, static fn($task) => $task['status'] === 'DONE'));
        $overdue = count(array_filter($tasks, static fn($task) => $task['dueDate'] && strtotime($task['dueDate']) < time() && $task['status'] !== 'DONE'));
        sendJson(['projects' => $projects, 'stats' => ['projects' => count($projects), 'activeTasks' => $active, 'completedTasks' => $done, 'overdueTasks' => $overdue]]);
    }

    if ($method === 'POST' && $path === '/demo/seed') {
        $user = needUser($pdo);
        $membershipCount = $pdo->prepare('SELECT COUNT(*) FROM project_members WHERE user_id = ?');
        $membershipCount->execute([$user['id']]);
        if ((int)$membershipCount->fetchColumn() > 0) fail('Sample data can only be added to an empty workspace.', 409);
        $pdo->beginTransaction();
        try { $counts = insertDemoWorkspace($pdo, $user); $pdo->commit(); }
        catch (Throwable $error) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $error; }
        sendJson(['message' => 'Sample workspace added'] + $counts);
    }

    if ($method === 'GET' && $path === '/projects') sendJson(['projects' => projectRows($pdo, needUser($pdo)['id'])]);
    if ($method === 'POST' && $path === '/projects') {
        $user = needUser($pdo); $name = trim((string)($body['name'] ?? '')); $description = trim((string)($body['description'] ?? '')); $color = (string)($body['color'] ?? '#7667F5');
        if (mb_strlen($name) < 2 || mb_strlen($name) > 100 || mb_strlen($description) > 1000 || !preg_match('/^#[0-9a-fA-F]{6}$/', $color)) fail('Invalid project details.');
        $projectId = makeId(); $pdo->beginTransaction();
        $pdo->prepare('INSERT INTO projects (id, name, description, color, owner_id) VALUES (?, ?, ?, ?, ?)')->execute([$projectId, $name, $description, $color, $user['id']]);
        $pdo->prepare('INSERT INTO project_members (id, project_id, user_id, role) VALUES (?, ?, ?, \'OWNER\')')->execute([makeId(), $projectId, $user['id']]);
        $pdo->commit();
        $stmt = $pdo->prepare('SELECT id, name, description, color, owner_id AS ownerId FROM projects WHERE id = ?'); $stmt->execute([$projectId]); $project = $stmt->fetch();
        $project['members'] = memberRows($pdo, $projectId); $project['tasks'] = [];
        sendJson(['project' => $project], 201);
    }
    if (preg_match('#^/projects/([a-f0-9-]+)$#i', $path, $match)) {
        $projectId = $match[1]; $user = needUser($pdo); $role = projectRole($pdo, $projectId, $user['id']);
        if ($method === 'GET') {
            $stmt = $pdo->prepare('SELECT id, name, description, color, owner_id AS ownerId FROM projects WHERE id = ?'); $stmt->execute([$projectId]); $project = $stmt->fetch();
            if (!$project) fail('Project not found.', 404);
            $project['members'] = memberRows($pdo, $projectId); $project['tasks'] = taskRows($pdo, $projectId);
            sendJson(['project' => $project, 'role' => $role]);
        }
        if ($method === 'PATCH') {
            needManager($pdo, $projectId, $user['id']); $set = []; $values = [];
            foreach (['name' => 100, 'description' => 1000] as $key => $limit) if (array_key_exists($key, $body)) { $value = trim((string)$body[$key]); if ($key === 'name' && (mb_strlen($value) < 2 || mb_strlen($value) > $limit)) fail('Invalid project name.'); if ($key === 'description' && mb_strlen($value) > $limit) fail('Project description is too long.'); $set[] = "`{$key}` = ?"; $values[] = $value; }
            if (array_key_exists('color', $body)) { if (!preg_match('/^#[0-9a-fA-F]{6}$/', (string)$body['color'])) fail('Invalid project color.'); $set[] = '`color` = ?'; $values[] = $body['color']; }
            if ($set) { $values[] = $projectId; $pdo->prepare('UPDATE projects SET ' . implode(', ', $set) . ', updated_at = UTC_TIMESTAMP() WHERE id = ?')->execute($values); }
            sendJson(['project' => ['id' => $projectId]]);
        }
        if ($method === 'DELETE') {
            if ($role !== 'OWNER') fail('Only the project owner can delete this project.', 403);
            $pdo->prepare('DELETE FROM projects WHERE id = ?')->execute([$projectId]); sendJson(null, 204);
        }
    }

    if (preg_match('#^/projects/([a-f0-9-]+)/members$#i', $path, $match) && $method === 'POST') {
        $user = needUser($pdo); needManager($pdo, $match[1], $user['id']);
        $email = strtolower(trim((string)($body['email'] ?? ''))); $role = (string)($body['role'] ?? 'MEMBER');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || !in_array($role, ['ADMIN', 'MEMBER'], true)) fail('Invalid email or role.');
        $find = $pdo->prepare('SELECT id, name, email FROM users WHERE email = ?'); $find->execute([$email]); $member = $find->fetch();
        if (!$member) fail('User not found. They must register for TeamFlow first.', 404);
        $id = makeId();
        try { $pdo->prepare('INSERT INTO project_members (id, project_id, user_id, role) VALUES (?, ?, ?, ?)')->execute([$id, $match[1], $member['id'], $role]); }
        catch (PDOException $error) { if ($error->getCode() === '23000') fail('This user is already a project member.', 409); throw $error; }
        sendJson(['member' => ['id' => $id, 'userId' => $member['id'], 'role' => $role, 'user' => $member]], 201);
    }
    if (preg_match('#^/projects/([a-f0-9-]+)/members/([a-f0-9-]+)$#i', $path, $match)) {
        $projectId = $match[1]; $targetId = $match[2]; $user = needUser($pdo); $actorRole = needManager($pdo, $projectId, $user['id']);
        $find = $pdo->prepare('SELECT id, role FROM project_members WHERE project_id = ? AND user_id = ?'); $find->execute([$projectId, $targetId]); $membership = $find->fetch();
        if (!$membership || $membership['role'] === 'OWNER') fail('Member not found or is the project owner.', 404);
        if ($method === 'PATCH') {
            $newRole = (string)($body['role'] ?? '');
            if (!in_array($newRole, ['ADMIN', 'MEMBER'], true)) fail('Invalid role.');
            if ($actorRole === 'ADMIN' && $membership['role'] === 'ADMIN') fail('An administrator cannot change another administrator’s role.', 403);
            $pdo->prepare('UPDATE project_members SET role = ? WHERE id = ?')->execute([$newRole, $membership['id']]);
            $stmt = $pdo->prepare('SELECT id, name, email FROM users WHERE id = ?'); $stmt->execute([$targetId]);
            sendJson(['member' => ['id' => $membership['id'], 'userId' => $targetId, 'role' => $newRole, 'user' => $stmt->fetch()]]);
        }
        if ($method === 'DELETE') {
            if ($actorRole === 'ADMIN' && $membership['role'] === 'ADMIN') fail('An administrator cannot remove another administrator.', 403);
            $pdo->prepare('UPDATE tasks SET assignee_id = NULL WHERE project_id = ? AND assignee_id = ?')->execute([$projectId, $targetId]);
            $pdo->prepare('DELETE FROM project_members WHERE id = ?')->execute([$membership['id']]); sendJson(null, 204);
        }
    }

    if (preg_match('#^/projects/([a-f0-9-]+)/tasks$#i', $path, $match)) {
        $projectId = $match[1]; $user = needUser($pdo); projectRole($pdo, $projectId, $user['id']);
        if ($method === 'GET') sendJson(['tasks' => taskRows($pdo, $projectId)]);
        if ($method === 'POST') {
            $task = taskInput($body); ensureMember($pdo, $projectId, $task['assigneeId']); $id = makeId();
            $stmt = $pdo->prepare('INSERT INTO tasks (id, title, description, status, priority, due_date, project_id, assignee_id, creator_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
            $stmt->execute([$id, $task['title'], $task['description'], $task['status'], $task['priority'], $task['dueDate'], $projectId, $task['assigneeId'], $user['id']]);
            $pdo->prepare('UPDATE projects SET updated_at = UTC_TIMESTAMP() WHERE id = ?')->execute([$projectId]);
            sendJson(['task' => taskRows($pdo, $projectId)[0]], 201);
        }
    }
    if (preg_match('#^/tasks/([a-f0-9-]+)$#i', $path, $match)) {
        $taskId = $match[1]; $user = needUser($pdo); $find = $pdo->prepare('SELECT id, project_id AS projectId, creator_id AS creatorId FROM tasks WHERE id = ?'); $find->execute([$taskId]); $task = $find->fetch();
        if (!$task) fail('Task not found.', 404); $role = projectRole($pdo, $task['projectId'], $user['id']);
        if ($method === 'PATCH') {
            $values = taskInput($body, true); if (array_key_exists('assigneeId', $values)) ensureMember($pdo, $task['projectId'], $values['assigneeId']);
            $map = ['title' => 'title', 'description' => 'description', 'status' => 'status', 'priority' => 'priority', 'dueDate' => 'due_date', 'assigneeId' => 'assignee_id'];
            $set = []; $params = [];
            foreach ($values as $key => $value) { $set[] = '`' . $map[$key] . '` = ?'; $params[] = $value; }
            if ($set) { $params[] = $taskId; $pdo->prepare('UPDATE tasks SET ' . implode(', ', $set) . ', updated_at = UTC_TIMESTAMP() WHERE id = ?')->execute($params); }
            $pdo->prepare('UPDATE projects SET updated_at = UTC_TIMESTAMP() WHERE id = ?')->execute([$task['projectId']]);
            $tasks = taskRows($pdo, $task['projectId']); foreach ($tasks as $row) if ($row['id'] === $taskId) sendJson(['task' => $row]);
        }
        if ($method === 'DELETE') {
            if ($task['creatorId'] !== $user['id'] && $role === 'MEMBER') fail('Only the task creator or a project manager can delete this task.', 403);
            $pdo->prepare('DELETE FROM tasks WHERE id = ?')->execute([$taskId]); sendJson(null, 204);
        }
    }
    if (preg_match('#^/tasks/([a-f0-9-]+)/comments$#i', $path, $match)) {
        $taskId = $match[1]; $user = needUser($pdo); $find = $pdo->prepare('SELECT project_id FROM tasks WHERE id = ?'); $find->execute([$taskId]); $projectId = $find->fetchColumn();
        if (!$projectId) fail('Task not found.', 404); projectRole($pdo, (string)$projectId, $user['id']);
        if ($method === 'GET') {
            $stmt = $pdo->prepare('SELECT cm.id, cm.body, DATE_FORMAT(cm.created_at, \'%Y-%m-%dT%H:%i:%s.000Z\') AS createdAt, u.id AS authorId, u.name AS authorName FROM comments cm JOIN users u ON u.id = cm.author_id WHERE cm.task_id = ? ORDER BY cm.created_at'); $stmt->execute([$taskId]);
            $comments = array_map(static fn($row) => ['id' => $row['id'], 'body' => $row['body'], 'createdAt' => $row['createdAt'], 'author' => ['id' => $row['authorId'], 'name' => $row['authorName']]], $stmt->fetchAll());
            sendJson(['comments' => $comments]);
        }
        if ($method === 'POST') {
            $text = trim((string)($body['body'] ?? '')); if ($text === '' || mb_strlen($text) > 2000) fail('Comment must be 2,000 characters or fewer.');
            $id = makeId(); $pdo->prepare('INSERT INTO comments (id, body, task_id, author_id) VALUES (?, ?, ?, ?)')->execute([$id, $text, $taskId, $user['id']]);
            sendJson(['comment' => ['id' => $id, 'body' => $text, 'createdAt' => gmdate('Y-m-d\TH:i:s.000\Z'), 'author' => ['id' => $user['id'], 'name' => $user['name']]]], 201);
        }
    }
    if (preg_match('#^/comments/([a-f0-9-]+)$#i', $path, $match) && $method === 'DELETE') {
        $user = needUser($pdo); $stmt = $pdo->prepare('SELECT cm.author_id AS authorId, t.project_id AS projectId FROM comments cm JOIN tasks t ON t.id = cm.task_id WHERE cm.id = ?'); $stmt->execute([$match[1]]); $comment = $stmt->fetch();
        if (!$comment) fail('Comment not found.', 404); $role = projectRole($pdo, $comment['projectId'], $user['id']);
        if ($comment['authorId'] !== $user['id'] && $role === 'MEMBER') fail('Only the comment author or a project manager can delete this comment.', 403);
        $pdo->prepare('DELETE FROM comments WHERE id = ?')->execute([$match[1]]); sendJson(null, 204);
    }
    fail('API route not found.', 404);
} catch (Throwable $error) {
    error_log((string)$error);
    fail('A server error occurred.', 500);
}
