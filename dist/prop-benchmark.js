// Aggregate errors from the published NFL sample week.
export const benchmark = {
  "source": "https://theoddsgap.com/api/prop-summary.csv?league=nfl",
  "from": "2026-10-19",
  "to": "2026-10-25",
  "retrieved": "2026-11-28T21:10:04.249Z",
  "stats": [
    {
      "label": "Passing yards",
      "n": 28,
      "mae": 54.92857142857143,
      "bias": 7.785714285714286
    },
    {
      "label": "Rushing yards",
      "n": 83,
      "mae": 18.957831325301203,
      "bias": 4.765060240963855
    },
    {
      "label": "Receiving yards",
      "n": 164,
      "mae": 21.573170731707318,
      "bias": 7.079268292682927
    },
    {
      "label": "Receptions",
      "n": 165,
      "mae": 1.4575757575757575,
      "bias": 0.22727272727272727
    }
  ]
};
