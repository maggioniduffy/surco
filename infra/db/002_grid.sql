CREATE TABLE grid_cache (
    field_id uuid NOT NULL,
    obs_date date NOT NULL,
    version text NOT NULL,
    payload bytea NOT NULL,
    etag text NOT NULL,
    PRIMARY KEY (field_id, obs_date, version),
    FOREIGN KEY (field_id, obs_date)
        REFERENCES observations(field_id, obs_date) ON DELETE CASCADE
);
