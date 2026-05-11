"use client";

import { useEffect, useRef } from "react";
import maplibregl, { LngLatBoundsLike, Map as MLMap } from "maplibre-gl";

/**
 * Minimal shape needed by the map. Both ParsedRoute (from gpx.ts) and
 * RouteForMap (from routes.ts, hydrated from a stored row) satisfy this.
 */
export interface MapRoute {
  bbox: [number, number, number, number] | null;
  trackPoints: { lat: number; lon: number; ele?: number | null }[];
  waypoints: {
    lat: number;
    lon: number;
    name: string;
    isControlPoint?: boolean;
  }[];
}

interface Props {
  route: MapRoute | null;
}

/**
 * MapLibre map with Swisstopo's national-map raster tiles as base layer.
 * Renders the route as a line plus waypoints with labels. Auto-fits to bbox.
 */
export default function RouteMap({ route }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MLMap | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          swisstopo: {
            type: "raster",
            tiles: [
              "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg",
            ],
            tileSize: 256,
            maxzoom: 18,
            attribution:
              '&copy; <a href="https://www.swisstopo.admin.ch/" target="_blank" rel="noreferrer">swisstopo</a>',
          },
        },
        layers: [{ id: "swisstopo-base", type: "raster", source: "swisstopo" }],
      },
      center: [8.2275, 46.8182],
      zoom: 7,
      minZoom: 5,
      maxZoom: 18,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !route) return;

    const apply = () => {
      const trackGeo = {
        type: "Feature" as const,
        properties: {},
        geometry: {
          type: "LineString" as const,
          coordinates: route.trackPoints.map((p) => [p.lon, p.lat]),
        },
      };

      const wptGeo = {
        type: "FeatureCollection" as const,
        features: route.waypoints.map((w, i) => ({
          type: "Feature" as const,
          properties: {
            name:
              w.name ||
              (i === 0
                ? "Start"
                : i === route.waypoints.length - 1
                  ? "Ziel"
                  : `WP ${i}`),
          },
          geometry: { type: "Point" as const, coordinates: [w.lon, w.lat] },
        })),
      };

      if (map.getSource("route-track")) {
        (map.getSource("route-track") as maplibregl.GeoJSONSource).setData(trackGeo);
      } else {
        map.addSource("route-track", { type: "geojson", data: trackGeo });
        map.addLayer({
          id: "route-track-line",
          type: "line",
          source: "route-track",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#dc2626",
            "line-width": 4,
            "line-opacity": 0.85,
          },
        });
      }

      if (map.getSource("route-waypoints")) {
        (map.getSource("route-waypoints") as maplibregl.GeoJSONSource).setData(wptGeo);
      } else {
        map.addSource("route-waypoints", { type: "geojson", data: wptGeo });
        map.addLayer({
          id: "route-waypoints-circle",
          type: "circle",
          source: "route-waypoints",
          paint: {
            "circle-radius": 6,
            "circle-color": "#fbbf24",
            "circle-stroke-color": "#1f2937",
            "circle-stroke-width": 2,
          },
        });
        map.addLayer({
          id: "route-waypoints-label",
          type: "symbol",
          source: "route-waypoints",
          layout: {
            "text-field": ["get", "name"],
            "text-size": 12,
            "text-offset": [0, 1.2],
            "text-anchor": "top",
          },
          paint: {
            "text-color": "#1f2937",
            "text-halo-color": "#ffffff",
            "text-halo-width": 1.5,
          },
        });
      }

      if (route.bbox) {
        const [minLon, minLat, maxLon, maxLat] = route.bbox;
        const bounds: LngLatBoundsLike = [
          [minLon, minLat],
          [maxLon, maxLat],
        ];
        map.fitBounds(bounds, { padding: 60, duration: 600 });
      }
    };

    if (map.isStyleLoaded()) apply();
    else map.once("load", apply);
  }, [route]);

  return <div ref={containerRef} className="h-full w-full max-w-full" />;
}
