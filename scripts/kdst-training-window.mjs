// Select chronological, expanding training windows from the seasons actually
// present in the dataset. The latest forecast season is never used as its own
// validation season.
export function kdstTrainingWindows(games, upcoming = []) {
  const seasons = games.map((game) => Number(game.season)).filter(Number.isInteger);
  const futureSeasons = upcoming
    .filter((game) => !game.final)
    .map((game) => Number(game.season))
    .filter(Number.isInteger);
  const forecastSeason = futureSeasons.length
    ? Math.max(...futureSeasons)
    : Math.max(...seasons, 0) + 1;
  const validationSeason = forecastSeason - 1;
  const validationTrainThrough = validationSeason - 1;

  if (!seasons.length || validationTrainThrough < Math.min(...seasons)) {
    throw new Error('Not enough completed historical seasons for chronological validation.');
  }

  return {
    forecastSeason,
    validationSeason,
    validationTrainThrough,
    finalTrainThrough: validationSeason,
  };
}
