import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	actor: vi.fn(),
	query: vi.fn(),
}));

vi.mock("../database.js", () => ({
	getDatabase: () => mocks.query,
}));

vi.mock("../actorCredits.js", () => ({
	getActor: mocks.actor,
}));

vi.mock("../cache.js", () => ({
	getCache: vi.fn(() => null),
	setCache: vi.fn(),
}));

import {
	getDailyActor,
	isActorInRecentHistory,
	setDailyActor,
} from "../dailyActor.js";
import type { Actor } from "../types.js";

const actor: Actor = {
	id: 123,
	name: "Test Actor",
};

const baconNumber = {
	depth: 2,
	path: [{ actorId: 4724, actorName: "Kevin Bacon" }],
};

describe("daily actor database access", () => {
	beforeEach(() => {
		vi.resetAllMocks();
	});

	it("loads the actor and game metadata by date", async () => {
		mocks.query.mockResolvedValue([
			{ actor_id: 123, bacon_number: 2, game_number: 299 },
		]);
		mocks.actor.mockResolvedValue({ ...actor });

		const result = await getDailyActor("2026-11-14");

		expect(result).toMatchObject({
			id: 123,
			bacon_number: 2,
			game_number: 299,
		});
		expect(mocks.actor).toHaveBeenCalledWith(123);
	});

	it("returns null when the date has no stored actor", async () => {
		mocks.query.mockResolvedValue([]);

		await expect(getDailyActor("2026-11-14")).resolves.toBeNull();
		expect(mocks.actor).not.toHaveBeenCalled();
	});

	it("checks only the latest requested number of games", async () => {
		mocks.query.mockResolvedValue([{ found: true }]);

		await expect(isActorInRecentHistory(123, 90)).resolves.toBe(true);

		expect(mocks.query.mock.calls[0]?.[0].join(" ")).toContain("LIMIT");
		expect(mocks.query.mock.calls[0]?.slice(1)).toContain(90);
	});

	it("upserts an actor for a date without replacing its game number", async () => {
		mocks.query.mockResolvedValue([]);

		await setDailyActor("2026-11-14", actor, baconNumber);

		const [template] = mocks.query.mock.calls[0] ?? [];
		expect(template.join(" ")).toContain("ON CONFLICT (play_date)");
		expect(template.join(" ")).not.toContain("game_number = EXCLUDED");
		expect(mocks.query.mock.calls[0]?.slice(1)).toContain(
			JSON.stringify(baconNumber),
		);
	});
});
