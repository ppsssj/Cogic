import { getSmoothStepPath } from "reactflow";
const cases = [
  { sourceX: 0, sourceY: 0, sourcePosition: "bottom", targetX: 200, targetY: 300, targetPosition: "top" },
  { sourceX: 0, sourceY: 0, sourcePosition: "right", targetX: -150, targetY: 120, targetPosition: "left" },
  { sourceX: 10, sourceY: 10, sourcePosition: "bottom", targetX: 25, targetY: 20, targetPosition: "bottom" },
];
for (const c of cases) console.log(JSON.stringify(getSmoothStepPath({ ...(c as never), borderRadius: 18, offset: 30 }).slice(0, 3)));
