import {
  buttonLabelProblems,
  contrastRatio,
  palettes,
  resolveScheme,
} from "../index";

describe.each(["light", "dark"] as const)("%s palette", (scheme) => {
  const c = palettes[scheme];

  it.each([
    ["text on background", c.text, c.background],
    ["text on surface", c.text, c.surface],
    ["text on raised", c.text, c.raised],
    ["text on mist chips", c.text, c.mist],
    ["muted text on surface", c.textMuted, c.surface],
    ["muted text on background", c.textMuted, c.background],
    ["text on the selected tint", c.text, c.accentSoft],
    ["text on yellow buttons", c.onAccent, c.accent],
    ["links on surface", c.link, c.surface],
    ["dock labels", c.dockText, c.dockActive],
    ["inactive dock tabs", c.inactive, c.dock],
    ["text on red", c.onDanger, c.danger],
    ["errors on surface", c.dangerText, c.surface],
    ["errors on background", c.dangerText, c.background],
  ])("%s reaches 4.5:1", (_name, foreground, background) => {
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  it("route line stands out from the map (3:1)", () => {
    expect(contrastRatio(c.link, c.mapGround)).toBeGreaterThanOrEqual(3);
  });

  it("the selected card's edge stands out (3:1)", () => {
    expect(contrastRatio(c.selectedEdge, c.accentSoft)).toBeGreaterThanOrEqual(
      3,
    );
    expect(contrastRatio(c.selectedEdge, c.surface)).toBeGreaterThanOrEqual(3);
  });
});

describe("resolveScheme", () => {
  it("follows the phone by default", () => {
    expect(resolveScheme("system", "dark")).toBe("dark");
    expect(resolveScheme("system", "light")).toBe("light");
    expect(resolveScheme("system", null)).toBe("light");
  });

  it("uses the rider's choice when they pick one", () => {
    expect(resolveScheme("light", "dark")).toBe("light");
    expect(resolveScheme("dark", "light")).toBe("dark");
  });
});

describe("button label check", () => {
  it("accepts one or two words that name the action", () => {
    expect(buttonLabelProblems("Delete")).toEqual([]);
    expect(buttonLabelProblems("Cancel ride")).toEqual([]);
  });

  it("flags Yes, OK and long labels", () => {
    expect(buttonLabelProblems("Yes")).toHaveLength(1);
    expect(buttonLabelProblems("OK")).toHaveLength(1);
    expect(buttonLabelProblems("Report a problem with this trip")).toHaveLength(
      1,
    );
  });
});
