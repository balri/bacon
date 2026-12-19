import type {
	PlayerData,
	PlayerHistory,
	PlayerProfile,
} from "../shared/player";

import type { Actor, Movie } from "./utils/types";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";

type CreatedPlayer = PlayerData & { recoveryCode: string };

function getErrorMessage(body: unknown, fallback: string): string {
	if (
		typeof body === "object" &&
		body !== null &&
		"error" in body &&
		typeof body.error === "string"
	) {
		return body.error;
	}
	return fallback;
}

function playerRequest<T>(
	path: string,
	method: "POST",
	body: unknown,
): Promise<T> {
	return fetch(`${BASE_URL}${path}`, {
		method,
		credentials: "same-origin",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	}).then(async (response) => {
		if (!response.ok) {
			const errorBody: unknown = await response.json();
			throw new Error(
				getErrorMessage(
					errorBody,
					`Player request failed (${response.status}).`,
				),
			);
		}
		return response.json() as Promise<T>;
	});
}

export async function getDailyActor(): Promise<Actor | null> {
	const res = await fetch(`${BASE_URL}/daily-actor`);
	if (!res.ok) {
		return null;
	}
	return res.json();
}

export async function getPlayer(): Promise<PlayerData | null> {
	const response = await fetch(`${BASE_URL}/player`, {
		credentials: "same-origin",
	});
	if (response.status === 401) {
		return null;
	}
	if (!response.ok) {
		const errorBody: unknown = await response.json();
		throw new Error(
			getErrorMessage(
				errorBody,
				`Unable to load player profile (${response.status}).`,
			),
		);
	}
	return response.json();
}

export function createPlayer(
	displayName: string,
	history: PlayerHistory,
): Promise<CreatedPlayer> {
	return playerRequest("/player", "POST", { displayName, history });
}

export function recoverPlayer(recoveryCode: string): Promise<PlayerData> {
	return playerRequest("/player/recover", "POST", { recoveryCode });
}

export function savePlayerHistory(
	history: PlayerHistory,
): Promise<{ history: PlayerHistory }> {
	return playerRequest("/player/history", "POST", { history });
}

export type { PlayerProfile };

export async function getMoviesForActor(
	actorId: number,
): Promise<Movie[] | null> {
	const res = await fetch(`${BASE_URL}/movies/${actorId}`);
	if (!res.ok) {
		return null;
	}
	return res.json();
}

export async function getActorsForMovie(
	movieId: number,
): Promise<Actor[] | null> {
	const res = await fetch(`${BASE_URL}/actors/${movieId}`);
	if (!res.ok) {
		return null;
	}
	return res.json();
}
