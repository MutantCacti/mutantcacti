# scripts

The development commands for mutantcacti.com, as one Python package run with uv. `uv run mc-help` lists them.

| Command | Does |
| --- | --- |
| `mc-install` | Node packages, pictures, a local database with migrations and `seed.sql` loaded |
| `mc-start` | Reload `seed.sql`, then serve the site on http://localhost:8787 |
| `mc-test` | `unit`, `types`, `privacy` (no email or phone in the Worker or résumé), `pages` (every page, desktop and phone, light and dark) and `admin` |
| `mc-deploy` | The privacy check only (not the suite), then load migrations and `seed.sql` into the live database and deploy the Worker |
| `mc-art` | Rebuild the pictures in `public/` from `assets/`; the other commands run it and it skips work when nothing changed |
| `mc-refs` | List repositories from GitHub as refs, through `gh`; private ones keep a name and push date only |
| `mc-gather` | Search local clones for screenshot candidates and README text; `--sheet` writes a page of thumbnails |
| `mc-tickets` | Every ref with notes or screenshots missing, newest push first |
| `mc-seed` | Write `seed.sql` from refs and content |

Filling the database from GitHub, from the repository root:

    mkdir -p data
    uv run mc-refs --user MutantCacti --org standrewsvcs --repo tamrachan/koolskools-website > data/refs.json
    uv run mc-gather ~/code/* --out data/found.json --sheet data/found.html
    uv run mc-tickets data/refs.json data/content.json --found data/found.json
    uv run mc-seed data/refs.json data/content.json --order nand-evolver rotateai-pipelines > seed.sql

`data/` holds paths on your machine and the names of private repositories. It is kept out of git.
