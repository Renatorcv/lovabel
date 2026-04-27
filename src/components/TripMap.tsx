import { useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, Polyline, Marker, useMap, CircleMarker } from "react-leaflet";
import L from "leaflet";
import truckIcon from "@/assets/truck-marker.png";

// Fix default marker icons for vite
import iconUrl from "leaflet/dist/images/marker-icon.png";
import iconRetina from "leaflet/dist/images/marker-icon-2x.png";
import shadowUrl from "leaflet/dist/images/marker-shadow.png";
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl: iconRetina, shadowUrl });

const truckMarker = L.icon({
  iconUrl: truckIcon,
  iconSize: [38, 38],
  iconAnchor: [19, 19],
  className: "truck-marker",
});

type LatLng = { lat: number; lng: number };

interface Props {
  /** Rota planejada (do OSRM) — array [lng,lat] */
  plannedRoute?: [number, number][];
  /** Pontos GPS percorridos (em ordem) */
  traveled?: LatLng[];
  /** Posição atual do veículo */
  current?: LatLng | null;
  origin?: LatLng | null;
  destination?: LatLng | null;
  height?: string;
  follow?: boolean;
}

function FollowMarker({ pos, follow }: { pos: LatLng | null; follow: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (follow && pos) map.panTo([pos.lat, pos.lng], { animate: true, duration: 0.5 });
  }, [pos, follow, map]);
  return null;
}

function FitBounds({ points }: { points: LatLng[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length < 2) return;
    const b = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(b, { padding: [40, 40] });
  }, [points.length]); // eslint-disable-line
  return null;
}

export default function TripMap({
  plannedRoute = [],
  traveled = [],
  current,
  origin,
  destination,
  height = "60vh",
  follow = false,
}: Props) {
  const initialCenter: [number, number] = useMemo(() => {
    if (current) return [current.lat, current.lng];
    if (traveled.length) return [traveled[0].lat, traveled[0].lng];
    if (origin) return [origin.lat, origin.lng];
    if (plannedRoute.length) return [plannedRoute[0][1], plannedRoute[0][0]];
    return [-29.755, -57.085]; // Uruguaiana fallback
  }, [current, traveled, origin, plannedRoute]);

  const allPts: LatLng[] = useMemo(() => {
    const arr: LatLng[] = [];
    if (origin) arr.push(origin);
    if (destination) arr.push(destination);
    plannedRoute.forEach(([lng, lat]) => arr.push({ lat, lng }));
    traveled.forEach((p) => arr.push(p));
    if (current) arr.push(current);
    return arr;
  }, [origin, destination, plannedRoute, traveled, current]);

  return (
    <div style={{ height, width: "100%" }} className="rounded-xl overflow-hidden border">
      <MapContainer center={initialCenter} zoom={14} style={{ height: "100%", width: "100%" }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {plannedRoute.length > 1 && (
          <Polyline
            positions={plannedRoute.map(([lng, lat]) => [lat, lng] as [number, number])}
            pathOptions={{ color: "#2563eb", weight: 5, opacity: 0.55, dashArray: "6 8" }}
          />
        )}
        {traveled.length > 1 && (
          <Polyline
            positions={traveled.map((p) => [p.lat, p.lng] as [number, number])}
            pathOptions={{ color: "#059669", weight: 5, opacity: 0.95 }}
          />
        )}
        {origin && (
          <CircleMarker center={[origin.lat, origin.lng]} radius={8} pathOptions={{ color: "#16a34a", fillColor: "#16a34a", fillOpacity: 1 }} />
        )}
        {destination && (
          <CircleMarker center={[destination.lat, destination.lng]} radius={8} pathOptions={{ color: "#dc2626", fillColor: "#dc2626", fillOpacity: 1 }} />
        )}
        {current && <Marker position={[current.lat, current.lng]} icon={truckMarker} />}
        {!follow && <FitBounds points={allPts} />}
        <FollowMarker pos={current ?? null} follow={follow} />
      </MapContainer>
    </div>
  );
}
