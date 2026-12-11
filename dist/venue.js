// One vocabulary for roof / venue conditions, shared by the game popout and the weather panel.
const LABELS = {
  dome: "Dome · indoors",
  closed: "Retractable roof closed · indoors",
  open: "Retractable roof open · outdoor conditions",
  outdoors: "Outdoors",
  outdoor: "Outdoors",
};
export const roofLabel = (roof) => (roof ? LABELS[String(roof).toLowerCase()] ?? "Roof status unverified" : null);
export const isIndoors = (roof) => ["dome", "closed"].includes(String(roof ?? "").toLowerCase());
