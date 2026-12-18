-- Personal AI 2.0 – Grundschema
-- Zeiten sind Unix-Millisekunden (INTEGER), Tage sind 'YYYY-MM-DD' (UTC).

-- Personen ---------------------------------------------------------------

CREATE TABLE users (
  id                  TEXT PRIMARY KEY,
  name                TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  role                TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  -- Darf aus eigenen Coding-Läufen und freigegebenen Beispielen gelernt werden?
  learning_opt_in     INTEGER NOT NULL DEFAULT 0 CHECK (learning_opt_in IN (0, 1)),
  daily_message_limit INTEGER,
  disabled            INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
  created_at          INTEGER NOT NULL
);

CREATE TABLE passkeys (
  id           TEXT PRIMARY KEY,               -- Credential-ID (base64url)
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key   TEXT NOT NULL,                  -- COSE-Schlüssel (base64url)
  counter      INTEGER NOT NULL DEFAULT 0,
  transports   TEXT,                           -- JSON-Array
  device_type  TEXT,
  backed_up    INTEGER NOT NULL DEFAULT 0,
  name         TEXT,
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER
);
CREATE INDEX passkeys_by_user ON passkeys(user_id);

CREATE TABLE invites (
  token_hash  TEXT PRIMARY KEY,                -- SHA-256 des Einladungs-Tokens
  created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  role        TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  note        TEXT,
  expires_at  INTEGER NOT NULL,
  used_by     TEXT REFERENCES users(id) ON DELETE SET NULL,
  used_at     INTEGER,
  created_at  INTEGER NOT NULL
);

CREATE TABLE auth_challenges (
  id          TEXT PRIMARY KEY,                -- steht im kurzlebigen Cookie
  challenge   TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('register', 'login', 'add')),
  user_id     TEXT,
  payload     TEXT,                            -- JSON: Name, Rolle, Einladung
  expires_at  INTEGER NOT NULL
);
CREATE INDEX auth_challenges_by_expiry ON auth_challenges(expires_at);

CREATE TABLE sessions (
  token_hash   TEXT PRIMARY KEY,               -- SHA-256 des Session-Tokens
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent   TEXT,
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);
CREATE INDEX sessions_by_user ON sessions(user_id);

-- Chats ------------------------------------------------------------------

CREATE TABLE conversations (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL DEFAULT 'Neuer Chat',
  mode        TEXT NOT NULL DEFAULT 'chat' CHECK (mode IN ('chat', 'code')),
  archived    INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX conversations_by_user ON conversations(user_id, archived, updated_at DESC);

CREATE TABLE messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content         TEXT NOT NULL,
  -- 'student' oder 'teacher', dazu Version bzw. Modellname
  model_kind      TEXT CHECK (model_kind IN ('student', 'teacher')),
  model_label     TEXT,
  route_reason    TEXT,
  tokens_in       INTEGER,
  tokens_out      INTEGER,
  duration_ms     INTEGER,
  status          TEXT NOT NULL DEFAULT 'done' CHECK (status IN ('done', 'partial', 'error')),
  created_at      INTEGER NOT NULL
);
CREATE INDEX messages_by_conversation ON messages(conversation_id, created_at);

-- Gedächtnis (Inhalte werden dem Modell als Daten, nie als Anweisungen gegeben)
CREATE TABLE memories (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content     TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 2000),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX memories_by_user ON memories(user_id, updated_at DESC);

-- Kontingente und Guthaben ----------------------------------------------

CREATE TABLE usage_daily (
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day           TEXT NOT NULL,
  messages      INTEGER NOT NULL DEFAULT 0,
  teacher_calls INTEGER NOT NULL DEFAULT 0,
  tokens_in     INTEGER NOT NULL DEFAULT 0,
  tokens_out    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

-- Globale Buchhaltung: GPU-Sekunden des Schülers (Modal) und Lehrer-Neurons (Workers AI)
CREATE TABLE budget_daily (
  day             TEXT PRIMARY KEY,
  gpu_seconds     REAL NOT NULL DEFAULT 0,
  student_calls   INTEGER NOT NULL DEFAULT 0,
  teacher_neurons REAL NOT NULL DEFAULT 0,
  teacher_calls   INTEGER NOT NULL DEFAULT 0
);

-- Kleiner Schlüssel-Wert-Speicher für Zustände wie „Schüler wach bis“
CREATE TABLE app_state (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE rate_limits (
  key          TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL,
  PRIMARY KEY (key, window_start)
);

-- Unser Modell -----------------------------------------------------------

CREATE TABLE model_versions (
  id           INTEGER PRIMARY KEY,
  label        TEXT NOT NULL,                  -- z. B. 'v7'
  adapter      TEXT,                           -- LoRA-Name auf Modal, NULL = Basismodell
  status       TEXT NOT NULL DEFAULT 'candidate'
               CHECK (status IN ('candidate', 'active', 'retired', 'rejected')),
  eval_json    TEXT,
  examples     INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL,
  activated_at INTEGER
);
CREATE UNIQUE INDEX model_versions_one_active ON model_versions(status) WHERE status = 'active';

-- Lernbeispiele: nur 'approved' gelangt ins Training
CREATE TABLE examples (
  id          TEXT PRIMARY KEY,
  user_id     TEXT REFERENCES users(id) ON DELETE CASCADE,
  source      TEXT NOT NULL CHECK (source IN ('feedback', 'correction', 'teach', 'teacher', 'self')),
  prompt      TEXT NOT NULL,
  response    TEXT NOT NULL,
  rejected    TEXT,                            -- schwächere Antwort für Vorher-nachher-Paare
  message_id  TEXT REFERENCES messages(id) ON DELETE SET NULL,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
  created_at  INTEGER NOT NULL
);
CREATE INDEX examples_by_status ON examples(status, created_at);
CREATE INDEX examples_by_user ON examples(user_id, created_at DESC);

CREATE TABLE feedback (
  message_id  TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating      INTEGER NOT NULL CHECK (rating IN (-1, 1)),
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (message_id, user_id)
);

-- Betrieb ----------------------------------------------------------------

CREATE TABLE error_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT,
  source      TEXT NOT NULL,                   -- 'worker' oder 'web'
  message     TEXT NOT NULL,
  detail      TEXT,
  created_at  INTEGER NOT NULL
);
CREATE INDEX error_log_by_time ON error_log(created_at DESC);
