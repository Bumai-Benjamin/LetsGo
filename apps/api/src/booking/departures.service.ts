import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { type SQL, sql } from "drizzle-orm";
import { DB, type Database } from "../database/database.module.js";
import { iso, rows, type Executor } from "./db.js";
import { BookingSettingsService } from "./settings.service.js";

/** Namibia keeps UTC+2 all year; a "day" in search is a day in Windhoek. */
export const TIME_ZONE = "Africa/Windhoek";

export interface TownView {
  id: string;
  name: string;
  region: string;
  tripsThisWeek?: number;
  fromPriceCents?: number;
}

export type SeatCell = number | "D" | "A" | null;

export interface DepartureSummary {
  id: string;
  from: TownView;
  to: TownView;
  departsAt: string;
  arrivesAt: string;
  seatPriceCents: number;
  seatCount: number;
  seatsLeft: number;
  vehicle: {
    make: string;
    model: string;
    kind: "sedan" | "minibus" | "bus";
    plate: string;
    seatLayout: string;
  };
  driver: { name: string; initials: string; rating: number; trips: number };
  pickupPoint: string;
  dropoffPoint: string;
  doorToDoor: boolean;
  delayMinutes: number;
}

export interface DepartureDetail extends DepartureSummary {
  stops: { name: string; at: string; waitMinutes: number }[];
  seatMap: SeatCell[][];
  takenSeats: number[];
  features: string[];
}

interface SummaryRow {
  id: string;
  departs_at: Date;
  arrives_at: Date;
  seat_price_cents: number;
  seat_count: number;
  seats_left: number;
  door_to_door: boolean;
  delay_minutes: number;
  from_id: string;
  from_name: string;
  from_region: string | null;
  to_id: string;
  to_name: string;
  to_region: string | null;
  make: string;
  model: string;
  plate: string;
  kind: "sedan" | "minibus" | "bus";
  layout: string;
  grid: { rows?: SeatCell[][] };
  luggage_note: string | null;
  first_name: string;
  last_name: string | null;
  rating: string | null;
  trips: number;
  pickup_name: string;
  dropoff_name: string;
}

