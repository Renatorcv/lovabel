import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { haversineKm } from "@/lib/geo";

type LatLng = { lat: number; lng: number };
type Point = LatLng & { speed_kmh: number; captured_at: string; accuracy?: number; heading?: number };

interface Options {
  tripId: string | null;
  enabled: boolean;
  paused: boolean;
}

/**
 * Hook que captura GPS via watchPosition e:
 *  - persiste pontos no banco (trip_locations)
 *  - calcula distância acumulada, velocidade média/máxima
 *  - atualiza last_lat/lng e stats na tabela trips a cada 15s
 */
export function useTripTracker({ tripId, enabled, paused }: Options) {
  const [current, setCurrent] = useState<LatLng | null>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const [distanceKm, setDistanceKm] = useState(0);
  const [maxSpeed, setMaxSpeed] = useState(0);
  const [movingSeconds, setMovingSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const lastSyncRef = useRef<number>(0);
  const lastPointRef = useRef<Point | null>(null);
  const movingStartRef = useRef<number>(Date.now());
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || !tripId) return;
    if (!("geolocation" in navigator)) {
      setError("Geolocalização não suportada neste navegador.");
      return;
    }

    movingStartRef.current = Date.now();

    const id = navigator.geolocation.watchPosition(
      async (pos) => {
        if (paused) return;
        const speedKmh = pos.coords.speed && pos.coords.speed > 0 ? pos.coords.speed * 3.6 : 0;
        const point: Point = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          speed_kmh: Number(speedKmh.toFixed(2)),
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading ?? undefined,
          captured_at: new Date().toISOString(),
        };

        // Filtro: ignore se accuracy > 100m (muito impreciso)
        if (point.accuracy && point.accuracy > 100) return;

        // Distância vs último ponto
        let addedKm = 0;
        if (lastPointRef.current) {
          const d = haversineKm(lastPointRef.current, point);
          // ignora ruído < 5m
          if (d * 1000 < 5) return;
          addedKm = d;
        }

        lastPointRef.current = point;
        setCurrent({ lat: point.lat, lng: point.lng });
        setPoints((p) => [...p, point]);
        setDistanceKm((v) => v + addedKm);
        setMaxSpeed((v) => Math.max(v, point.speed_kmh));

        // Persistir ponto
        await supabase.from("trip_locations").insert({
          trip_id: tripId,
          lat: point.lat,
          lng: point.lng,
          speed_kmh: point.speed_kmh,
          accuracy: point.accuracy,
          heading: point.heading,
          captured_at: point.captured_at,
        });

        // Sync stats a cada 15s
        const now = Date.now();
        if (now - lastSyncRef.current > 15000) {
          lastSyncRef.current = now;
          const moving = Math.floor((now - movingStartRef.current) / 1000);
          setMovingSeconds(moving);
          await supabase
            .from("trips")
            .update({
              last_lat: point.lat,
              last_lng: point.lng,
              last_location_at: point.captured_at,
              distance_km: Number((distanceKm + addedKm).toFixed(2)),
              max_speed: Number(maxSpeed.toFixed(2)),
              moving_seconds: moving,
            })
            .eq("id", tripId);
        }
      },
      (err) => setError(err.message),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }
    );
    watchIdRef.current = id;

    return () => {
      if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, enabled, paused]);

  const avgSpeed = movingSeconds > 0 ? (distanceKm / (movingSeconds / 3600)) : 0;

  return { current, points, distanceKm, maxSpeed, movingSeconds, avgSpeed, error };
}
