# scripts

Command-line helpers for filling the site. Python 3, standard library only. Tests: `python3 -m unittest discover -s scripts`.

| Script | Does |
| --- | --- |
| `refs.py` | Lists your repositories, an organisation's, and named ones owned by others, through `gh`. Private ones keep a name and push date only. |
| `gather.py` | Searches local clones for screenshot candidates and README text. `--sheet` writes a page of thumbnails to pick from. |
| `tickets.py` | Every ref with notes or screenshots missing, newest push first: the admin page's list. |
| `seed.py` | SQL for `ref` and the home order in `ref_down`, matching `schema.sql`. |

A first pass, from the repository root:

    mkdir -p data
    python3 scripts/refs.py --user MutantCacti --org standrewsvcs --repo tamrachan/koolskools-website > data/refs.json
    python3 scripts/gather.py ~/code/* --out data/found.json --sheet data/found.html
    echo '{}' > data/content.json
    python3 scripts/tickets.py data/refs.json data/content.json --found data/found.json
    python3 scripts/seed.py data/refs.json data/content.json --order nand-evolver rotateai-pipelines > data/seed.sql

`data/` holds paths on your machine and the names of private repositories. Keep it out of git.
