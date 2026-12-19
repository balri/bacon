import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import Cookies from "js-cookie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { COOKIE_NAME, PLAYER_PROFILE_COOKIE_NAME } from "../utils/cookie";

vi.mock("../api", async () => {
	const actual = await vi.importActual<object>("../api");
	return {
		...actual,
		getDailyActor: vi.fn().mockResolvedValue({
			id: 1,
			name: "Tom Hanks",
			profile_path: "",
			character: "Forrest Gump",
		}),
		getPlayer: vi.fn().mockResolvedValue(null),
		createPlayer: vi
			.fn()
			.mockImplementation(async (displayName, history) => ({
				profile: {
					id: "f22bb48d-19d1-45f1-8c11-791d7e416d82",
					displayName,
				},
				recoveryCode: "A".repeat(32),
				history,
			})),
		recoverPlayer: vi.fn(),
		savePlayerHistory: vi
			.fn()
			.mockImplementation(async (history) => ({ history })),
		getActorsForMovie: vi.fn().mockResolvedValue([
			{
				id: 1,
				name: "Tom Hanks",
				profile_path: "",
				character: "Forrest Gump",
			},
			{
				id: 2,
				name: "Robin Wright",
				profile_path: "",
				character: "Jenny Curran",
			},
		]),
		getMoviesForActor: vi.fn().mockResolvedValue([
			{
				id: 1,
				title: "Big",
				poster_path: "",
				release_date: "1988-06-03",
			},
			{
				id: 2,
				title: "Forrest Gump",
				poster_path: "",
				release_date: "1994-07-06",
			},
		]),
	};
});

