import { createMethodHandler } from "../../server/http.js";
import {
	getPlayerForRequest,
	parsePlayerHistory,
	parseRequestBody,
	savePlayerStats,
} from "../../server/playerAccounts.js";

export default createMethodHandler(["POST"], async (request, response) => {
	response.setHeader("Cache-Control", "no-store");
	const profile = await getPlayerForRequest(request);
	if (!profile) {
		response.status(401).json({ error: "Player session required." });
		return;
	}

	const body = parseRequestBody(request.body);
	const history = parsePlayerHistory(body?.["history"]);
	if (!history) {
		response.status(400).json({ error: "Invalid player statistics." });
		return;
	}

	const savedHistory = await savePlayerStats(profile.id, history);
	response.status(200).json({ history: savedHistory });
});
