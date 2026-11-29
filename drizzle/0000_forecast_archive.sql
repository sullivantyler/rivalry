CREATE TABLE forecast_archive (
  id TEXT PRIMARY KEY NOT NULL,
  season INTEGER NOT NULL,
  kind TEXT NOT NULL,
  created TEXT NOT NULL,
  kickoff TEXT NOT NULL,
  payload TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX forecast_archive_recency ON forecast_archive(season, created);
