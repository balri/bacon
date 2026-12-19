import { createMethodHandler } from "../server/http.js";
import {
	createPlayer,
	getPlayerForRequest,
	getPlayerStats,
	parsePlayerHistory,
	parseRequestBody,
	setPlayerSessionCookie,
	validateDisplayName,
} from "../server/playerAccounts.js";

export default createMethodHandler(
	["GET", "POST"],
	async (request, response) => {
		response.setHeader("Cache-Control", "no-store");

		if (request.method === "GET") {
			const profile = await getPlayerForRequest(request);
			if (!profile) {
				response
					.status(401)
					.json({ error: "Player session required." });
				return;
			}
			const history = await getPlayerStats(profile.id);
			response.status(200).json({ profile, history });
			return;
		}

		const body = parseRequestBody(request.body);
		const displayName = validateDisplayName(body?.["displayName"]);
		const history = parsePlayerHistory(body?.["history"]);
		if (!displayName || !history) {
			response
				.status(400)
				.json({ error: "Invalid player profile data." });
			return;
		}

		const player = await createPlayer(displayName, history);
		setPlayerSessionCookie(response, player.sessionToken);
		response.status(201).json({
			profile: player.profile,
			recoveryCode: player.recoveryCode,
			history,
		});
	},
);
