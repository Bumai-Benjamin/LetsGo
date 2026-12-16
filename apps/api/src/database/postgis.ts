// PostGIS column types for Drizzle.
//
// The database returns PostGIS values as hex-encoded EWKB, and accepts EWKT text such
// as "SRID=4326;POINT(17.0832 -22.5609)". These helpers convert between those formats
// and plain coordinates, always as longitude then latitude (GeoJSON order).
import { customType } from "drizzle-orm/pg-core";

export interface LngLat {
  lng: number;
  lat: number;
}

/** A line as a list of points, such as a planned route or a GPS trail. */
export type LineString = LngLat[];

/** Polygons, each a list of rings (outer edge first), each ring a closed list of points. */
export type MultiPolygon = LngLat[][][];

export type Geometry =
  | { type: "Point"; coordinates: LngLat }
  | { type: "LineString"; coordinates: LineString }
  | { type: "Polygon"; coordinates: LngLat[][] }
  | { type: "MultiPolygon"; coordinates: MultiPolygon };

const SRID = 4326;
const SRID_FLAG = 0x20000000;
const Z_FLAG = 0x80000000;
const M_FLAG = 0x40000000;
const TYPE_NAMES: Record<number, Geometry["type"]> = {
  1: "Point",
  2: "LineString",
  3: "Polygon",
  6: "MultiPolygon",
};

/** Throws unless the point is a valid longitude/latitude pair. */
export function assertLngLat(point: LngLat): void {
  const { lng, lat } = point;
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new RangeError(`Longitude must be between -180 and 180, got ${lng}`);
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new RangeError(`Latitude must be between -90 and 90, got ${lat}`);
  }
}

const coord = (p: LngLat): string => {
  assertLngLat(p);
  return `${p.lng} ${p.lat}`;
};
const ring = (points: LngLat[]): string => `(${points.map(coord).join(",")})`;

/** Turns a geometry into EWKT with SRID 4326, ready to store. */
export function toEwkt(geometry: Geometry): string {
  switch (geometry.type) {
    case "Point":
      return `SRID=${SRID};POINT(${coord(geometry.coordinates)})`;
    case "LineString":
      if (geometry.coordinates.length < 2) {
        throw new RangeError("A line needs at least 2 points");
      }
      return `SRID=${SRID};LINESTRING${ring(geometry.coordinates)}`;
    case "Polygon":
      return `SRID=${SRID};POLYGON(${geometry.coordinates.map(ring).join(",")})`;
    case "MultiPolygon":
      return `SRID=${SRID};MULTIPOLYGON(${geometry.coordinates
        .map((polygon) => `(${polygon.map(ring).join(",")})`)
        .join(",")})`;
  }
}

class EwkbReader {
  private offset = 0;
  private littleEndian = true;
  private readonly view: DataView;

  constructor(bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get done(): boolean {
    return this.offset === this.view.byteLength;
  }

  readGeometry(): Geometry {
    this.littleEndian = this.byte() === 1;
    const rawType = this.uint32();
    if (rawType & (Z_FLAG | M_FLAG)) {
      throw new Error("3D and measured geometries are not supported");
    }
    if (rawType & SRID_FLAG) {
      const srid = this.uint32();
      if (srid !== SRID) throw new Error(`Expected SRID ${SRID}, got ${srid}`);
    }
    const type = TYPE_NAMES[rawType & 0xff];
    switch (type) {
      case "Point":
        return { type, coordinates: this.point() };
      case "LineString":
        return { type, coordinates: this.points() };
      case "Polygon":
        return { type, coordinates: this.rings() };
      case "MultiPolygon": {
        const count = this.uint32();
        const polygons: MultiPolygon = [];
        for (let i = 0; i < count; i++) {
          const part = this.readGeometry();
          if (part.type !== "Polygon") {
            throw new Error(
              `Expected a polygon inside a multipolygon, got ${part.type}`,
            );
          }
          polygons.push(part.coordinates);
        }
        return { type, coordinates: polygons };
      }
      default:
        throw new Error(`Unsupported geometry type ${rawType & 0xff}`);
    }
  }

  private byte(): number {
    const value = this.view.getUint8(this.offset);
    this.offset += 1;
    return value;
  }

  private uint32(): number {
    const value = this.view.getUint32(this.offset, this.littleEndian);
    this.offset += 4;
    return value;
  }

  private float64(): number {
    const value = this.view.getFloat64(this.offset, this.littleEndian);
    this.offset += 8;
    return value;
  }

  private point(): LngLat {
    return { lng: this.float64(), lat: this.float64() };
  }

  private points(): LngLat[] {
    const count = this.uint32();
    return Array.from({ length: count }, () => this.point());
  }

  private rings(): LngLat[][] {
    const count = this.uint32();
    return Array.from({ length: count }, () => this.points());
  }
}

/** Reads the hex EWKB that PostgreSQL returns for geography and geometry columns. */
export function parseEwkb(hex: string): Geometry {
  if (!/^(?:[0-9a-fA-F]{2})+$/.test(hex)) {
    throw new Error("Expected a hex-encoded EWKB value");
  }
  const reader = new EwkbReader(Buffer.from(hex, "hex"));
  const geometry = reader.readGeometry();
  if (!reader.done) throw new Error("Unexpected bytes after the geometry");
  return geometry;
}

function expectType<T extends Geometry["type"]>(
  geometry: Geometry,
  type: T,
): Extract<Geometry, { type: T }> {
  if (geometry.type !== type) {
    throw new Error(`Expected ${type}, got ${geometry.type}`);
  }
  return geometry as Extract<Geometry, { type: T }>;
}

/** geography(Point, 4326): a single GPS position. */
export const geographyPoint = customType<{ data: LngLat; driverData: string }>({
  dataType: () => "extensions.geography(Point, 4326)",
  toDriver: (value) => toEwkt({ type: "Point", coordinates: value }),
  fromDriver: (value) => expectType(parseEwkb(value), "Point").coordinates,
});

/** geography(LineString, 4326): a route or trail. */
export const geographyLineString = customType<{
  data: LineString;
  driverData: string;
}>({
  dataType: () => "extensions.geography(LineString, 4326)",
  toDriver: (value) => toEwkt({ type: "LineString", coordinates: value }),
  fromDriver: (value) => expectType(parseEwkb(value), "LineString").coordinates,
});

/** geometry(MultiPolygon, 4326): a service zone. */
export const geometryMultiPolygon = customType<{
  data: MultiPolygon;
  driverData: string;
}>({
  dataType: () => "extensions.geometry(MultiPolygon, 4326)",
  toDriver: (value) => toEwkt({ type: "MultiPolygon", coordinates: value }),
  fromDriver: (value) =>
    expectType(parseEwkb(value), "MultiPolygon").coordinates,
});
