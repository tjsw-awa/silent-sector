// BlueSea 2D · collision helpers working in tile-cell units (1 unit = 1 tile).
export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function circleRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = clamp(cx, rx, rx + rw);
  const ny = clamp(cy, ry, ry + rh);
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

/** Circle vs solid tiles. */
export function circleHitsMap(map, x, y, r) {
  const x0 = Math.floor(x - r);
  const x1 = Math.floor(x + r);
  const y0 = Math.floor(y - r);
  const y1 = Math.floor(y + r);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!map.isSolidTile(tx, ty)) continue;
      if (circleRect(x, y, r, tx, ty, 1, 1)) return true;
    }
  }
  return false;
}

/** Axis-separated circle movement (slide along walls). Returns new position + flags. */
export function moveCircle(map, x, y, dx, dy, r) {
  let nx = x;
  let ny = y;
  let hitX = false;
  let hitY = false;
  if (dx !== 0) {
    const tx = x + dx;
    if (circleHitsMap(map, tx, y, r)) hitX = true;
    else nx = tx;
  }
  if (dy !== 0) {
    const ty = y + dy;
    if (circleHitsMap(map, nx, ty, r)) hitY = true;
    else ny = ty;
  }
  return { x: nx, y: ny, hitX, hitY };
}

/** Line of sight between two points using solid tiles only. */
export function lineOfSight(map, x0, y0, x1, y1, step = 0.15) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return true;
  const n = Math.max(1, Math.ceil(dist / step));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (map.isSolidAt(x0 + dx * t, y0 + dy * t)) return false;
  }
  return true;
}

/** Distance along a ray until hitting a solid tile (or maxDist). */
export function raycastMap(map, ox, oy, dx, dy, maxDist, step = 0.08) {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  for (let d = step; d <= maxDist; d += step) {
    if (map.isSolidAt(ox + ux * d, oy + uy * d)) return Math.max(0, d - step);
  }
  return maxDist;
}

/** Point-in-circle helper. */
export function circleOverlap(x1, y1, r1, x2, y2, r2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const rr = r1 + r2;
  return dx * dx + dy * dy <= rr * rr;
}

export function aabbOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
