export interface PlayerProfile {
	id: string;
	displayName: string;
}

export interface PlayerGameStats {
	completed: boolean;
	actorId: number | null;
	degrees: number;
	numSolved: number;
	longestStreak: number;
	streak: number;
}

export type PlayerHistory = Record<string, PlayerGameStats>;

export interface PlayerData {
	profile: PlayerProfile;
	history: PlayerHistory;
}
