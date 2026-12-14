import { describe, expect, it } from "vitest";

import { buttonVariants } from "./button-variants";

/**
 * The design system's button contract (docs/design/ui-rebuild): 38 px high
 * on a desktop and 44 px on a phone (a comfortable touch target), small
 * buttons 32 px and 38 px, and one filled red button for what cannot be
 * undone.
 */
describe("buttonVariants", () => {
  const classes = (options: Parameters<typeof buttonVariants>[0]) =>
    buttonVariants(options).split(" ");

  it("is 38 px high on a desktop and 44 px on a phone", () => {
    expect(classes({})).toEqual(
      expect.arrayContaining(["min-h-[38px]", "max-[850px]:min-h-11"]),
    );
  });

  it("keeps a small button at 32 px, and 38 px on a phone", () => {
    expect(classes({ size: "sm" })).toEqual(
      expect.arrayContaining(["min-h-8", "max-[850px]:min-h-[38px]"]),
    );
  });

  it("keeps an icon button square at the same heights", () => {
    expect(classes({ size: "icon" })).toEqual(
      expect.arrayContaining(["size-[38px]", "max-[850px]:size-11"]),
    );
  });

  it("fills only the danger variant with red", () => {
    expect(classes({ variant: "danger" })).toEqual(
      expect.arrayContaining(["bg-danger-fill", "text-danger-fill-foreground"]),
    );
    for (const variant of [
      "default",
      "outline",
      "secondary",
      "ghost",
      "destructive",
      "link",
    ] as const) {
      expect(
        classes({ variant }).some((name) => name === "bg-danger-fill"),
      ).toBe(false);
    }
  });

  it("outlines the destructive variant rather than filling it", () => {
    expect(classes({ variant: "destructive" })).toEqual(
      expect.arrayContaining([
        "border-destructive",
        "bg-card",
        "text-destructive",
      ]),
    );
  });
});
