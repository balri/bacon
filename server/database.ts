import { neon } from "@neondatabase/serverless";

let connectionString: string | undefined;
let sqlClient: ReturnType<typeof neon<false, false>> | undefined;

export function getDatabase() {
	const configuredConnectionString = process.env["DATABASE_URL"];
	if (!configuredConnectionString) {
		throw new Error("DATABASE_URL is not configured.");
	}

	if (!sqlClient || connectionString !== configuredConnectionString) {
		sqlClient = neon<false, false>(configuredConnectionString);
		connectionString = configuredConnectionString;
	}

	return sqlClient;
}
