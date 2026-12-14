import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { renderScreen } from "@/testing/render";
import { server } from "@/testing/server";
import { router } from "@/testing/setup";

import { TryDemoButton } from "./try-demo-button";

describe("TryDemoButton", () => {
  it("says the demo is opening while it signs in, then opens the events", async () => {
    let answer: (() => void) | undefined;
    server.use(
      http.post(
        "*/api/v1/auth/demo",
        () =>
          new Promise<Response>((resolve) => {
            answer = () => {
              resolve(new HttpResponse(null, { status: 204 }));
            };
          }),
      ),
    );
    renderScreen(<TryDemoButton />);

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Try the demo" }));

    expect(
      await screen.findByRole("button", { name: "Opening the demo…" }),
    ).toBeDisabled();
    answer?.();
    await vi.waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith("/events");
    });
  });
});
