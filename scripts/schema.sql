CREATE TABLE ref (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    notes TEXT,
    screenshots TEXT,          -- JSON text list
    is_private BOOLEAN,        -- refreshed from GitHub on every load
    github_url TEXT
);
CREATE TABLE ref_up (
    ref_id INTEGER NOT NULL REFERENCES ref(id),
    up_id INTEGER NOT NULL REFERENCES ref(id),
    "order" INTEGER NOT NULL,
    PRIMARY KEY (ref_id, up_id),
    UNIQUE (ref_id, "order")
);
CREATE TABLE ref_down (
    ref_id INTEGER NOT NULL REFERENCES ref(id),
    down_id INTEGER NOT NULL REFERENCES ref(id),
    "order" INTEGER NOT NULL,
    PRIMARY KEY (ref_id, down_id),
    UNIQUE (ref_id, "order")
);