/** "Petrus N." and "PN": the driver as riders see them. */
export function driverLabel(first: string, last: string | null) {
  const initial = last?.trim()[0]?.toUpperCase();
  return {
    name: initial ? `${first} ${initial}.` : first,
    initials: `${first.trim()[0] ?? ""}${initial ?? ""}`.toUpperCase(),
  };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Start of a Windhoek day as a timestamp. */
const dayStart = (date: string) =>
  sql`((${date}::date)::timestamp at time zone ${TIME_ZONE})`;

@Injectable()
export class DeparturesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly settings: BookingSettingsService,
  ) {}

  /** Departures still on sale: scheduled, not stopped, and before the sales cut-off. */
  private onSale(closeMinutes: number): SQL {
    return sql`d.status = 'scheduled' and d.sales_stopped_at is null
      and d.departs_at > now() + make_interval(mins => ${closeMinutes}::int)`;
  }

  private async summaries(
    executor: Executor,
    where: SQL,
    order: SQL = sql`d.departs_at`,
  ) {
    return rows<SummaryRow>(
      executor,
      sql`
        select d.id, d.departs_at, d.arrives_at, d.seat_price_cents, d.seat_count,
          d.door_to_door, d.delay_minutes,
          (select count(*)::int from public.seats s
            where s.departure_id = d.id
              and (s.state = 'free' or (s.state = 'held' and s.held_until <= now()))) as seats_left,
          ft.id as from_id, ft.name as from_name, ft.region as from_region,
          tt.id as to_id, tt.name as to_name, tt.region as to_region,
          v.make, v.model, v.plate, v.luggage_note, sl.kind, sl.code as layout, sl.grid,
          coalesce(du.first_name, ou.first_name) as first_name,
          coalesce(du.last_name, ou.last_name) as last_name,
          coalesce(dr.rating_avg, o.rating_avg) as rating,
          (select count(*)::int from public.departures x
            where x.status = 'arrived'
              and coalesce(x.driver_id, x.owner_id) = coalesce(d.driver_id, d.owner_id)) as trips,
          pp.name as pickup_name, dp.name as dropoff_name
        from public.departures d
        join public.routes r on r.id = d.route_id
        join public.towns ft on ft.id = r.from_town_id
        join public.towns tt on tt.id = r.to_town_id
        join public.vehicles v on v.id = d.vehicle_id
        join public.seat_layouts sl on sl.id = v.seat_layout_id
        join public.owners o on o.user_id = d.owner_id
        join public.users ou on ou.id = d.owner_id
        left join public.drivers dr on dr.user_id = d.driver_id
        left join public.users du on du.id = d.driver_id
        join public.route_points pp on pp.id = d.pickup_point_id
        join public.route_points dp on dp.id = d.dropoff_point_id
        where ${where}
        order by ${order}`,
    );
  }

  private toSummary(row: SummaryRow): DepartureSummary {
    return {
      id: row.id,
      from: {
        id: row.from_id,
        name: row.from_name,
        region: row.from_region ?? "",
      },
      to: { id: row.to_id, name: row.to_name, region: row.to_region ?? "" },
      departsAt: iso(row.departs_at),
      arrivesAt: iso(row.arrives_at),
      seatPriceCents: row.seat_price_cents,
      seatCount: row.seat_count,
      seatsLeft: row.seats_left,
      vehicle: {
        make: row.make,
        model: row.model,
        kind: row.kind,
        plate: row.plate,
        seatLayout: row.layout,
      },
      driver: {
        ...driverLabel(row.first_name, row.last_name),
        rating: row.rating === null ? 0 : Number(row.rating),
        trips: row.trips,
      },
      pickupPoint: row.pickup_name,
      dropoffPoint: row.dropoff_name,
      doorToDoor: row.door_to_door,
      delayMinutes: row.delay_minutes,
    };
  }

  /** GET /v1/towns: active towns, with this week's trips from Windhoek to each. */
  async towns(): Promise<TownView[]> {
    const { salesCloseMinutes } = await this.settings.rules();
    const found = await rows<{
      id: string;
      name: string;
      region: string | null;
      trips: number;
      from_price: number | null;
    }>(
      this.db,
      sql`
        select t.id, t.name, t.region,
          count(d.id)::int as trips, min(d.seat_price_cents)::int as from_price
        from public.towns t
        left join public.routes r on r.to_town_id = t.id and r.active
          and r.from_town_id = (select id from public.towns where name = 'Windhoek')
        left join public.departures d on d.route_id = r.id
          and d.departs_at < now() + interval '7 days'
          and ${this.onSale(salesCloseMinutes)}
        where t.active
        group by t.id
        order by t.name`,
    );
    return found.map((t) => ({
      id: t.id,
      name: t.name,
      region: t.region ?? "",
      ...(t.trips > 0 ? { tripsThisWeek: t.trips } : {}),
      ...(t.from_price !== null ? { fromPriceCents: t.from_price } : {}),
    }));
  }

  /** GET /v1/departures: a day's departures on sale between two towns, full ones too. */
  async search(from: unknown, to: unknown, date: unknown) {
    if (typeof from !== "string" || typeof to !== "string" || !from || !to) {
      throw new BadRequestException({
        code: "INVALID_INPUT",
        message: "Choose where from and where to",
      });
    }
    if (
      typeof date !== "string" ||
      !DAY.test(date) ||
      Number.isNaN(Date.parse(date))
    ) {
      throw new BadRequestException({
        code: "INVALID_INPUT",
        message: "Choose a day as YYYY-MM-DD",
      });
    }
    const uuid = /^[0-9a-f-]{36}$/i;
    if (!uuid.test(from) || !uuid.test(to))
      return { date, departures: [], nearby: [] };

    const { salesCloseMinutes } = await this.settings.rules();
    const route = sql`r.from_town_id = ${from}::uuid and r.to_town_id = ${to}::uuid`;
    const found = await this.summaries(
      this.db,
      sql`${route} and ${this.onSale(salesCloseMinutes)}
        and d.departs_at >= ${dayStart(date)} and d.departs_at < ${dayStart(date)} + interval '1 day'`,
    );
    const nearby = await rows<{ date: string; count: number }>(
      this.db,
      sql`
        select to_char(day, 'YYYY-MM-DD') as date, count(d.id)::int as count
        from unnest(array[-1, 1, -2, 2, 3]) as offs(n)
        cross join lateral (select (${date}::date + offs.n) as day) days
        left join public.departures d on d.departs_at >= ((day)::timestamp at time zone ${TIME_ZONE})
          and d.departs_at < ((day + 1)::timestamp at time zone ${TIME_ZONE})
          and ${this.onSale(salesCloseMinutes)}
          and d.route_id in (select r.id from public.routes r where ${route})
        group by day, offs.n
        order by array_position(array[-1, 1, -2, 2, 3], offs.n)`,
    );
    return {
      date,
      departures: found.map((row) => this.toSummary(row)),
      nearby,
    };
  }

  /** GET /v1/departures/{id}: one departure with its stops and live seat map. */
  async detail(
    id: string,
    executor: Executor = this.db,
  ): Promise<DepartureDetail> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw this.notFound();
    const [row] = await this.summaries(executor, sql`d.id = ${id}::uuid`);
    if (!row) throw this.notFound();
    const stops = await rows<{ name: string; at: Date; wait_minutes: number }>(
      executor,
      sql`
        select rp.name, ds.planned_at as at, rp.wait_minutes
        from public.departure_stops ds
        join public.route_points rp on rp.id = ds.route_point_id
        where ds.departure_id = ${id}::uuid and rp.kind = 'stop'
        order by ds.planned_at`,
    );
    const taken = await rows<{ seat_number: number }>(
      executor,
      sql`
        select seat_number from public.seats
        where departure_id = ${id}::uuid
          and (state in ('booked', 'off_sale') or (state = 'held' and held_until > now()))
        order by seat_number`,
    );
    return {
      ...this.toSummary(row),
      stops: stops.map((s) => ({
        name: s.name,
        at: iso(s.at),
        waitMinutes: s.wait_minutes,
      })),
      seatMap: row.grid.rows ?? [],
      takenSeats: taken.map((t) => t.seat_number),
      features: row.luggage_note ? [row.luggage_note] : [],
    };
  }

  private notFound() {
    return new NotFoundException({
      code: "DEPARTURE_NOT_FOUND",
      message: "This trip isn't available",
    });
  }
}
