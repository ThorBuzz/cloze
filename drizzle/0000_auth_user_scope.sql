CREATE TABLE IF NOT EXISTS sources (
	id TEXT PRIMARY KEY NOT NULL,
	title TEXT NOT NULL,
	raw_text TEXT NOT NULL,
	created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS cards (
	id TEXT PRIMARY KEY NOT NULL,
	source_id TEXT NOT NULL,
	text TEXT NOT NULL,
	extra TEXT NOT NULL,
	paper TEXT NOT NULL CHECK (paper IN ('P1', 'P2')),
	discipline TEXT NOT NULL,
	tags TEXT NOT NULL,
	source_quote TEXT NOT NULL,
	needs_verification INTEGER NOT NULL,
	verification_reason TEXT,
	status TEXT NOT NULL,
	lint_flags TEXT NOT NULL,
	created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS gold_examples (
	id TEXT PRIMARY KEY NOT NULL,
	input_snippet TEXT NOT NULL,
	card_text TEXT NOT NULL,
	card_extra TEXT NOT NULL,
	note TEXT NOT NULL,
	created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS rule_sets (
	id TEXT PRIMARY KEY NOT NULL,
	name TEXT NOT NULL,
	content TEXT NOT NULL,
	is_active INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS user (
	id TEXT PRIMARY KEY NOT NULL,
	name TEXT NOT NULL,
	email TEXT NOT NULL,
	email_verified INTEGER DEFAULT false NOT NULL,
	image TEXT,
	created_at INTEGER NOT NULL,
	updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS user_email_unique ON user (email);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS session (
	id TEXT PRIMARY KEY NOT NULL,
	expires_at INTEGER NOT NULL,
	token TEXT NOT NULL,
	created_at INTEGER NOT NULL,
	updated_at INTEGER NOT NULL,
	ip_address TEXT,
	user_agent TEXT,
	user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS session_token_unique ON session (token);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS session_user_id_idx ON session (user_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS account (
	id TEXT PRIMARY KEY NOT NULL,
	account_id TEXT NOT NULL,
	provider_id TEXT NOT NULL,
	user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
	access_token TEXT,
	refresh_token TEXT,
	id_token TEXT,
	access_token_expires_at INTEGER,
	refresh_token_expires_at INTEGER,
	scope TEXT,
	password TEXT,
	created_at INTEGER NOT NULL,
	updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS account_user_id_idx ON account (user_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS verification (
	id TEXT PRIMARY KEY NOT NULL,
	identifier TEXT NOT NULL,
	value TEXT NOT NULL,
	expires_at INTEGER NOT NULL,
	created_at INTEGER NOT NULL,
	updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON verification (identifier);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS user_settings (
	user_id TEXT PRIMARY KEY NOT NULL REFERENCES user(id) ON DELETE CASCADE,
	deck_name TEXT NOT NULL,
	model TEXT NOT NULL,
	reduce_animations INTEGER DEFAULT false NOT NULL,
	privacy_banner_dismissed INTEGER DEFAULT false NOT NULL,
	onboarding_complete INTEGER DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE sources ADD COLUMN user_id TEXT REFERENCES user(id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE cards ADD COLUMN user_id TEXT REFERENCES user(id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE gold_examples ADD COLUMN user_id TEXT REFERENCES user(id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE rule_sets ADD COLUMN user_id TEXT REFERENCES user(id) ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sources_user_id_idx ON sources (user_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cards_user_id_idx ON cards (user_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS gold_examples_user_id_idx ON gold_examples (user_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS rule_sets_user_id_idx ON rule_sets (user_id);