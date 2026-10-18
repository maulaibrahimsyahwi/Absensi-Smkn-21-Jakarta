import { useState, useEffect, useCallback, Dispatch, SetStateAction } from "react";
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
    setGeoState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const loc = await getCurrentLocation({
        enableHighAccuracy: true,
        timeout: 10000,
      });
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
      const message = err instanceof Error ? err.message : "Gagal memperoleh titik koordinat GPS";
      setGeoState((prev) => ({
        ...prev,
        loading: false,
        error: message,
      }));
    }
  }, [
    targetCoordinates.latitude,
    targetCoordinates.longitude,
    targetCoordinates.radiusMeters,
    targetCoordinates.polygon,
  ]);

  const simulateLocation = useCallback(
    (inside: boolean = true) => {
      if (inside) {
        setGeoState({
          loading: false,
          latitude: targetCoordinates.latitude,
          longitude: targetCoordinates.longitude,
          accuracy: 8,
          distanceMeters: 5,
          isWithinRadius: true,
          insidePolygon: true,
          error: null,
          simulated: true,
          isMock: false,
          gpsSamples: [
            {
              latitude: targetCoordinates.latitude,
              longitude: targetCoordinates.longitude,
              accuracy: 8,
              altitude: 12,
              speed: 0,
              timestamp: Date.now(),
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
