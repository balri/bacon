import type { VercelResponse } from "@vercel/node";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
	createPlayer,
	parsePlayerHistory,
	recoverPlayer,
	setPlayerSessionCookie,
	validateDisplayName,
	validateRecoveryCode,
} from "../playerAccounts.js";

const mocks = vi.hoisted(() => ({
	query: vi.fn(),
	transaction: vi.fn(),
}));

vi.mock("../database.js", () => ({
	getDatabase: () =>
		Object.assign(mocks.query, { transaction: mocks.transaction }),
}));

describe("player account input", () => {
	beforeEach(() => {
		mocks.query.mockReset();
		mocks.transaction.mockReset().mockResolvedValue([]);
	});

	it("creates a profile with a hashed recovery code and session", async () => {
		const player = await createPlayer("Bacon Fan", {
			"2026-12-19": {
				completed: true,
				actorId: 123,
				degrees: 2,
				numSolved: 8,
				longestStreak: 4,
				streak: 3,
			},
		});

		expect(player.profile.displayName).toBe("Bacon Fan");
		expect(player.recoveryCode).toMatch(/^[A-Za-z0-9_-]{32}$/);
		expect(mocks.transaction.mock.calls[0]?.[0]).toHaveLength(3);
		const profileParameters = mocks.query.mock.calls[1]?.slice(1);
		expect(profileParameters).toContain(player.profile.id);
		expect(profileParameters).toContain("Bacon Fan");
		expect(profileParameters).not.toContain(player.recoveryCode);
		expect(mocks.query.mock.calls[0]?.[0].join(" ")).toContain(
			"player_game_stats",
		);
		expect(mocks.query.mock.calls[0]?.[0].join(" ")).not.toContain("stack");
	});

	it("keeps daily stats but excludes the cookie stack", () => {
		const history = parsePlayerHistory({
			"2026-12-19": {
				completed: true,
				actorId: 123,
				degrees: 2,
				numSolved: 8,
				longestStreak: 4,
				streak: 3,
				stack: [{ type: "actor", data: { id: 123, name: "Actor" } }],
			},
		});

		expect(history).toEqual({
			"2026-12-19": {
				completed: true,
				actorId: 123,
				degrees: 2,
				numSolved: 8,
				longestStreak: 4,
				streak: 3,
			},
		});
	});

	it("rejects invalid dates and negative statistics", () => {
		expect(
			parsePlayerHistory({
				"2026-02-30": {
					completed: false,
					degrees: 1,
				},
			}),
		).toBeNull();
		expect(
			parsePlayerHistory({
				"2026-12-19": {
					completed: false,
					degrees: -1,
				},
			}),
		).toBeNull();
	});

	it("normalizes names and accepts only generated-format recovery codes", () => {
		expect(validateDisplayName("  Bacon Fan  ")).toBe("Bacon Fan");
		expect(validateDisplayName("   ")).toBeNull();
		expect(validateRecoveryCode("A".repeat(32))).toBe("A".repeat(32));
		expect(validateRecoveryCode("short")).toBeNull();
	});

	it("restores a profile and its stats with a new session", async () => {
		mocks.query
			.mockResolvedValueOnce([
				{
					player_id: "f22bb48d-19d1-45f1-8c11-791d7e416d82",
					display_name: "Bacon Fan",
				},
			])
			.mockResolvedValueOnce([])
			.mockResolvedValueOnce([
				{
					play_date: "2026-12-19",
					completed: true,
					actor_id: 123,
					degrees: 2,
					num_solved: 8,
					longest_streak: 4,
					streak: 3,
				},
			]);

		const player = await recoverPlayer("A".repeat(32));

		expect(player).toMatchObject({
			profile: {
				id: "f22bb48d-19d1-45f1-8c11-791d7e416d82",
				displayName: "Bacon Fan",
			},
			history: {
				"2026-12-19": {
					completed: true,
					actorId: 123,
					degrees: 2,
					numSolved: 8,
					longestStreak: 4,
					streak: 3,
				},
			},
		});
		expect(player?.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
	});

	it("sets the player session cookie as HttpOnly and SameSite strict", () => {
		const response = {
			setHeader: vi.fn(),
		} as unknown as VercelResponse;

		setPlayerSessionCookie(response, "A".repeat(43));

		expect(response.setHeader).toHaveBeenCalledWith(
			"Set-Cookie",
			expect.stringContaining(
				"HttpOnly; SameSite=Strict; Path=/; Max-Age=",
			),
		);
	});
});
