import { getActor } from "./actorCredits.js";
import { getCache, setCache } from "./cache.js";
import type { BaconNumberResult } from "./baconNumber.js";
import { getDatabase } from "./database.js";
import type { Actor } from "./types.js";

function parseDailyActorRow(row: Record<string, unknown>, date: string) {
	const actorId = Number(row.actor_id);
	const baconNumber = Number(row.bacon_number);
	const gameNumber = Number(row.game_number);
	if (
		!Number.isSafeInteger(actorId) ||
		actorId <= 0 ||
		!Number.isSafeInteger(baconNumber) ||
		baconNumber < 0 ||
		!Number.isSafeInteger(gameNumber) ||
		gameNumber <= 0
	) {
		throw new Error(`Invalid daily-actor database record for ${date}.`);
	}
	return { actorId, baconNumber, gameNumber };
}

export async function getDailyActor(date: string): Promise<Actor | null> {
	const cached = getCache<Actor>(`daily-actor-${date}`);
	if (cached) {
		return cached;
	}

	const rows = await getDatabase()`
		SELECT actor_id, bacon_number, game_number
		FROM daily_actors
		WHERE play_date = ${date}::date
	`;
	const row = rows[0];
	if (!row) {
		return null;
	}

	const { actorId, baconNumber, gameNumber } = parseDailyActorRow(row, date);
	const actor = await getActor(actorId);
	if (!actor) {
		return null;
	}
	actor.bacon_number = baconNumber;
	actor.game_number = gameNumber;
	setCache(`daily-actor-${date}`, actor, 86400);
	return actor;
}

export async function isActorInRecentHistory(
	actorId: number,
	daysWindow?: number,
): Promise<boolean> {
	const sql = getDatabase();
	const rows =
		daysWindow && daysWindow > 0
			? await sql`
					SELECT EXISTS (
						SELECT 1
						FROM daily_actors
						WHERE actor_id = ${actorId}
							AND game_number IN (
								SELECT game_number
								FROM daily_actors
								ORDER BY game_number DESC
								LIMIT ${daysWindow}
							)
					) AS found
				`
			: await sql`
					SELECT EXISTS (
						SELECT 1
						FROM daily_actors
						WHERE actor_id = ${actorId}
					) AS found
				`;
	return Boolean(rows[0]?.["found"]);
}

export async function setDailyActor(
	date: string,
	actor: Actor,
	baconNumberResult: BaconNumberResult,
): Promise<void> {
	const result = JSON.stringify(baconNumberResult);
	await getDatabase()`
		INSERT INTO daily_actors (
			play_date,
			actor_id,
			bacon_number,
			actor_name,
			created_at,
			result
		)
		VALUES (
			${date}::date,
			${actor.id},
			${baconNumberResult.depth},
			${actor.name},
			now(),
			${result}::jsonb
		)
		ON CONFLICT (play_date) DO UPDATE SET
			actor_id = EXCLUDED.actor_id,
			bacon_number = EXCLUDED.bacon_number,
			actor_name = EXCLUDED.actor_name,
			created_at = EXCLUDED.created_at,
			result = EXCLUDED.result
	`;
}

export function getBrisbaneDate(date = new Date()): string {
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone: "Australia/Brisbane",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(date);
	const part = (type: "year" | "month" | "day") =>
		parts.find((item) => item.type === type)?.value;
	const year = part("year");
	const month = part("month");
	const day = part("day");
	if (!year || !month || !day) {
		throw new Error("Unable to determine the Brisbane calendar date.");
	}
	return `${year}-${month}-${day}`;
}
