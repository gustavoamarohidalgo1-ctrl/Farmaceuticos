const earthRadiusKm = 6371;

function toRad(value) {
  return (Number(value || 0) * Math.PI) / 180;
}

function distanceKm(from, to) {
  if (!from?.latitude || !from?.longitude || !to?.latitude || !to?.longitude) {
    return null;
  }
  const dLat = toRad(to.latitude - from.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const lat1 = toRad(from.latitude);
  const lat2 = toRad(to.latitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return Number((earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function pseudoCoordinate(address = "") {
  const text = String(address || "");
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return {
    latitude: Number((-12.08 + (hash % 5000) / 100000).toFixed(6)),
    longitude: Number((-77.04 + ((hash >>> 8) % 5000) / 100000).toFixed(6)),
    confidence: text ? 0.42 : 0
  };
}

function geocodeAddress(address) {
  const provider = process.env.MAPS_PROVIDER || "local";
  return {
    provider,
    address: String(address || ""),
    location: pseudoCoordinate(address),
    external: provider !== "local" && Boolean(process.env.MAPS_API_KEY)
  };
}

function optimizeRoute(origin, stops = []) {
  const pending = stops.map((stop) => ({
    ...stop,
    location: stop.location || pseudoCoordinate(stop.address)
  }));
  const ordered = [];
  let cursor = origin?.latitude && origin?.longitude ? origin : pending[0]?.location;
  while (pending.length) {
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    pending.forEach((stop, index) => {
      const distance = distanceKm(cursor, stop.location) ?? 999;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    const [next] = pending.splice(bestIndex, 1);
    ordered.push({
      ...next,
      distanceFromPreviousKm: bestDistance === Number.POSITIVE_INFINITY ? null : bestDistance
    });
    cursor = next.location;
  }
  const totalDistanceKm = ordered.reduce(
    (sum, stop) => sum + Number(stop.distanceFromPreviousKm || 0),
    0
  );
  return {
    provider: process.env.MAPS_PROVIDER || "local",
    totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
    estimatedMinutes: Math.max(Math.ceil((totalDistanceKm / 22) * 60), ordered.length ? 10 : 0),
    optimized: ordered,
    polyline: ordered.map((stop) => [stop.location.latitude, stop.location.longitude])
  };
}

module.exports = {
  distanceKm,
  geocodeAddress,
  optimizeRoute
};
