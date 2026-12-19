import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { describe, it, expect } from "vitest";

import IntroMessage from "../IntroMessage";

describe("IntroMessage", () => {
	it("renders intro message", () => {
		render(
			<IntroMessage
				onCreatePlayer={async () => {}}
				onRecoverPlayer={async () => {}}
				onStart={() => {}}
				recoveryCode={null}
				error={null}
				isSubmitting={false}
			/>,
		);
		expect(
			screen.getByText("Welcome to Six Degrees of Kevin Bacon!"),
		).toBeInTheDocument();
		expect(screen.getByLabelText("Your name")).toBeInTheDocument();
	});
});
