import { trackCenterline, voxelVehicle } from './engine.mjs';

const tuple = (values) => `(${values.map((n) => Number(n.toFixed(6))).join(', ')})`;
const xml = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function exportUsd(vehicle, track) {
  const voxels = voxelVehicle(vehicle);
  const points = trackCenterline(track);
  const w = track.workshop;
  const cubes = [
    ['WorkshopPad', [w.x_m, w.y_m, -0.125], [w.length_m, w.width_m, 0.25], [0.14, 0.17, 0.21]],
    ['WorkshopRearWall', [w.x_m, w.y_m - w.width_m / 2, w.height_m / 2], [w.length_m, 0.25, w.height_m], [0.22, 0.29, 0.36]],
    ['WorkshopRoof', [w.x_m, w.y_m, w.height_m], [w.length_m, w.width_m, 0.25], [0.16, 0.21, 0.27]],
  ];
  const cubeText = cubes.map(([name, position, scale, color]) => `def Cube "${name}" {
    double size = 1
    double3 xformOp:translate = ${tuple(position)}
    double3 xformOp:scale = ${tuple(scale)}
    uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:scale"]
    color3f[] primvars:displayColor = [${tuple(color)}]
}`).join('\n');
  return `#usda 1.0
(
    defaultPrim = "DarbotTuner"
    metersPerUnit = 1
    upAxis = "Z"
)
def Xform "DarbotTuner" (
    customData = { string fidelity = "stylized_unvalidated_display_only" string provenance = "synthetic_offline_export" }
) {
${cubeText}
def BasisCurves "TrackCenterline" {
    uniform token type = "linear"
    uniform token wrap = "nonperiodic"
    int[] curveVertexCounts = [${points.length}]
    point3f[] points = [${points.map((p) => tuple([p.x_m, p.y_m, 0])).join(', ')}]
    float[] widths = [${track.lane_width_m}] (interpolation = "constant")
    color3f[] primvars:displayColor = [(0.16, 0.19, 0.22)]
}
def PointInstancer "DisplayVehicle" {
    rel prototypes = </DarbotTuner/DisplayVehicle/Prototypes/Cell>
    int[] protoIndices = [${voxels.cells.map(() => 0).join(', ')}]
    point3f[] positions = [${voxels.cells.map((c) => tuple(c.center_m)).join(', ')}]
    color3f[] primvars:displayColor = [${voxels.cells.map((c) => tuple(c.color_rgb)).join(', ')}] (interpolation = "vertex")
    def Scope "Prototypes" {
        def Cube "Cell" { double size = ${voxels.grid_m} }
    }
}
}
`;
}

export function exportPreview(vehicle, track) {
  const points = trackCenterline(track);
  const xs = points.map((p) => p.x_m);
  const ys = points.map((p) => p.y_m);
  const minX = Math.min(...xs, track.workshop.x_m - track.workshop.length_m / 2) - 16;
  const maxX = Math.max(...xs, track.workshop.x_m + track.workshop.length_m / 2) + 16;
  const minY = Math.min(...ys, track.workshop.y_m - track.workshop.width_m / 2) - 16;
  const maxY = Math.max(...ys, track.workshop.y_m + track.workshop.width_m / 2) + 16;
  const scale = Math.min(1050 / (maxX - minX), 540 / (maxY - minY));
  const sx = (x) => 70 + (x - minX) * scale;
  const sy = (y) => 650 - (y - minY) * scale;
  const line = points.map((p) => `${sx(p.x_m).toFixed(2)},${sy(p.y_m).toFixed(2)}`).join(' ');
  const colors = ['#44d4ce', '#8299ff', '#efb657', '#ff6c74', '#bf8cff', '#50ce93'];
  const labels = track.segments.map((s, i) => {
    const subset = points.filter((p) => p.segment_id === s.id);
    const p = subset[Math.floor(subset.length / 2)];
    return `<circle cx="${sx(p.x_m)}" cy="${sy(p.y_m)}" r="7" fill="${colors[i]}"/>
    <text x="${sx(p.x_m) + 10}" y="${sy(p.y_m) - 10}" fill="${colors[i]}" font-size="13">${xml(s.id)}</text>`;
  }).join('\n');
  const w = track.workshop;
  const garageX = sx(w.x_m - w.length_m / 2);
  const garageY = sy(w.y_m + w.width_m / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
<defs><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#21303d" stroke-width=".6"/></pattern></defs>
<rect width="1200" height="800" fill="#0d1721"/><rect x="32" y="105" width="1136" height="610" rx="22" fill="url(#grid)" stroke="#294152"/>
<g font-family="Segoe UI,Arial,sans-serif"><text x="48" y="53" fill="#f3f7fb" font-size="30" font-weight="700">DARBOT TUNER / OBD-BOT</text>
<text x="48" y="80" fill="#8da7b9" font-size="16">Oasis proving route · offline simulation · ${xml(vehicle.display_name)}</text>
<polyline points="${line}" fill="none" stroke="#334756" stroke-width="${track.lane_width_m * scale}" stroke-linejoin="round" stroke-linecap="round"/>
<polyline points="${line}" fill="none" stroke="#a0b1bd" stroke-width="1.5" stroke-dasharray="8 8"/>
${labels}
<rect x="${garageX}" y="${garageY}" width="${w.length_m * scale}" height="${w.width_m * scale}" fill="#153a48" stroke="#44d4ce" stroke-width="2"/>
<text x="${garageX}" y="${garageY + w.width_m * scale + 18}" fill="#44d4ce" font-size="13">3-bay tuner shop + telemetry lab</text>
<circle cx="${sx(0)}" cy="${sy(0)}" r="5" fill="#ffffff"/><text x="${sx(0) + 10}" y="${sy(0) + 20}" fill="#d9e6ee" font-size="13">START / traversal reset</text>
<text x="48" y="752" fill="#d9e6ee" font-size="15">Exact declared voxel grid; illustrative vehicle dimensions. Kinematic route, no measured tire/road/camera model.</text>
<text x="48" y="778" fill="#8da7b9" font-size="14">The skidpad is circular. The full route is open; restart is an explicit event. Synthetic data never enters live acquisition.</text></g>
</svg>`;
}