async function createPlayerAndBegin() {
	await screen.findByLabelText("Your name");
	fireEvent.change(screen.getByLabelText("Your name"), {
		target: { value: "Test Player" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Create profile" }));
	await screen.findByRole("heading", { name: "Save your recovery code" });
	fireEvent.click(
		screen.getByRole("button", { name: "I've saved it — Begin" }),
	);
}

describe("App", () => {
	beforeEach(() => {
		Cookies.remove(COOKIE_NAME);
		Cookies.remove(PLAYER_PROFILE_COOKIE_NAME);
	});

	afterEach(() => vi.restoreAllMocks());

	it("shows intro and begins game on begin", async () => {
		render(<App />);
		expect(screen.getByText("🎬 Mmmm, Bacon 🥓")).toBeInTheDocument();
		await createPlayerAndBegin();
		await waitFor(() =>
			expect(screen.getByText("Tom Hanks")).toBeInTheDocument(),
		);
	});

	it("keeps the game available when syncing existing local stats fails", async () => {
		const api = await import("../api");
		const cookie = await import("../utils/cookie");
		const profile = {
			id: "f22bb48d-19d1-45f1-8c11-791d7e416d82",
			displayName: "Saved Player",
		};
		cookie.setPlayerProfileCookie(profile);
		vi.mocked(api.getPlayer).mockResolvedValueOnce({
			profile,
			history: {},
		});
		vi.mocked(api.savePlayerHistory).mockRejectedValueOnce(
			new Error("temporary network failure"),
		);

		render(<App />);

		await screen.findByText("Tom Hanks");
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Your stats are saved in this browser but could not be synced.",
		);
	});

	it("restores dated stats after entering a recovery code", async () => {
		const api = await import("../api");
		const cookie = await import("../utils/cookie");
		const today = cookie.getTodayDateString();
		vi.mocked(api.recoverPlayer).mockResolvedValueOnce({
			profile: {
				id: "f22bb48d-19d1-45f1-8c11-791d7e416d82",
				displayName: "Saved Player",
			},
			history: {
				[today]: {
					actorId: 1,
					completed: true,
					degrees: 2,
					numSolved: 8,
					longestStreak: 4,
					streak: 3,
				},
			},
		});

		render(<App />);
		const recoveryInput = await screen.findByLabelText(
			"Already have a recovery code?",
		);
		fireEvent.change(recoveryInput, {
			target: { value: "A".repeat(32) },
		});
		fireEvent.click(screen.getByRole("button", { name: "Restore stats" }));

		await screen.findByText("Congratulations!");
		expect(cookie.getPlayerProfileCookie()).toEqual({
			id: "f22bb48d-19d1-45f1-8c11-791d7e416d82",
			displayName: "Saved Player",
		});
		expect(cookie.getCookieData(today)).toMatchObject({
			numSolved: 8,
			longestStreak: 4,
			streak: 3,
		});
		expect(cookie.getCookieData(today)?.stack).toBeUndefined();
	});

	it("shows loading spinner when loading", async () => {
		render(<App />);
		await createPlayerAndBegin();
		expect(screen.getByText(/loading/i)).toBeInTheDocument();
		await waitFor(() => screen.getByText("Tom Hanks"));
	});

	it("can go from actor to movie to actor", async () => {
		render(<App />);
		await createPlayerAndBegin();
		await screen.findByText("Forrest Gump");
		fireEvent.click(screen.getByText("Forrest Gump"));
		await screen.findByText("Robin Wright");
		fireEvent.click(screen.getByText("Robin Wright"));
		await screen.findByText("Big");
	});

	it("shows failure message for returning user who has not completed today's puzzle", async () => {
		const cookie = await import("../utils/cookie");
		vi.spyOn(cookie, "getAllCookieData").mockReturnValue({
			"2026-04-11": { actorId: 1, completed: false, stack: [] },
		});
		vi.spyOn(cookie, "getCookieData").mockReturnValue({
			actorId: 1,
			completed: false,
			stack: [],
		});
		vi.spyOn(cookie, "getTodayDateString").mockReturnValue("2026-04-11");

		render(<App />);
		await createPlayerAndBegin();
		await screen.findByText(/No Connection Found/i);
	});

	it("starts a new game if today's saved game belongs to a different actor", async () => {
		const cookie = await import("../utils/cookie");
		vi.spyOn(cookie, "getAllCookieData").mockReturnValue({
			"2026-04-11": { actorId: 999, completed: true, stack: [] },
		});
		vi.spyOn(cookie, "getCookieData").mockReturnValue({
			actorId: 999,
			completed: true,
			stack: [],
		});
		vi.spyOn(cookie, "getTodayDateString").mockReturnValue("2026-04-11");

		render(<App />);
		await createPlayerAndBegin();

		await screen.findByText("Select a movie:");
		expect(screen.getByText("Tom Hanks")).toBeInTheDocument();
		expect(screen.queryByText(/Loading/i)).not.toBeInTheDocument();
		expect(screen.queryByText(/congratulations/i)).not.toBeInTheDocument();
	});

	it("saves stack to cookie when Kevin Bacon is reached", async () => {
		const cookie = await import("../utils/cookie");
		const setCookieDataSpy = vi
			.spyOn(cookie, "setCookieData")
			.mockReturnValue({
				completed: true,
				actorId: 1,
				degrees: 1,
				numSolved: 1,
				longestStreak: 1,
				streak: 1,
				stack: [],
			});

		const api = await import("../api");
		vi.spyOn(api, "getActorsForMovie").mockResolvedValueOnce([
			{
				id: 4724,
				name: "Kevin Bacon",
				profile_path: "",
				character: "Himself",
			},
		]);

		render(<App />);
		await createPlayerAndBegin();
		await screen.findByText("Big");
		fireEvent.click(screen.getByText("Big"));
		await screen.findByText("Kevin Bacon");
		fireEvent.click(screen.getByText("Kevin Bacon"));
		await screen.findByText(/congratulations/i);

		expect(setCookieDataSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				stack: [
					expect.objectContaining({
						type: "actor",
						data: expect.objectContaining({ id: 1 }),
					}),
					expect.objectContaining({
						type: "movie",
						data: expect.objectContaining({ id: 1 }),
					}),
					expect.objectContaining({
						type: "actor",
						data: expect.objectContaining({ id: 4724 }),
					}),
				],
			}),
		);
	});

	it("restores stack from cookie for a previously completed game", async () => {
		const cookie = await import("../utils/cookie");
		const savedStack = [
			{
				type: "actor" as const,
				data: {
					id: 1,
					name: "Tom Hanks",
					profile_path: "",
					character: "Forrest Gump",
				},
			},
			{
				type: "movie" as const,
				data: {
					id: 1,
					title: "Big",
					poster_path: "",
					release_date: "1988-06-03",
				},
			},
			{
				type: "actor" as const,
				data: {
					id: 4724,
					name: "Kevin Bacon",
					profile_path: "",
					character: "Himself",
				},
			},
		];

		vi.spyOn(cookie, "getAllCookieData").mockReturnValue({
			"2026-04-11": { actorId: 1, completed: true, stack: savedStack },
		});
		vi.spyOn(cookie, "getCookieData").mockReturnValue({
			actorId: 1,
			completed: true,
			degrees: 1,
			numSolved: 1,
			longestStreak: 1,
			streak: 1,
			stack: savedStack,
		});
		vi.spyOn(cookie, "getTodayDateString").mockReturnValue("2026-04-11");

		render(<App />);
		await createPlayerAndBegin();
		await screen.findByText(/congratulations/i);

		fireEvent.click(screen.getByText("Steps"));
		const breadcrumbList = screen.getByRole("list");
		expect(breadcrumbList).toHaveTextContent("Tom Hanks");
		expect(breadcrumbList).toHaveTextContent("Big");
		expect(breadcrumbList).toHaveTextContent("Kevin Bacon");
	});

	it("shows end message when a movie with Kevin Bacon is clicked", async () => {
		const api = await import("../api");
		vi.spyOn(api, "getActorsForMovie").mockResolvedValueOnce([
			{
				id: 4724,
				name: "Kevin Bacon",
				profile_path: "",
				character: "Himself",
			},
		]);

		render(<App />);
		await createPlayerAndBegin();
		await screen.findByText("Forrest Gump");
		fireEvent.click(screen.getByText("Big"));
		await screen.findByText(/success|congratulations|kevin bacon/i);
	});
});
