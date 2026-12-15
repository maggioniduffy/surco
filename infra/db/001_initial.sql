CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE fields (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    geom geometry(Polygon, 4326) NOT NULL CHECK (ST_IsValid(geom)),
    area_ha double precision NOT NULL,
    utm_epsg integer NOT NULL,
    backfill_status text NOT NULL DEFAULT 'pending'
        CHECK (backfill_status IN ('pending', 'running', 'done', 'failed')),
    backfill_error text,
    alert_settings jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX fields_geom_idx ON fields USING gist (geom);

CREATE TABLE observations (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    field_id uuid NOT NULL REFERENCES fields ON DELETE CASCADE,
    obs_date date NOT NULL,
    scene_ids text[] NOT NULL,
    valid_fraction real NOT NULL CHECK (valid_fraction BETWEEN 0 AND 1),
    usable boolean NOT NULL,
    ndvi_mean real,
    ndvi_p10 real,
    ndvi_p90 real,
    ndmi_mean real,
    ndmi_p10 real,
    ndmi_p90 real,
    n_pixels integer NOT NULL,
    processing_baseline text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (field_id, obs_date)
);

CREATE TABLE weather_daily (
    field_id uuid NOT NULL REFERENCES fields ON DELETE CASCADE,
    day date NOT NULL,
    et0_mm real,
    precip_mm real,
    tmin_c real,
    tmax_c real,
    source text NOT NULL CHECK (source IN ('archive', 'forecast')),
    fetched_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (field_id, day)
);
