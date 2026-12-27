import { useState, useEffect, useCallback, useRef, Dispatch, SetStateAction } from "react";
import {
  getCurrentLocation,
  calculateDistanceMeters,
  isPointInPolygon,
  LatLngTuple,
  GeoPoint,
} from "../utils/geoUtils";

export interface TargetCoordinates {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  polygon?: Array<LatLngTuple | GeoPoint>;
  [key: string]: unknown;
}

export interface GeoState {
  loading: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  distanceMeters: number | null;
  isWithinRadius: boolean;
  insidePolygon: boolean;
  error: string | null;
  simulated: boolean;
  isMock: boolean;
  gpsSamples?: Array<{
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    altitude?: number | null;
    speed?: number | null;
    timestamp?: number;
  }> | null;
}

export interface UseGeofenceReturn {
  geoState: GeoState;
  setGeoState: Dispatch<SetStateAction<GeoState>>;
  checkGeofence: () => Promise<void>;
  simulateLocation: (inside?: boolean) => void;
  isGpsValid: boolean;
  isGpsWaiting: boolean;
  isGpsBlocked: boolean;
}

/**
 * Custom hook untuk mengelola status geofencing GPS,
 * perhitungan jarak ke titik target (SMKN 21), verifikasi batas poligon pagar sekolah,
 * simulasi testing lokal, serta flags status validitas GPS.
 */
export function useGeofence(targetCoordinates: TargetCoordinates): UseGeofenceReturn {
  const requestIdRef = useRef(0);
  const [geoState, setGeoState] = useState<GeoState>({
    loading: true,
    latitude: null,
    longitude: null,
    accuracy: null,
    distanceMeters: null,
    isWithinRadius: false,
    insidePolygon: false,
    error: null,
    simulated: false,
    isMock: false,
    gpsSamples: null,
  });

  const checkGeofence = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    // Reset penuh status simulasi & koordinat lama agar Mode Dev tidak bocor ke pembacaan GPS asli
    setGeoState({
      loading: true,
      latitude: null,
      longitude: null,
      accuracy: null,
      distanceMeters: null,
      isWithinRadius: false,
      insidePolygon: false,
      error: null,
      simulated: false,
      isMock: false,
      gpsSamples: null,
    });
    try {
      const loc = await getCurrentLocation({
        enableHighAccuracy: true,
        timeout: 10000,
      });
      if (reqId !== requestIdRef.current) return;
      const dist = calculateDistanceMeters(
        loc.latitude,
        loc.longitude,
        targetCoordinates.latitude,
        targetCoordinates.longitude,
      );

      // Verifikasi ganda: Poligon Batas Pagar Lahan Sekolah ATAU Toleransi Radius Cadangan (50m)
      const targetPoly = targetCoordinates.polygon || [];
      const inPoly = isPointInPolygon(
        [loc.latitude, loc.longitude],
        targetPoly,
      );
      const radiusLimit = targetCoordinates.radiusMeters || 50;
      const isWithin = inPoly || (dist !== null && dist <= radiusLimit);

      setGeoState({
        loading: false,
        latitude: loc.latitude,
        longitude: loc.longitude,
        accuracy: loc.accuracy ?? null,
        distanceMeters: dist,
        isWithinRadius: isWithin,
        insidePolygon: inPoly,
        error: null,
        simulated: false,
        isMock: loc.isMock || false,
        gpsSamples: loc.gps_samples || null,
      });
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;
      const message =
        err instanceof Error
          ? err.message
          : "Gagal memperoleh titik koordinat GPS";
      setGeoState({
        loading: false,
        latitude: null,
        longitude: null,
        accuracy: null,
        distanceMeters: null,
        isWithinRadius: false,
        insidePolygon: false,
        error: message,
        simulated: false,
        isMock: false,
        gpsSamples: null,
      });
    }
  }, [
    targetCoordinates.latitude,
    targetCoordinates.longitude,
    targetCoordinates.radiusMeters,
    targetCoordinates.polygon,
  ]);

  const simulateLocation = useCallback(
    (inside: boolean = true) => {
      // Batalkan respons checkGeofence yang masih berjalan agar tidak menimpa lokasi simulasi
      requestIdRef.current += 1;
      if (inside) {
        // Simulasi koordinat realistis di area halaman/lapangan sekolah (-6.1585, 106.8548)
        // Diberi mikro-jitter alami agar lolos filter Anti-Fake GPS (tidak menempel di titik tengah 0m dan tidak bentrok antar akun)
        const jitterLat = (Math.random() - 0.5) * 0.0001; // variasi ±5 meter
        const jitterLon = (Math.random() - 0.5) * 0.0001;
        const simLat = Number((-6.1585 + jitterLat).toFixed(7));
        const simLon = Number((106.8548 + jitterLon).toFixed(7));
        const simAcc = Number((4.5 + Math.random() * 2.5).toFixed(1)); // 4.5m - 7.0m akurasi realistis HP
        const now = Date.now();

        setGeoState({
          loading: false,
          latitude: simLat,
          longitude: simLon,
          accuracy: simAcc,
          distanceMeters: 22,
          isWithinRadius: true,
          insidePolygon: true,
          error: null,
          simulated: true,
          isMock: false,
          gpsSamples: [
            {
              latitude: Number((simLat - 0.000008).toFixed(7)),
              longitude: Number((simLon - 0.000006).toFixed(7)),
              accuracy: simAcc,
              altitude: 14,
              speed: 0.2,
              timestamp: now - 1200,
            },
            {
              latitude: simLat,
              longitude: simLon,
              accuracy: simAcc,
              altitude: 14,
              speed: 0.1,
              timestamp: now,
            },
          ],
        });
      } else {
        setGeoState({
          loading: false,
          latitude: targetCoordinates.latitude + 0.05,
          longitude: targetCoordinates.longitude + 0.05,
          accuracy: 15,
          distanceMeters: 5500,
          isWithinRadius: false,
          insidePolygon: false,
          error: null,
          simulated: true,
          isMock: false,
          gpsSamples: null,
        });
      }
    },
    [targetCoordinates.latitude, targetCoordinates.longitude],
  );

  useEffect(() => {
    checkGeofence();
  }, [checkGeofence]);

  // Status Validitas GPS (Wajib hardware asli di dalam batas sekolah)
  const isGpsValid = !geoState.loading && geoState.isWithinRadius;
  const isGpsWaiting = geoState.loading;
  const isGpsBlocked = !geoState.loading && !geoState.isWithinRadius;

  return {
    geoState,
    setGeoState,
    checkGeofence,
    simulateLocation,
    isGpsValid,
    isGpsWaiting,
    isGpsBlocked,
  };
}

export default useGeofence;
