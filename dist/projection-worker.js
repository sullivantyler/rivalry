import { projectionPlan } from "./projections.js";
self.onmessage = ({ data }) => {
  try {
    self.postMessage({
      result: projectionPlan(data.data, data.id, data.points, data.week),
    });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
