import { createMethodHandler } from "../../server/http.js";
import {
	parseRequestBody,
	recoverPlayer,
	setPlayerSessionCookie,
	validateRecoveryCode,
} from "../../server/playerAccounts.js";

export default createMethodHandler(["POST"], async (request, response) => {
	response.setHeader("Cache-Control", "no-store");
	const body = parseRequestBody(request.body);
	const recoveryCode = validateRecoveryCode(body?.["recoveryCode"]);
	if (!recoveryCode) {
		response.status(401).json({ error: "Invalid recovery code." });
		return;
	}

	const player = await recoverPlayer(recoveryCode);
	if (!player) {
		response.status(401).json({ error: "Invalid recovery code." });
		return;
	}

	setPlayerSessionCookie(response, player.sessionToken);
	response.status(200).json({
		profile: player.profile,
		history: player.history,
	});
});
