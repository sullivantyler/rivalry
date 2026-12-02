CREATE TABLE IF NOT EXISTS game_line_history (
  season INTEGER,
  game TEXT,
  observed TEXT,
  payload TEXT,
  PRIMARY KEY (season, game, observed)
);
