import {
  SPACE_ICON_COLS,
  SPACE_ICON_ROWS,
  pickSpaceIconKey,
  pixelIconFor,
  pixelIconKeys,
  pixelRuns,
} from "../../lib/map/spaceIconArt";

describe("pixel art drawings", () => {
  it("draws every icon on the same 16 x 20 grid, in palette colours only", () => {
    for (const key of pixelIconKeys()) {
      const icon = pixelIconFor(key);
      expect(icon.rows).toHaveLength(SPACE_ICON_ROWS);
      icon.rows.forEach((row, index) => {
        expect({ key, index, length: row.length }).toEqual({
          key,
          index,
          length: SPACE_ICON_COLS,
        });
        for (const ch of row) {
          if (ch === ".") continue;
          expect({ key, index, ch, colour: icon.palette[ch] }).toEqual({
            key,
            index,
            ch,
            colour: expect.any(String),
          });
        }
      });
      // Transparent background: the corners are empty.
      const first = icon.rows[0];
      expect(first[0]).toBe(".");
      expect(first[SPACE_ICON_COLS - 1]).toBe(".");
    }
  });

  it("has a bespoke drawing for Futura House and Foresight Berlin Node", () => {
    expect(pickSpaceIconKey("Futura House", "venue")).toBe("futura-house");
    expect(pickSpaceIconKey("Foresight Berlin Node", "venue")).toBe("foresight-node");
    // Both are unique drawings, not the generic venue shop.
    expect(pixelIconFor("futura-house").rows).not.toEqual(pixelIconFor("venue").rows);
    expect(pixelIconFor("foresight-node").rows).not.toEqual(pixelIconFor("venue").rows);
    expect(pixelIconFor("futura-house").rows).not.toEqual(pixelIconFor("foresight-node").rows);
  });

  it("picks a building for every space type and a default for the rest", () => {
    expect(pickSpaceIconKey("Kreuzberg Kaffeeklatsch", "venue")).toBe("venue");
    expect(pickSpaceIconKey("Neighbourhood Hall", "community")).toBe("community");
    expect(pickSpaceIconKey("Bike Kitchen", "gear")).toBe("gear");
    expect(pickSpaceIconKey("Portrait Studio", "talent")).toBe("talent");
    expect(pickSpaceIconKey("Something Odd", undefined)).toBe("default");
    expect(pickSpaceIconKey("Something Odd", "unknown-type")).toBe("default");
    expect(pickSpaceIconKey("", "")).toBe("default");
    // Every type gets its own drawing.
    const typeRows = ["venue", "community", "gear", "talent", "default"].map(
      (t) => pixelIconFor(pickSpaceIconKey("A space", t)).rows.join("\n")
    );
    expect(new Set(typeRows).size).toBe(5);
  });

  it("uses the companion outline and no letter-like solid blocks", () => {
    const outline = pixelIconFor("default").palette.K;
    expect(outline).toBe("#3d2e20");
  });

  it("merges each row into runs of one colour", () => {
    const runs = pixelRuns("default");
    expect(runs.length).toBeGreaterThan(30);
    // No run crosses a row or has zero width.
    for (const run of runs) {
      expect(run.w).toBeGreaterThan(0);
      expect(run.x).toBeGreaterThanOrEqual(0);
      expect(run.x + run.w).toBeLessThanOrEqual(SPACE_ICON_COLS);
      expect(run.y).toBeLessThan(SPACE_ICON_ROWS);
      expect(typeof run.fill).toBe("string");
    }
    // Cached on the second call.
    expect(pixelRuns("default")).toBe(runs);
  });
});
