import { describe, expect, it } from "vitest";
import { assertLngLat, parseEwkb, toEwkt } from "./postgis.js";

// Hex values copied from PostgreSQL + PostGIS output for the shapes in each test.
const MAERUA_POINT_HEX = "0101000020E6100000F7065F984C1531408F537424978F36C0";
const LINE_HEX =
  "0102000020E61000000200000014AE47E17A1431408FC2F5285C8F36C0D7A3703D0A17314052B81E85EB9136C0";
const MULTIPOLYGON_HEX =
  "0106000020E61000000100000001030000000100000004000000000000000000314000000000008036C0" +
  "333333333333314000000000008036C033333333333331403333333333B336C0000000000000314000000000008036C0";

describe("parseEwkb", () => {
  it("reads a point as longitude and latitude", () => {
    expect(parseEwkb(MAERUA_POINT_HEX)).toEqual({
      type: "Point",
      coordinates: { lng: 17.0832, lat: -22.5609 },
    });
  });

  it("reads a line", () => {
    expect(parseEwkb(LINE_HEX)).toEqual({
      type: "LineString",
      coordinates: [
        { lng: 17.08, lat: -22.56 },
        { lng: 17.09, lat: -22.57 },
      ],
    });
  });

  it("reads a multipolygon", () => {
    const geometry = parseEwkb(MULTIPOLYGON_HEX);
    expect(geometry.type).toBe("MultiPolygon");
    expect(geometry.coordinates).toEqual([
      [
        [
          { lng: 17, lat: -22.5 },
          { lng: 17.2, lat: -22.5 },
          { lng: 17.2, lat: -22.7 },
          { lng: 17, lat: -22.5 },
        ],
      ],
    ]);
  });

  it("rejects values that are not hex EWKB", () => {
    expect(() => parseEwkb("POINT(1 2)")).toThrow(/hex-encoded/);
    expect(() => parseEwkb(MAERUA_POINT_HEX + "00")).toThrow(
      /Unexpected bytes/,
    );
  });

  it("rejects a coordinate system other than 4326", () => {
    // Same point with SRID 3857 (Web Mercator) in the header.
    const hex = MAERUA_POINT_HEX.replace("E6100000", "110F0000");
    expect(() => parseEwkb(hex)).toThrow(/SRID 4326/);
  });
});

describe("toEwkt", () => {
  it("writes a point in longitude-latitude order", () => {
    expect(
      toEwkt({ type: "Point", coordinates: { lng: 17.0832, lat: -22.5609 } }),
    ).toBe("SRID=4326;POINT(17.0832 -22.5609)");
  });

  it("writes a multipolygon", () => {
    const ring = [
      { lng: 17, lat: -22.5 },
      { lng: 17.2, lat: -22.5 },
      { lng: 17.2, lat: -22.7 },
      { lng: 17, lat: -22.5 },
    ];
    expect(toEwkt({ type: "MultiPolygon", coordinates: [[ring]] })).toBe(
      "SRID=4326;MULTIPOLYGON(((17 -22.5,17.2 -22.5,17.2 -22.7,17 -22.5)))",
    );
  });

  it("refuses a line with one point and out-of-range coordinates", () => {
    expect(() =>
      toEwkt({ type: "LineString", coordinates: [{ lng: 17, lat: -22 }] }),
    ).toThrow();
    expect(() => assertLngLat({ lng: -22.56, lat: 117.08 })).toThrow(
      /Latitude/,
    );
    expect(() => assertLngLat({ lng: Number.NaN, lat: 0 })).toThrow(
      /Longitude/,
    );
  });
});
