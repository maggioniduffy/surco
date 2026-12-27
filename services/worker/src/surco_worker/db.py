from dataclasses import asdict
from datetime import date
from typing import Any, Literal
from uuid import UUID

from psycopg import Connection
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool
from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from shapely.geometry import Polygon, box

from .pipeline.dedupe import dedupe
from .pipeline.geometry import project, utm_epsg
from .pipeline.stats import Observation

type Pool = ConnectionPool[Connection[dict[str, Any]]]


class CorsSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    cors_origins: list[str] = []


class Settings(CorsSettings):
    database_url: str = Field(min_length=1)
    field_cap: int = Field(50, gt=0)
    bbox: tuple[float, float, float, float] = (-66, -35, -62, -29)
    previous_seasons: int = Field(3, ge=2)
    # Full name of the Cloud Run job. Unset, the API runs backfills itself.
    backfill_job: str | None = Field(
        None, pattern=r"^projects/[^/]+/locations/[^/]+/jobs/[^/]+$"
    )
    # Set by Cloud Run on every service.
    k_service: str | None = None


def pool_for(settings: Settings) -> Pool:
    return ConnectionPool(
        settings.database_url,
        kwargs={"row_factory": dict_row},
        min_size=1,
        max_size=6,
        timeout=4,
        # An idle instance has no CPU, so connections can die unnoticed.
        check=ConnectionPool.check_connection,
        open=False,
    )


class Geometry(BaseModel):
    type: Literal["Polygon"]
    coordinates: list[list[tuple[float, float]]] = Field(min_length=1, max_length=1)


class NewField(BaseModel):
    name: str = Field(min_length=1, max_length=120, pattern=r"\S")
    geom: Geometry


class Farm(NewField):
    id: UUID
    area_ha: float
    utm_epsg: int
    backfill_status: str
    backfill_error: str | None

    @property
    def polygon(self) -> Polygon:
        return Polygon(self.geom.coordinates[0])


class Weather(BaseModel):
    day: date
    et0_mm: float | None
    precip_mm: float | None
    tmin_c: float | None
    tmax_c: float | None
    source: Literal["archive", "forecast"]


class CapacityError(Exception):
    pass


class FieldDeleted(LookupError):
    pass


def lock_field(db: Connection[dict[str, Any]], uid: UUID) -> None:
    if not db.execute(
        "SELECT id FROM fields WHERE id=%s FOR UPDATE", (uid,)
    ).fetchone():
        raise FieldDeleted("Field deleted")


def fields(pool: Pool, uid: UUID | None = None) -> list[Farm]:
    with pool.connection() as db:
        rows = db.execute(
            """SELECT id,name,ST_AsGeoJSON(geom,15)::json as geom,area_ha,utm_epsg,
        backfill_status,backfill_error FROM fields WHERE %s::uuid IS NULL OR id=%s ORDER BY created_at""",
            (uid, uid),
        )
        return [Farm(**row) for row in rows]


def create(pool: Pool, cfg: Settings, data: NewField) -> Farm:
    ring = data.geom.coordinates[0]
    if len(ring) < 4 or ring[0] != ring[-1]:
        raise ValueError("Provide a closed polygon ring")
    poly = Polygon(ring)
    if not poly.is_valid or not box(*cfg.bbox).covers(poly):
        raise ValueError("Provide a valid polygon inside the Córdoba region")
    epsg = utm_epsg(poly)
    area = project(poly, epsg, 0).area / 10000
    if not 1 <= area <= 2000:
        raise ValueError("Area must be between 1 and 2000 hectares")
    project(poly, epsg)
    with pool.connection() as db:
        db.execute("LOCK TABLE fields IN SHARE ROW EXCLUSIVE MODE")
        count = db.execute("SELECT count(*) FROM fields").fetchone()
        if count and count["count"] >= cfg.field_cap:
            raise CapacityError
        row = db.execute(
            """INSERT INTO fields(name,geom,area_ha,utm_epsg) VALUES (%s,ST_GeomFromGeoJSON(%s),%s,%s) RETURNING id,backfill_status,backfill_error""",
            (data.name, Jsonb(data.geom.model_dump()), area, epsg),
        ).fetchone()
        assert row
        return Farm(**data.model_dump(), **row, area_ha=area, utm_epsg=epsg)


def queue_backfill(pool: Pool, uid: UUID) -> None:
    """Queue a field for the backfill job, unless a job is already on it."""
    with pool.connection() as db:
        db.execute(
            """UPDATE fields SET backfill_status='pending',backfill_error=NULL,
            updated_at=now() WHERE id=%s AND backfill_status<>'running'""",
            (uid,),
        )


