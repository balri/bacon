import Cookies from "js-cookie";

import type { PlayerHistory, PlayerProfile } from "../../shared/player";

import type { Actor, Movie } from "./types";

export const COOKIE_NAME = "bacon_game";
export const PLAYER_PROFILE_COOKIE_NAME = "bacon_player_profile";
const PLAYER_ID_PATTERN =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type CookieData = {
	completed: boolean;
	actorId?: number | null;
	degrees?: number;
	numSolved?: number | null;
	longestStreak?: number | null;
	streak?: number | null;
	stack?: Array<{ type: "actor" | "movie"; data: Actor | Movie }>;
};

export function getPlayerProfileCookie(): PlayerProfile | null {
	const cookie = Cookies.get(PLAYER_PROFILE_COOKIE_NAME);
	if (!cookie) {
		return null;
	}
	try {
		const profile: unknown = JSON.parse(cookie);
		if (
			typeof profile === "object" &&
			profile !== null &&
			"id" in profile &&
			"displayName" in profile &&
			typeof profile.id === "string" &&
			PLAYER_ID_PATTERN.test(profile.id) &&
			typeof profile.displayName === "string" &&
			profile.displayName.trim().length > 0
		) {
			return {
				id: profile.id,
				displayName: profile.displayName,
			};
		}
	} catch {
		Cookies.remove(PLAYER_PROFILE_COOKIE_NAME);
	}
	return null;
}

export function setPlayerProfileCookie(profile: PlayerProfile): void {
	Cookies.set(PLAYER_PROFILE_COOKIE_NAME, JSON.stringify(profile), {
		expires: 365,
		sameSite: "Lax",
		secure:
			typeof window !== "undefined" &&
			window.location.protocol === "https:",
	});
}

export function getTodayDateString() {
	return new Date().toLocaleDateString("en-CA", {
		timeZone: "Australia/Brisbane",
	});
}

export function getYesterdayDateString() {
	const today = getTodayDateString();
	const todayDate = new Date(today);
	const yesterdayDate = new Date(todayDate);
	yesterdayDate.setDate(yesterdayDate.getDate() - 1);
	return yesterdayDate.toISOString().slice(0, 10);
}

export function getCookieData(dateStr: string): CookieData | null {
	const data = getAllCookieData();
	if (data[dateStr]) {
		return data[dateStr];
	}
	return null;
}

export function getAllCookieData(): { [key: string]: CookieData } {
	const cookie = Cookies.get(COOKIE_NAME);
	if (cookie) {
		try {
			const data: { [key: string]: CookieData } = JSON.parse(cookie);
			for (const key in data) {
				data[key].stack = minifyStack(data[key].stack);
			}
			Cookies.set(COOKIE_NAME, JSON.stringify(data), {
				expires: 365 * 30,
			});
			return data;
		} catch {
			return {};
		}
	}
	return {};
}

export function getPlayerHistoryFromCookie(): PlayerHistory {
	const allData = getAllCookieData();
	const history: PlayerHistory = {};
	for (const [date, data] of Object.entries(allData)) {
		if (typeof data.completed !== "boolean") {
			continue;
		}
		history[date] = {
			completed: data.completed,
			actorId: data.actorId ?? null,
			degrees: data.degrees ?? 0,
			numSolved: data.numSolved ?? 0,
			longestStreak: data.longestStreak ?? 0,
			streak: data.streak ?? 0,
		};
	}
	return history;
}

export function restorePlayerHistory(
	history: PlayerHistory,
	preserveLocalStack = false,
): void {
	const localData = preserveLocalStack ? getAllCookieData() : {};
	const today = Date.parse(`${getTodayDateString()}T00:00:00.000Z`);
	const dates = Object.keys(history).sort();
	const latestDate = dates[dates.length - 1];
	const restoredDates = dates.filter((date) => {
		const dataDate = Date.parse(`${date}T00:00:00.000Z`);
		const daysAgo = (today - dataDate) / 86400000;
		return daysAgo >= 0 && daysAgo <= 2;
	});
	if (latestDate && !restoredDates.includes(latestDate)) {
		restoredDates.push(latestDate);
	}

	const restored: Record<string, CookieData> = {};
	for (const date of restoredDates) {
		const stats = history[date];
		if (!stats) {
			continue;
		}
		const localEntry = localData[date];
		restored[date] = {
			...stats,
			...(localEntry?.stack ? { stack: localEntry.stack } : {}),
		};
	}
	Cookies.set(COOKIE_NAME, JSON.stringify(restored), {
		expires: 365 * 30,
	});
}

function minifyStack(stack: CookieData["stack"]): CookieData["stack"] {
	return stack?.map((item) => ({
		type: item.type,
		data:
			item.type === "actor"
				? {
						id: (item.data as Actor).id,
						name: (item.data as Actor).name,
					}
				: {
						id: (item.data as Movie).id,
						title: (item.data as Movie).title,
					},
	}));
}

export function setCookieData(data: CookieData): CookieData {
	const allData = getAllCookieData();
	const today = getTodayDateString();
	const yesterday = getYesterdayDateString();
	const yesterdayData = allData[yesterday] || null;
	let streak = 0;
	if (yesterdayData && yesterdayData.completed) {
		streak = yesterdayData.streak || 0;
	}

	let numSolved = 0;
	let longestStreak = 0;
	for (const key in allData) {
		const entry = allData[key];
		if (entry.numSolved && entry.numSolved > numSolved) {
			numSolved = entry.numSolved;
		}
		if (entry.longestStreak && entry.longestStreak > longestStreak) {
			longestStreak = entry.longestStreak;
		}
	}

	if (numSolved === 0) {
		numSolved = streak;
	}

	if (data.completed) {
		streak += 1;
		numSolved += 1;
	}

	if (streak > longestStreak) {
		longestStreak = streak;
	}

	allData[today] = {
		...data,
		stack: minifyStack(data.stack),
		streak,
		longestStreak,
		numSolved,
	};

	const todayDate = new Date(today);
	const dateKeys = Object.keys(allData);

	for (const key of dateKeys) {
		const dataDate = new Date(key);
		const diffTime = todayDate.getTime() - dataDate.getTime();
		const diffDays = diffTime / (1000 * 60 * 60 * 24);
		if (diffDays > 2) {
			delete allData[key];
		}
	}

	Cookies.set(COOKIE_NAME, JSON.stringify(allData), { expires: 365 * 30 });

	return allData[today];
}
