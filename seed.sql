-- The site's data. The live database is the source of truth (edit it in /admin); `uv run mc-pull` rewrites this
-- file from it. mc-start and mc-test load this file locally; mc-deploy loads it only into an empty live database.
DELETE FROM ref_up;
DELETE FROM ref_down;
DELETE FROM ref;

INSERT INTO ref (id, name, title, notes, screenshots, is_private, github_url) VALUES
  (1, 'home', NULL, NULL, NULL, FALSE, NULL),
  (2, 'nand-evolver', 'NAND Evolver', NULL, NULL, TRUE, 'https://github.com/MutantCacti/nand-evolver'),
  (3, 'rotateai-pipelines', 'Rotate AI Pipelines', NULL, '[{"src": "/shots/rotate-power.webp", "alt": "Chart: mean heading, roll and pitch error against power on a log scale for each pipeline, from the full model at 269 µW to prhsurface with no model at 0.18 µW, which has the lowest error"}]', FALSE, 'https://github.com/MutantCacti/rotateai-pipelines'),
  (4, 'rotateai-simulator', NULL, NULL, NULL, FALSE, 'https://github.com/MutantCacti/rotateai-simulator'),
  (5, 'compendium', 'Compendium', NULL, NULL, FALSE, NULL),
  (6, 'standrewsvcs', 'St Andrews VCS', NULL, NULL, FALSE, 'https://github.com/standrewsvcs'),
  (7, 'koolskools-website', 'Kool Skools', NULL, '[{"src": "/shots/koolskools.webp", "alt": "The Kool Skools logo"}]', FALSE, 'https://github.com/tamrachan/koolskools-website'),
  (8, 'roll-call', 'Roll Call', NULL, NULL, FALSE, NULL),
  (9, 'grav2d', 'Grav2D', NULL, NULL, FALSE, 'https://github.com/MutantCacti/grav2d'),
  (10, 'Caretaker', NULL, NULL, '[{"src": "/shots/caretaker.webp", "alt": "A scene from Caretaker"}]', FALSE, 'https://github.com/MutantCacti/Caretaker'),
  (11, 'freetime', NULL, NULL, NULL, FALSE, 'https://github.com/MutantCacti/freetime'),
  (12, 'icpc-2026', NULL, NULL, NULL, FALSE, 'https://github.com/MutantCacti/icpc-2026'),
  (13, 'seasons-game', NULL, NULL, NULL, FALSE, 'https://github.com/MutantCacti/seasons-game'),
  (14, 'shelf', NULL, NULL, '[{"src": "/shots/shelf.webp", "alt": "The shelf message bar with three items"}]', FALSE, 'https://github.com/MutantCacti/shelf'),
  (15, 'mlql', NULL, NULL, '[{"src": "/shots/mlql.webp", "alt": "A graph of cells beside plots of cell and edge counts"}]', FALSE, 'https://github.com/MutantCacti/mlql'),
  (16, 'graph', NULL, NULL, NULL, FALSE, 'https://github.com/MutantCacti/graph'),
  (17, 'graph-turing', NULL, NULL, NULL, FALSE, 'https://github.com/MutantCacti/graph-turing'),
  (18, 'city', NULL, NULL, NULL, FALSE, 'https://github.com/MutantCacti/city'),
  (19, 'cells', NULL, NULL, NULL, FALSE, 'https://github.com/MutantCacti/cells'),
  (20, 'varroa-mite-counter', NULL, NULL, NULL, FALSE, 'https://github.com/tamrachan/varroa-mite-counter'),
  (21, 'mutantcacti', NULL, NULL, NULL, FALSE, 'https://github.com/MutantCacti/mutantcacti'),
  (22, 'O', NULL, NULL, NULL, FALSE, 'https://github.com/MutantCacti/O'),
  (23, 'edutracker', NULL, NULL, '[{"src": "/shots/edutracker.webp", "alt": "An Edutracker student page with a score chart"}]', FALSE, 'https://github.com/MutantCacti/edutracker'),
  (24, 'design', NULL, NULL, NULL, FALSE, 'https://github.com/standrewsvcs/design'),
  (25, 'gamejam', NULL, NULL, NULL, TRUE, 'https://github.com/standrewsvcs/gamejam'),
  (26, 'mitespotter-api', NULL, NULL, NULL, FALSE, 'https://github.com/standrewsvcs/mitespotter-api');

-- Order of what each ref lists below itself. Home's rows are the landing page: three cards, then the list.
INSERT INTO ref_down (ref_id, down_id, "order") VALUES
  (1, 2, 1),
  (1, 3, 2),
  (1, 5, 3),
  (1, 6, 4),
  (1, 14, 5),
  (1, 7, 6),
  (1, 8, 7),
  (1, 9, 8),
  (1, 10, 9),
  (6, 24, 1),
  (6, 25, 2),
  (6, 26, 3);

-- Each ref's parents, in order. The first parent that is not home is the 'in ...' line on its page.
INSERT INTO ref_up (ref_id, up_id, "order") VALUES
  (2, 1, 1),
  (3, 1, 1),
  (5, 1, 1),
  (6, 1, 1),
  (14, 1, 1),
  (7, 1, 1),
  (8, 1, 1),
  (9, 1, 1),
  (10, 1, 1),
  (24, 6, 1),
  (25, 6, 1),
  (26, 6, 1);
