import React, { useState, useEffect } from "react";

import type { PlayerProfile } from "../shared/player";

import {
	createPlayer,
	getDailyActor,
	getPlayer,
	recoverPlayer,
	savePlayerHistory,
} from "./api";
import ActorView from "./actors/ActorView";
import Loading from "./utils/Loading";
import "./index.css";
import MovieView from "./movies/MovieView";
import Breadcrumbs from "./utils/Breadcrumbs";
import EndMessage from "./utils/EndMessage";
import IntroMessage from "./utils/IntroMessage";
import SuccessMessage from "./utils/SuccessMessage";
import {
	getTodayDateString,
	getCookieData,
	setCookieData,
	getPlayerHistoryFromCookie,
	getPlayerProfileCookie,
	restorePlayerHistory,
	setPlayerProfileCookie,
} from "./utils/cookie";
import FailureMessage from "./utils/FailureMessage";
import {
	KEVIN_BACON_ID,
	SIX_DEGREES,
	type Actor,
	type Movie,
} from "./utils/types";

function isActor(item: {
	type: string;
	data: any;
}): item is { type: "actor"; data: Actor } {
	return item.type === "actor";
}

function App() {
	const today = getTodayDateString();

	const [showIntro, setShowIntro] = useState(false);
	const [initializing, setInitializing] = useState(true);
	const [stack, setStack] = useState<
		Array<{ type: "actor" | "movie"; data: Actor | Movie }>
	>([]);
	const [loading, setLoading] = useState(true);
	const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(
		null,
	);
	const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
	const [onboardingError, setOnboardingError] = useState<string | null>(null);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [historySaveError, setHistorySaveError] = useState<string | null>(
		null,
	);
	const [gameNumber, setGameNumber] = useState<number | null>(null);
	const [endMessage, setEndMessage] = useState<null | {
		type: string;
		node: React.ReactNode;
	}>(null);

	useEffect(() => {
		void initializePlayer();
	}, [today]);

	async function initializePlayer() {
		try {
			const player = await getPlayer();
			if (!player) {
				setShowIntro(true);
				return;
			}

			const localProfile = getPlayerProfileCookie();
			setPlayerProfileCookie(player.profile);
			setPlayerProfile(player.profile);
			if (localProfile?.id === player.profile.id) {
				try {
					const synced = await savePlayerHistory(
						getPlayerHistoryFromCookie(),
					);
					restorePlayerHistory(synced.history, true);
					setHistorySaveError(null);
				} catch {
					setHistorySaveError(
						"Your stats are saved in this browser but could not be synced. They will retry next time you open the game.",
					);
				}
			} else {
				restorePlayerHistory(player.history);
			}
			setShowIntro(false);
			await loadCurrentGame();
		} catch (error) {
			setOnboardingError(
				error instanceof Error
					? error.message
					: "Could not load your player profile.",
			);
			setShowIntro(true);
		} finally {
			setInitializing(false);
			setLoading(false);
		}
	}

	async function loadCurrentGame() {
		setLoading(true);
		const data = getCookieData(today);
		const actor = await getDailyActor();
		if (!actor) {
			setLoading(false);
			return;
		}
		setGameNumber(actor.game_number ?? null);
		if (!data?.actorId || actor.id !== data.actorId) {
			setStack([{ type: "actor", data: actor }]);
			setEndMessage(null);
			setLoading(false);
			return;
		}

		setStack(data.stack ?? [{ type: "actor", data: actor }]);
		if (data.completed) {
			setEndMessage({
				type: "success",
				node: (
					<SuccessMessage
						firstActor={actor}
						degrees={data.degrees || 0}
						numSolved={data.numSolved || 1}
						longestStreak={data.longestStreak || 1}
						streak={data.streak || 1}
					/>
				),
			});
		} else {
			setEndMessage({
				type: "failure",
				node: <FailureMessage firstActor={actor} />,
			});
		}
		setLoading(false);
	}

	async function handleCreatePlayer(displayName: string) {
		setIsSubmitting(true);
		setOnboardingError(null);
		setHistorySaveError(null);
		try {
			const player = await createPlayer(
				displayName,
				getPlayerHistoryFromCookie(),
			);
			setPlayerProfileCookie(player.profile);
			setPlayerProfile(player.profile);
			restorePlayerHistory(player.history, true);
			setRecoveryCode(player.recoveryCode);
		} catch (error) {
			setOnboardingError(
				error instanceof Error
					? error.message
					: "Could not create your player profile.",
			);
		} finally {
			setIsSubmitting(false);
		}
	}

	async function handleRecoverPlayer(code: string) {
		setIsSubmitting(true);
		setOnboardingError(null);
		setHistorySaveError(null);
		try {
			const localProfile = getPlayerProfileCookie();
			const player = await recoverPlayer(code);
			setPlayerProfileCookie(player.profile);
			setPlayerProfile(player.profile);
			if (localProfile?.id === player.profile.id) {
				try {
					const synced = await savePlayerHistory(
						getPlayerHistoryFromCookie(),
					);
					restorePlayerHistory(synced.history, true);
					setHistorySaveError(null);
				} catch {
					setHistorySaveError(
						"Your stats are saved in this browser but could not be synced. They will retry next time you open the game.",
					);
				}
			} else {
				restorePlayerHistory(player.history);
			}
			setShowIntro(false);
			await loadCurrentGame();
		} catch (error) {
			setOnboardingError(
				error instanceof Error
					? error.message
					: "Could not restore your player stats.",
			);
		} finally {
			setIsSubmitting(false);
		}
	}

	function handleStart() {
		setRecoveryCode(null);
		setShowIntro(false);
		void loadCurrentGame();
	}

	function handleMovieClick(movie: Movie) {
		if (gameEnded) return;
		setStack((prev) => [...prev, { type: "movie", data: movie }]);
	}

	function handleActorClick(actor: Actor) {
		if (gameEnded) return;
		setStack((prev) => [...prev, { type: "actor", data: actor }]);
	}

	function handleBack() {
		setStack((prev) => prev.slice(0, -1));
		setEndMessage(null);
	}

	const actorsInStack = stack.filter(isActor);

	const lastActor = actorsInStack[actorsInStack.length - 1];
	const reachedSixActors = actorsInStack.length > SIX_DEGREES;
	const isKevinBacon = lastActor && lastActor.data.id === KEVIN_BACON_ID;
	const gameEnded = reachedSixActors || isKevinBacon || !!endMessage;

	function handleGameEnd(type: string) {
		const firstActor = actorsInStack[0].data || null;
		const actorId = firstActor?.id || null;
		const cookieData = setCookieData({
			actorId: actorId,
			completed: type === "success",
			degrees: actorsInStack.length - 1,
			stack: stack,
		});
		if (playerProfile) {
			void savePlayerHistory(getPlayerHistoryFromCookie())
				.then(({ history }) => {
					restorePlayerHistory(history, true);
					setHistorySaveError(null);
				})
				.catch(() => {
					setHistorySaveError(
						"Your stats are saved in this browser but could not be synced. They will retry next time you open the game.",
					);
				});
		}
		if (type === "success") {
			setEndMessage({
				type,
				node: (
					<SuccessMessage
						firstActor={firstActor}
						degrees={actorsInStack.length - 1 || 0}
						numSolved={cookieData.numSolved || 1}
						longestStreak={cookieData.longestStreak || 1}
						streak={cookieData.streak || 1}
					/>
				),
			});
		} else {
			setEndMessage({
				type,
				node: <FailureMessage firstActor={firstActor} />,
			});
		}
	}

	const handleBreadcrumbClick = (index: number) => {
		setStack((prev) => prev.slice(0, index + 1));
		setEndMessage(null);
	};

	const current = stack[stack.length - 1];

	if (initializing) {
		return (
			<div className="app-container">
				<h1 className="main-title">🎬 Mmmm, Bacon 🥓</h1>
				<Loading />
			</div>
		);
	}

	if (showIntro) {
		return (
			<IntroMessage
				onCreatePlayer={handleCreatePlayer}
				onRecoverPlayer={handleRecoverPlayer}
				onStart={handleStart}
				recoveryCode={recoveryCode}
				error={onboardingError}
				isSubmitting={isSubmitting}
			/>
		);
	}

	if (loading) {
		return (
			<div className="app-container">
				<h1 className="main-title">🎬 Mmmm, Bacon 🥓</h1>
				{gameNumber != null && (
					<p className="game-number">
						Game #{gameNumber} ·{" "}
						{new Date(today + "T00:00:00").toLocaleDateString(
							"en-AU",
							{ day: "numeric", month: "long", year: "numeric" },
						)}
					</p>
				)}
				<Loading />
			</div>
		);
	}

	if (endMessage) {
		return (
			<>
				{historySaveError && (
					<p className="error-message" role="alert">
						{historySaveError}
					</p>
				)}
				<EndMessage
					endMessage={endMessage.node}
					stack={stack}
					gameNumber={gameNumber}
				/>
			</>
		);
	}

	return (
		<div className="app-container">
			<h1 className="main-title">🎬 Mmmm, Bacon 🥓</h1>
			{historySaveError && (
				<p className="error-message" role="alert">
					{historySaveError}
				</p>
			)}
			{playerProfile && (
				<p className="player-name">
					Stats saved for {playerProfile.displayName}
				</p>
			)}
			{gameNumber != null && (
				<p className="game-number">
					Game #{gameNumber} ·{" "}
					{new Date(today + "T00:00:00").toLocaleDateString("en-AU", {
						day: "numeric",
						month: "long",
						year: "numeric",
					})}
				</p>
			)}
			<div className="top-bar">
				{stack.length > 1 && !gameEnded && (
					<button className="back-btn" onClick={handleBack}>
						← Back
					</button>
				)}
			</div>
			<Breadcrumbs
				stack={stack}
				onBreadcrumbClick={handleBreadcrumbClick}
				gameEnded={gameEnded}
			/>
			{current ? (
				current.type === "actor" ? (
					<ActorView
						actor={current.data as Actor}
						onMovieClick={handleMovieClick}
						stack={stack}
						onGameEnd={handleGameEnd}
					/>
				) : (
					<MovieView
						movie={current.data as Movie}
						onActorClick={handleActorClick}
						stack={stack}
					/>
				)
			) : (
				<div className="error-message">
					❌ An error occurred. Please try again later.
				</div>
			)}
		</div>
	);
}

export default App;
