import { useEffect, useRef } from 'react';
import { useMap } from '@vis.gl/react-google-maps';
import type { MapCircleOverlay, MapLatLng } from './types';
import { normalizeLatLng } from './utils/address-parser';

interface GoogleMapCircleProps {
  circle: MapCircleOverlay;
  onChange?: (updated: { center: MapLatLng; radiusMeters: number; id?: string }) => void;
}

export function GoogleMapCircle({ circle, onChange }: GoogleMapCircleProps) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.Circle) {
      return;
    }

    const instance = new google.maps.Circle({
      map,
      center: circle.center,
      radius: circle.radiusMeters,
      fillColor: circle.fillColor ?? '#0071e3',
      fillOpacity: circle.fillOpacity ?? 0.16,
      strokeColor: circle.strokeColor ?? '#0066cc',
      strokeWeight: circle.strokeWeight ?? 2,
      editable: Boolean(circle.editable),
      draggable: Boolean(circle.draggable),
    });

    circleRef.current = instance;

    const emitChange = () => {
      const c = instance.getCenter();
      if (!c) return;
      onChangeRef.current?.({
        id: circle.id,
        center: normalizeLatLng({ lat: c.lat(), lng: c.lng() }),
        radiusMeters: Math.round(instance.getRadius()),
      });
    };

    const listeners: google.maps.MapsEventListener[] = [];
    if (circle.editable || circle.draggable) {
      listeners.push(instance.addListener('radius_changed', emitChange));
      listeners.push(instance.addListener('center_changed', emitChange));
    }

    return () => {
      listeners.forEach((l) => l.remove());
      instance.setMap(null);
      circleRef.current = null;
    };
  }, [map, circle.id, circle.editable, circle.draggable]);

  // Sync controlled prop updates without recreating the instance
  useEffect(() => {
    const instance = circleRef.current;
    if (!instance) return;
    instance.setOptions({
      center: circle.center,
      radius: circle.radiusMeters,
      fillColor: circle.fillColor ?? '#0071e3',
      fillOpacity: circle.fillOpacity ?? 0.16,
      strokeColor: circle.strokeColor ?? '#0066cc',
      strokeWeight: circle.strokeWeight ?? 2,
    });
  }, [
    circle.center.lat,
    circle.center.lng,
    circle.radiusMeters,
    circle.fillColor,
    circle.fillOpacity,
    circle.strokeColor,
    circle.strokeWeight,
  ]);

  return null;
}
