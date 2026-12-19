CREATE TABLE player_profiles (
	player_id uuid PRIMARY KEY,
	display_name text NOT NULL CHECK (
		length(trim(display_name)) BETWEEN 1 AND 50
	),
	recovery_code_hash char(64) NOT NULL UNIQUE,
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE player_sessions (
	session_token_hash char(64) PRIMARY KEY,
	player_id uuid NOT NULL REFERENCES player_profiles (player_id)
		ON DELETE CASCADE,
	created_at timestamptz NOT NULL DEFAULT now(),
	expires_at timestamptz NOT NULL
);

CREATE INDEX player_sessions_expires_at_idx
	ON player_sessions (expires_at);

CREATE TABLE player_game_stats (
	player_id uuid NOT NULL REFERENCES player_profiles (player_id)
		ON DELETE CASCADE,
	play_date date NOT NULL,
	completed boolean NOT NULL,
	actor_id bigint CHECK (actor_id IS NULL OR actor_id > 0),
	degrees integer NOT NULL CHECK (degrees >= 0),
	num_solved integer NOT NULL CHECK (num_solved >= 0),
	longest_streak integer NOT NULL CHECK (longest_streak >= 0),
	streak integer NOT NULL CHECK (streak >= 0),
	updated_at timestamptz NOT NULL DEFAULT now(),
	PRIMARY KEY (player_id, play_date)
);
