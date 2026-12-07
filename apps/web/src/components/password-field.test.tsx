import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PasswordField } from "./password-field";

function renderInForm(onSubmit = vi.fn()) {
  render(
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <PasswordField label="Password" autoComplete="current-password" />
      <button type="submit">Sign in</button>
    </form>,
  );
  return onSubmit;
}

describe("PasswordField", () => {
  it("hides the password until asked, then shows it and hides it again", async () => {
    const user = userEvent.setup();
    renderInForm();
    const input = screen.getByLabelText("Password");
    await user.type(input, "correct horse");
    expect(input).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("correct horse");
    expect(screen.getByText("Your password is shown.")).toHaveAttribute(
      "aria-live",
      "polite",
    );

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(input).toHaveAttribute("type", "password");
    expect(screen.getByText("Your password is hidden.")).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("does not send the form when the button is pressed", async () => {
    const user = userEvent.setup();
    const onSubmit = renderInForm();

    await user.click(screen.getByRole("button", { name: "Show password" }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("hides the password again when the form is sent", async () => {
    const user = userEvent.setup();
    const onSubmit = renderInForm();
    const input = screen.getByLabelText("Password");
    await user.type(input, "correct horse");
    await user.click(screen.getByRole("button", { name: "Show password" }));

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(onSubmit).toHaveBeenCalledOnce();
    expect(input).toHaveAttribute("type", "password");
    expect(
      screen.getByRole("button", { name: "Show password" }),
    ).toBeInTheDocument();
  });

  it("says which field the button controls, and keeps the field's own settings", () => {
    renderInForm();
    const input = screen.getByLabelText("Password");

    expect(
      screen.getByRole("button", { name: "Show password" }),
    ).toHaveAttribute("aria-controls", input.id);
    expect(input).toHaveAttribute("autocomplete", "current-password");
    expect(input).toHaveAttribute("autocapitalize", "none");
    expect(input).toHaveAttribute("spellcheck", "false");
  });
});
