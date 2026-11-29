-- One node type and two ordered junctions. Home is itself a ref; its ref_down rows are the landing page order.
-- Nothing from GitHub is stored: descriptions, push dates and privacy are read from GitHub when a page loads.
CREATE TABLE ref (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,     -- the page's address: mutantcacti.com/<name>
    title TEXT,                    -- shown instead of the name when set
    notes TEXT,                    -- my words; GitHub's description is shown only when this is empty
    screenshots TEXT,              -- JSON list of media: {"src", "alt"} for an image, {"youtube", "alt"} for a video
    is_private BOOLEAN,            -- used only when GitHub has no answer; GitHub's value wins on every load
    github_url TEXT                -- a repository or an organisation; never shown for a private ref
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
