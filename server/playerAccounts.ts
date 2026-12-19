import { createHash, randomBytes, randomUUID } from "node:crypto";

import type { VercelRequest, VercelResponse } from "@vercel/node";

import type { PlayerHistory, PlayerProfile } from "../shared/player.js";

import { getDatabase } from "./database.js";

const SESSION_COOKIE_NAME = "bacon_player_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
const RECOVERY_CODE_PATTERN = /^[A-Za-z0-9_-]{32}$/;
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_HISTORY_RECORDS = 1000;

type PlayerSession = {
	profile: PlayerProfile;
	sessionToken: string;
};

function hashToken(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidDate(value: string): boolean {
	if (!DATE_PATTERN.test(value)) {
		return false;
	}
	const parsed = new Date(`${value}T00:00:00.000Z`);
	return (
		!Number.isNaN(parsed.valueOf()) &&
		parsed.toISOString().slice(0, 10) === value
	);
}

function parseNonNegativeInteger(value: unknown): number | null {
	if (
		typeof value !== "number" ||
		!Number.isSafeInteger(value) ||
		value < 0
	) {
		return null;
	}
	return value;
}

export function parsePlayerHistory(value: unknown): PlayerHistory | null {
	if (!isRecord(value) || Object.keys(value).length > MAX_HISTORY_RECORDS) {
		return null;
	}

	const history: PlayerHistory = {};
	for (const [date, entry] of Object.entries(value)) {
		if (!isValidDate(date) || !isRecord(entry)) {
			return null;
		}
		if (typeof entry["completed"] !== "boolean") {
			return null;
		}

		const rawActorId = entry["actorId"];
		const actorId =
			rawActorId === null || rawActorId === undefined
				? null
				: parseNonNegativeInteger(rawActorId);
		if (rawActorId != null && (!actorId || actorId <= 0)) {
			return null;
		}

		const degrees = parseNonNegativeInteger(entry["degrees"] ?? 0);
		const numSolved = parseNonNegativeInteger(entry["numSolved"] ?? 0);
		const longestStreak = parseNonNegativeInteger(
			entry["longestStreak"] ?? 0,
		);
		const streak = parseNonNegativeInteger(entry["streak"] ?? 0);
		if (
			degrees === null ||
			numSolved === null ||
			longestStreak === null ||
			streak === null
		) {
			return null;
		}

		history[date] = {
			completed: entry["completed"],
			actorId,
			degrees,
			numSolved,
			longestStreak,
			streak,
		};
	}
	return history;
}

export function parseRequestBody(
	value: unknown,
): Record<string, unknown> | null {
	let body = value;
	if (typeof body === "string") {
		try {
			body = JSON.parse(body);
		} catch {
			return null;
		}
	}
	return isRecord(body) ? body : null;
}

function getSessionToken(request: VercelRequest): string | null {
	const cookieHeader = request.headers.cookie;
	if (typeof cookieHeader !== "string") {
		return null;
	}

	for (const cookie of cookieHeader.split(";")) {
		const separator = cookie.indexOf("=");
		if (separator < 0) {
			continue;
		}
		const name = cookie.slice(0, separator).trim();
		const value = cookie.slice(separator + 1).trim();
		if (name === SESSION_COOKIE_NAME && SESSION_TOKEN_PATTERN.test(value)) {
			return value;
		}
	}
	return null;
}

export function setPlayerSessionCookie(
	response: VercelResponse,
	sessionToken: string,
): void {
	const secure =
		process.env["NODE_ENV"] === "production" ||
		process.env["VERCEL"] === "1"
			? "; Secure"
			: "";
	response.setHeader(
		"Set-Cookie",
		`${SESSION_COOKIE_NAME}=${sessionToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`,
	);
}

function newSessionToken(): string {
	return randomBytes(32).toString("base64url");
}

async function getPlayerHistory(playerId: string): Promise<PlayerHistory> {
	const rows = await getDatabase()`
		SELECT
			to_char(play_date, 'YYYY-MM-DD') AS play_date,
			completed,
			actor_id,
			degrees,
			num_solved,
			longest_streak,
			streak
		FROM player_game_stats
		WHERE player_id = ${playerId}::uuid
		ORDER BY play_date DESC
	`;

	const history: PlayerHistory = {};
	for (const row of rows) {
		const playDate = row["play_date"];
		const actorIdValue = row["actor_id"];
		const actorId = actorIdValue === null ? null : Number(actorIdValue);
		const degrees = Number(row["degrees"]);
		const numSolved = Number(row["num_solved"]);
		const longestStreak = Number(row["longest_streak"]);
		const streak = Number(row["streak"]);
		if (
			typeof playDate !== "string" ||
			!isValidDate(playDate) ||
			typeof row["completed"] !== "boolean" ||
			(actorId !== null &&
				(!Number.isSafeInteger(actorId) || actorId <= 0)) ||
			![degrees, numSolved, longestStreak, streak].every(
				(value) => Number.isSafeInteger(value) && value >= 0,
			)
		) {
			throw new Error(
				"Invalid player statistics record in the database.",
			);
		}
		history[playDate] = {
			completed: row["completed"],
			actorId,
			degrees,
			numSolved,
			longestStreak,
			streak,
		};
	}
	return history;
}

async function saveHistory(
	playerId: string,
	history: PlayerHistory,
): Promise<void> {
	const sql = getDatabase();
	const queries = Object.entries(history).map(
		([date, stats]) => sql`
		INSERT INTO player_game_stats (
			player_id,
			play_date,
			completed,
			actor_id,
			degrees,
			num_solved,
			longest_streak,
			streak
		)
		VALUES (
			${playerId}::uuid,
			${date}::date,
			${stats.completed},
			${stats.actorId},
			${stats.degrees},
			${stats.numSolved},
			${stats.longestStreak},
			${stats.streak}
		)
		ON CONFLICT (player_id, play_date) DO UPDATE SET
			completed = EXCLUDED.completed,
			actor_id = EXCLUDED.actor_id,
			degrees = EXCLUDED.degrees,
			num_solved = EXCLUDED.num_solved,
			longest_streak = EXCLUDED.longest_streak,
			streak = EXCLUDED.streak,
			updated_at = now()
	`,
	);
	if (queries.length > 0) {
		await sql.transaction(queries);
	}
}

export async function createPlayer(
	displayName: string,
	history: PlayerHistory,
): Promise<PlayerSession & { recoveryCode: string }> {
	const playerId = randomUUID();
	const recoveryCode = randomBytes(24).toString("base64url");
	const sessionToken = newSessionToken();
	const sql = getDatabase();
	const insertHistory = Object.entries(history).map(
		([date, stats]) => sql`
		INSERT INTO player_game_stats (
			player_id,
			play_date,
			completed,
			actor_id,
			degrees,
			num_solved,
			longest_streak,
			streak
		)
		VALUES (
			${playerId}::uuid,
			${date}::date,
			${stats.completed},
			${stats.actorId},
			${stats.degrees},
			${stats.numSolved},
			${stats.longestStreak},
			${stats.streak}
		)
	`,
	);
	await sql.transaction([
		sql`
			INSERT INTO player_profiles (
				player_id,
				display_name,
				recovery_code_hash
			)
			VALUES (
				${playerId}::uuid,
				${displayName},
				${hashToken(recoveryCode)}
			)
		`,
		sql`
			INSERT INTO player_sessions (
				session_token_hash,
				player_id,
				expires_at
			)
			VALUES (
				${hashToken(sessionToken)},
				${playerId}::uuid,
				now() + interval '365 days'
			)
		`,
		...insertHistory,
	]);

	return {
		profile: { id: playerId, displayName },
		sessionToken,
		recoveryCode,
	};
}

export async function recoverPlayer(
	recoveryCode: string,
): Promise<(PlayerSession & { history: PlayerHistory }) | null> {
	const sql = getDatabase();
	const rows = await sql`
		SELECT player_id::text AS player_id, display_name
		FROM player_profiles
		WHERE recovery_code_hash = ${hashToken(recoveryCode)}
	`;
	const row = rows[0];
	if (!row) {
		return null;
	}
	const playerId = row["player_id"];
	const displayName = row["display_name"];
	if (typeof playerId !== "string" || typeof displayName !== "string") {
		throw new Error("Invalid player profile in the database.");
	}

	const sessionToken = newSessionToken();
	await sql`
		INSERT INTO player_sessions (
			session_token_hash,
			player_id,
			expires_at
		)
		VALUES (
			${hashToken(sessionToken)},
			${playerId}::uuid,
			now() + interval '365 days'
		)
	`;
	return {
		profile: { id: playerId, displayName },
		sessionToken,
		history: await getPlayerHistory(playerId),
	};
}

export async function getPlayerForRequest(
	request: VercelRequest,
): Promise<PlayerProfile | null> {
	const sessionToken = getSessionToken(request);
	if (!sessionToken) {
		return null;
	}

	const rows = await getDatabase()`
		SELECT profiles.player_id::text AS player_id, profiles.display_name
		FROM player_sessions AS sessions
		JOIN player_profiles AS profiles
			ON profiles.player_id = sessions.player_id
		WHERE sessions.session_token_hash = ${hashToken(sessionToken)}
			AND sessions.expires_at > now()
	`;
	const row = rows[0];
	if (!row) {
		return null;
	}
	const playerId = row["player_id"];
	const displayName = row["display_name"];
	if (typeof playerId !== "string" || typeof displayName !== "string") {
		throw new Error("Invalid player profile in the database.");
	}
	return { id: playerId, displayName };
}

export async function getPlayerStats(playerId: string): Promise<PlayerHistory> {
	return getPlayerHistory(playerId);
}

export async function savePlayerStats(
	playerId: string,
	history: PlayerHistory,
): Promise<PlayerHistory> {
	await saveHistory(playerId, history);
	return getPlayerHistory(playerId);
}

export function validateDisplayName(value: unknown): string | null {
	if (typeof value !== "string") {
		return null;
	}
	const displayName = value.trim();
	return displayName.length >= 1 && displayName.length <= 50
		? displayName
		: null;
}

export function validateRecoveryCode(value: unknown): string | null {
	return typeof value === "string" && RECOVERY_CODE_PATTERN.test(value)
		? value
		: null;
}
