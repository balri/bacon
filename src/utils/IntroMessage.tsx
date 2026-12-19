import { useState } from "react";

interface IntroMessageProps {
	onCreatePlayer: (displayName: string) => Promise<void>;
	onRecoverPlayer: (recoveryCode: string) => Promise<void>;
	onStart: () => void;
	recoveryCode: string | null;
	error: string | null;
	isSubmitting: boolean;
}

export default function IntroMessage({
	onCreatePlayer,
	onRecoverPlayer,
	onStart,
	recoveryCode,
	error,
	isSubmitting,
}: IntroMessageProps) {
	const [displayName, setDisplayName] = useState("");
	const [enteredRecoveryCode, setEnteredRecoveryCode] = useState("");
	const [copyMessage, setCopyMessage] = useState("");

	async function handleCopyRecoveryCode() {
		if (!window.navigator.clipboard) {
			setCopyMessage(
				"Copy is unavailable. Select and copy the code above.",
			);
			return;
		}
		try {
			await window.navigator.clipboard.writeText(recoveryCode ?? "");
			setCopyMessage("Recovery code copied.");
		} catch {
			setCopyMessage("Copy failed. Select and copy the code above.");
		}
	}

	return (
		<div className="app-container">
			<h1 className="main-title">🎬 Mmmm, Bacon 🥓</h1>
			<div className="intro-overlay">
				<div className="intro-message">
					<h2>Welcome to Six Degrees of Kevin Bacon!</h2>
					<p>
						Each day, start with a random actor. Select a movie
						they&apos;ve appeared in, then pick another actor from
						that movie, and so on.
						<br />
						Your goal: <b>Reach Kevin Bacon in 6 steps or less!</b>
					</p>
					<p className="player-data-notice">
						Your name and daily stats are saved to restore your
						record. Actor and movie paths are not stored in the
						database.
					</p>
					{recoveryCode ? (
						<div className="player-onboarding">
							<h3>Save your recovery code</h3>
							<p>
								Keep this code somewhere safe. You&apos;ll need
								it to restore your stats if you lose this
								browser&apos;s cookies.
							</p>
							<output className="recovery-code">
								{recoveryCode}
							</output>
							<button
								className="daily-actor-btn"
								type="button"
								onClick={() => void handleCopyRecoveryCode()}
							>
								Copy recovery code
							</button>
							{copyMessage && <p role="status">{copyMessage}</p>}
							<button
								className="daily-actor-btn"
								type="button"
								onClick={onStart}
							>
								I&apos;ve saved it — Begin
							</button>
						</div>
					) : (
						<>
							<form
								className="player-onboarding"
								onSubmit={(event) => {
									event.preventDefault();
									void onCreatePlayer(displayName);
								}}
							>
								<label htmlFor="player-name">Your name</label>
								<input
									autoComplete="nickname"
									id="player-name"
									maxLength={50}
									onChange={(event) =>
										setDisplayName(event.target.value)
									}
									required
									value={displayName}
								/>
								<button
									className="daily-actor-btn"
									disabled={isSubmitting}
									type="submit"
								>
									Create profile
								</button>
							</form>
							<form
								className="player-onboarding"
								onSubmit={(event) => {
									event.preventDefault();
									void onRecoverPlayer(
										enteredRecoveryCode.trim(),
									);
								}}
							>
								<label htmlFor="recovery-code">
									Already have a recovery code?
								</label>
								<input
									autoComplete="off"
									id="recovery-code"
									maxLength={32}
									onChange={(event) =>
										setEnteredRecoveryCode(
											event.target.value,
										)
									}
									value={enteredRecoveryCode}
								/>
								<button
									className="daily-actor-btn"
									disabled={isSubmitting}
									type="submit"
								>
									Restore stats
								</button>
							</form>
						</>
					)}
					{isSubmitting && <p role="status">Saving…</p>}
					{error && <p role="alert">{error}</p>}
				</div>
			</div>
		</div>
	);
}
