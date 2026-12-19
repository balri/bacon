import { describe, it, expect, beforeEach } from "vitest";
import Cookies from "js-cookie";

import {
	setCookieData,
	getCookieData,
	getTodayDateString,
	getYesterdayDateString,
	COOKIE_NAME,
	getPlayerHistoryFromCookie,
	getPlayerProfileCookie,
	PLAYER_PROFILE_COOKIE_NAME,
	restorePlayerHistory,
	setPlayerProfileCookie,
} from "../cookie";

describe("cookie utils", () => {
	beforeEach(() => {
		Cookies.remove("bacon_game");
		Cookies.remove(PLAYER_PROFILE_COOKIE_NAME);
	});

	it("sets and gets cookie data for today", () => {
		const today = getTodayDateString();
		setCookieData({ completed: true, degrees: 3 });
		const data = getCookieData(today);
		expect(data).not.toBeNull();
		expect(data?.completed).toBe(true);
		expect(data?.degrees).toBe(3);
		expect(data?.streak).toBe(1);
	});

	it("increments streak if yesterday was completed", () => {
		const today = getTodayDateString();
		const yesterday = getYesterdayDateString();
		Cookies.set(
			COOKIE_NAME,
			JSON.stringify({
				[yesterday]: { completed: true, degrees: 2, streak: 1 },
			}),
			{ expires: 30 },
		);
		setCookieData({ completed: true, degrees: 3 });
		const data = getCookieData(today);
		expect(data?.streak).toBe(2);
	});

	it("resets streak if yesterday was not completed", () => {
		const today = getTodayDateString();
		const yesterday = getYesterdayDateString();
		Cookies.set(
			COOKIE_NAME,
			JSON.stringify({
				[yesterday]: { completed: false, degrees: 2, streak: 1 },
			}),
			{ expires: 30 },
		);
		setCookieData({ completed: true, degrees: 3 });
		const data = getCookieData(today);
		expect(data?.streak).toBe(1);
	});

	it("increments numSolved from highest value if yesterday is missing", () => {
		const today = getTodayDateString();
		const twoDaysAgo = (() => {
			const d = new Date(today);
			d.setDate(d.getDate() - 2);
			return d.toISOString().slice(0, 10);
		})();
		Cookies.set(
			COOKIE_NAME,
			JSON.stringify({
				[twoDaysAgo]: {
					completed: true,
					degrees: 2,
					streak: 3,
					numSolved: 5,
				},
			}),
			{ expires: 30 },
		);
		setCookieData({ completed: true, degrees: 1 });
		const data = getCookieData(today);
		expect(data?.numSolved).toBe(6);
	});

	it("gets longestStreak from highest value if yesterday is missing", () => {
		const today = getTodayDateString();
		const twoDaysAgo = (() => {
			const d = new Date(today);
			d.setDate(d.getDate() - 2);
			return d.toISOString().slice(0, 10);
		})();
		Cookies.set(
			COOKIE_NAME,
			JSON.stringify({
				[twoDaysAgo]: {
					completed: true,
					degrees: 2,
					streak: 3,
					longestStreak: 5,
				},
			}),
			{ expires: 30 },
		);
		setCookieData({ completed: true, degrees: 1 });
		const data = getCookieData(today);
		expect(data?.longestStreak).toBe(5);
	});

	it("stores the display name and player ID in the profile cookie", () => {
		setPlayerProfileCookie({
			id: "f22bb48d-19d1-45f1-8c11-791d7e416d82",
			displayName: "Bacon Fan",
		});

		expect(getPlayerProfileCookie()).toEqual({
			id: "f22bb48d-19d1-45f1-8c11-791d7e416d82",
			displayName: "Bacon Fan",
		});
	});

	it("exports daily stats without the actor and movie stack", () => {
		const today = getTodayDateString();
		setCookieData({
			actorId: 123,
			completed: true,
			degrees: 2,
			stack: [
				{
					type: "actor",
					data: { id: 123, name: "Test Actor" },
				},
			],
		});

		expect(getPlayerHistoryFromCookie()[today]).toEqual({
			actorId: 123,
			completed: true,
			degrees: 2,
			longestStreak: 1,
			numSolved: 1,
			streak: 1,
		});
	});

	it("restores dated stats while preserving a local stack when requested", () => {
		const today = getTodayDateString();
		const stack = [
			{ type: "actor" as const, data: { id: 123, name: "Test Actor" } },
		];
		setCookieData({
			actorId: 123,
			completed: true,
			degrees: 2,
			stack,
		});

		restorePlayerHistory(
			{
				[today]: {
					actorId: 123,
					completed: true,
					degrees: 2,
					numSolved: 8,
					longestStreak: 4,
					streak: 3,
				},
			},
			true,
		);

		expect(getCookieData(today)).toMatchObject({
			numSolved: 8,
			longestStreak: 4,
			streak: 3,
			stack,
		});
	});
});