def fail_backfill(pool: Pool, uid: UUID, error: str) -> None:
    with pool.connection() as db:
        db.execute(
            """UPDATE fields SET backfill_status='failed',backfill_error=%s,
            updated_at=now() WHERE id=%s AND backfill_status IN ('pending','running')""",
            (error, uid),
        )


def observations(
    pool: Pool, uid: UUID, start: date = date.min, end: date = date.max
) -> list[Observation]:
    with pool.connection() as db:
        return [
            Observation(**{**row, "scene_ids": tuple(row["scene_ids"])})
            for row in db.execute(
                """SELECT obs_date,scene_ids,processing_baseline,n_pixels,valid_fraction,usable,ndvi_mean,ndvi_p10,ndvi_p90,ndmi_mean,ndmi_p10,ndmi_p90 FROM observations WHERE field_id=%s AND obs_date BETWEEN %s AND %s ORDER BY obs_date""",
                (uid, start, end),
            )
        ]


def save(pool: Pool, uid: UUID, row: Observation) -> None:
    with pool.connection() as db:
        # Serialize winner selection with deletion and grid publication.
        lock_field(db, uid)
        old = db.execute(
            "SELECT scene_ids,n_pixels,processing_baseline FROM observations WHERE field_id=%s AND obs_date=%s",
            (uid, row.obs_date),
        ).fetchone()
        if old:
            prior = Observation(
                row.obs_date,
                tuple(old["scene_ids"]),
                old["processing_baseline"],
                old["n_pixels"],
                0,
                False,
            )
            if dedupe([prior, row])[0] is prior:
                return
            db.execute(
                "DELETE FROM grid_cache WHERE field_id=%s AND obs_date=%s",
                (uid, row.obs_date),
            )
        db.execute(
            """INSERT INTO observations(field_id,obs_date,scene_ids,processing_baseline,n_pixels,valid_fraction,usable,ndvi_mean,ndvi_p10,ndvi_p90,ndmi_mean,ndmi_p10,ndmi_p90)
        VALUES (%(uid)s,%(obs_date)s,%(scene_ids)s,%(processing_baseline)s,%(n_pixels)s,%(valid_fraction)s,%(usable)s,%(ndvi_mean)s,%(ndvi_p10)s,%(ndvi_p90)s,%(ndmi_mean)s,%(ndmi_p10)s,%(ndmi_p90)s)
        ON CONFLICT(field_id,obs_date) DO UPDATE SET scene_ids=excluded.scene_ids,processing_baseline=excluded.processing_baseline,n_pixels=excluded.n_pixels,valid_fraction=excluded.valid_fraction,usable=excluded.usable,ndvi_mean=excluded.ndvi_mean,ndvi_p10=excluded.ndvi_p10,ndvi_p90=excluded.ndvi_p90,ndmi_mean=excluded.ndmi_mean,ndmi_p10=excluded.ndmi_p10,ndmi_p90=excluded.ndmi_p90""",
            {**asdict(row), "uid": uid, "scene_ids": list(row.scene_ids)},
        )


def save_weather(pool: Pool, uid: UUID, rows: list[Weather]) -> None:
    with pool.connection() as db, db.cursor() as cur:
        lock_field(db, uid)
        cur.executemany(
            """INSERT INTO weather_daily(field_id,day,et0_mm,precip_mm,tmin_c,tmax_c,source)
        VALUES (%(uid)s,%(day)s,%(et0_mm)s,%(precip_mm)s,%(tmin_c)s,%(tmax_c)s,%(source)s)
        ON CONFLICT(field_id,day) DO UPDATE SET et0_mm=excluded.et0_mm,precip_mm=excluded.precip_mm,tmin_c=excluded.tmin_c,tmax_c=excluded.tmax_c,source=excluded.source,fetched_at=now()
        WHERE excluded.source='archive' OR weather_daily.source='forecast'""",
            [dict(uid=uid, **w.model_dump()) for w in rows],
        )


def weather_rows(pool: Pool, uid: UUID, start: date, end: date) -> list[Weather]:
    with pool.connection() as conn:
        return [
            Weather(**row)
            for row in conn.execute(
                "SELECT * FROM weather_daily WHERE field_id=%s AND day BETWEEN %s AND %s ORDER BY day",
                (uid, start, end),
            )
        ]
