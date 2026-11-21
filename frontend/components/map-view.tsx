"use client"

import { useEffect, useRef, useMemo } from "react"
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMap,
  LayersControl,
} from "react-leaflet"
import "leaflet/dist/leaflet.css"
import "leaflet.markercluster/dist/MarkerCluster.css"
import "leaflet.markercluster/dist/MarkerCluster.Default.css"
import L from "leaflet"
import "leaflet.markercluster"
import "leaflet.heat"

// ── Types ───────────────────────────────────────────────────────────

export type MapPoint = {
  facility_code: string
  name: string
  facility_type: string
  district?: string | null
  state_code?: string | null
  latitude: number
  longitude: number
  beds_total?: number
  operational_status?: string
  status?: string
  days_of_cover?: number | null
  stock_out?: string[]
  stock_low?: string[]
  medicines_tracked?: number
}

export type MapViewMode = "markers" | "heatmap" | "both"

// ── Colour palettes ─────────────────────────────────────────────────

const COLOR_BY_STATUS: Record<string, string> = {
  OUT: "#dc2626",   // red-600
  LOW: "#f59e0b",   // amber-500
  OK: "#16a34a",    // green-600
}

const COLOR_BY_TYPE: Record<string, string> = {
  DW: "#dc2626",    // red — Drug Warehouse
  CHC: "#2563eb",   // blue — Community Health Centre
  PHC: "#16a34a",   // green — Primary Health Centre
}

const TYPE_LABELS: Record<string, string> = {
  DW: "Drug Warehouse",
  CHC: "Community Health Centre",
  PHC: "Primary Health Centre",
}

// ── Heatmap layer ───────────────────────────────────────────────────

function HeatmapLayer({
  points,
  radius = 25,
  blur = 15,
  maxZoom = 10,
}: {
  points: MapPoint[]
  radius?: number
  blur?: number
  maxZoom?: number
}) {
  const map = useMap()

  useEffect(() => {
    const heatData: [number, number, number][] = points
      .filter(
        (p) =>
          typeof p.latitude === "number" &&
          typeof p.longitude === "number" &&
          Number.isFinite(p.latitude) &&
          Number.isFinite(p.longitude)
      )
      .map((p) => {
        // Weight: OUT=1.0, LOW=0.5, OK=0.1
        const w =
          p.status === "OUT" ? 1.0 : p.status === "LOW" ? 0.5 : 0.1
        return [p.latitude, p.longitude, w] as [number, number, number]
      })

    if (heatData.length === 0) return undefined

    // Degrade gracefully: if the leaflet.heat plugin ever fails to load, keep
    // the rest of the map working instead of crashing the whole page.
    let heat: L.Layer | null = null
    try {
      heat = (L as any).heatLayer(heatData, {
        radius,
        blur,
        maxZoom,
        max: 1.0,
        gradient: {
          0.2: "#16a34a",
          0.5: "#f59e0b",
          0.8: "#dc2626",
          1.0: "#7f1d1d",
        },
      }).addTo(map)
    } catch {
      return undefined
    }

    return () => {
      if (heat) map.removeLayer(heat)
    }
  }, [map, points, radius, blur, maxZoom])

  return null
}

// ── Cluster layer ───────────────────────────────────────────────────

function ClusterLayer({ points }: { points: MapPoint[] }) {
  const map = useMap()
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null)

  useEffect(() => {
    if (!map) return

    // Remove previous layer
    if (clusterRef.current) {
      map.removeLayer(clusterRef.current)
    }

    let cluster: any
    try {
      cluster = (L as any).markerClusterGroup({
        chunkedLoading: true,
        maxClusterRadius: 50,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: true,
        iconCreateFunction: (inst: any) => {
          const count = inst.getChildCount()
          let size = "small"
          let dim = 36
          if (count > 100) {
            size = "large"
            dim = 52
          } else if (count > 10) {
            size = "medium"
            dim = 44
          }
          return L.divIcon({
            html: `<div style="
            width:${dim}px;height:${dim}px;
            display:flex;align-items:center;justify-content:center;
            border-radius:50%;
            background:rgba(15,58,95,0.85);
            color:#fff;font-size:${size === "large" ? 14 : 12}px;
            font-weight:600;border:2px solid rgba(255,255,255,0.9);
            box-shadow:0 2px 8px rgba(0,0,0,0.3);
          ">${count}</div>`,
            className: "",
            iconSize: [dim, dim],
            iconAnchor: [dim / 2, dim / 2],
          })
        },
      })
    } catch {
      // Cluster plugin unavailable — drop out so plain markers still render.
      return undefined
    }

    for (const p of points) {
      if (
        typeof p.latitude !== "number" ||
        typeof p.longitude !== "number" ||
        !Number.isFinite(p.latitude) ||
        !Number.isFinite(p.longitude)
      )
        continue

      const color = COLOR_BY_STATUS[p.status || ""] || "#6b7280"
      const typeColor = COLOR_BY_TYPE[p.facility_type] || "#6b7280"
      const markerSize = p.status === "OUT" ? 10 : p.status === "LOW" ? 8 : 6

      const marker = L.circleMarker([p.latitude, p.longitude], {
        radius: markerSize,
        color: typeColor,
        weight: 2,
        fillColor: color,
        fillOpacity: 0.85,
      })

      // Build popup content
      const popupHtml = buildPopupHtml(p)
      marker.bindPopup(popupHtml, {
        maxWidth: 280,
        className: "facility-popup",
      })

      cluster.addLayer(marker)
    }

    map.addLayer(cluster)
    clusterRef.current = cluster

    return () => {
      if (clusterRef.current) {
        map.removeLayer(clusterRef.current)
        clusterRef.current = null
      }
    }
  }, [map, points])

  return null
}

// ── Popup HTML builder ──────────────────────────────────────────────

function buildPopupHtml(p: MapPoint): string {
  const statusColor =
    p.status === "OUT"
      ? "#dc2626"
      : p.status === "LOW"
        ? "#f59e0b"
        : p.status === "OK"
          ? "#16a34a"
          : "#6b7280"
  const typeColor = COLOR_BY_TYPE[p.facility_type] || "#6b7280"
  const typeLabel = TYPE_LABELS[p.facility_type] || p.facility_type
  const statusLabel =
    p.status === "OUT"
      ? "STOCK OUT"
      : p.status === "LOW"
        ? "LOW STOCK"
        : p.status === "OK"
          ? "OK"
          : "Unknown"

  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;min-width:220px;max-width:280px;">
      <div style="display:flex;align-items:start;gap:8px;margin-bottom:8px;">
        <div style="
          width:10px;height:10px;border-radius:50%;
          background:${typeColor};margin-top:5px;flex-shrink:0;
          border:2px solid ${typeColor};
        "></div>
        <div>
          <div style="font-weight:600;font-size:14px;line-height:1.3;color:#0f172a;">
            ${p.name || "Unknown Facility"}
          </div>
          <div style="font-size:11px;color:#64748b;font-family:monospace;margin-top:2px;">
            ${p.facility_code} · ${typeLabel}
          </div>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
        <span style="
          display:inline-block;padding:2px 8px;border-radius:4px;
          font-size:11px;font-weight:600;
          background:${statusColor}15;color:${statusColor};
          border:1px solid ${statusColor}30;
        ">${statusLabel}</span>
        ${p.district ? `<span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:11px;background:#f1f5f9;color:#475569;">${p.district}${p.state_code ? `, ${p.state_code}` : ""}</span>` : ""}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:12px;color:#334155;">
        ${p.beds_total != null ? `<div><span style="color:#94a3b8;">Beds:</span> ${p.beds_total}</div>` : ""}
        ${p.medicines_tracked != null ? `<div><span style="color:#94a3b8;">Meds:</span> ${p.medicines_tracked}</div>` : ""}
        ${p.days_of_cover != null ? `<div><span style="color:#94a3b8;">Cover:</span> ${p.days_of_cover}d</div>` : ""}
        ${p.operational_status ? `<div><span style="color:#94a3b8;">Status:</span> ${p.operational_status}</div>` : ""}
      </div>

      ${
        p.stock_out && p.stock_out.length > 0
          ? `<div style="margin-top:6px;padding:4px 8px;background:#fef2f2;border-radius:4px;font-size:11px;color:#dc2626;">
              <strong>Out:</strong> ${p.stock_out.slice(0, 5).join(", ")}${p.stock_out.length > 5 ? ` +${p.stock_out.length - 5} more` : ""}
            </div>`
          : ""
      }
      ${
        p.stock_low && p.stock_low.length > 0
          ? `<div style="margin-top:4px;padding:4px 8px;background:#fffbeb;border-radius:4px;font-size:11px;color:#d97706;">
              <strong>Low:</strong> ${p.stock_low.slice(0, 5).join(", ")}${p.stock_low.length > 5 ? ` +${p.stock_low.length - 5} more` : ""}
            </div>`
          : ""
      }
    </div>
  `
}

// ── Auto-fit bounds ─────────────────────────────────────────────────

function FitBounds({ points }: { points: MapPoint[] }) {
  const map = useMap()

  useEffect(() => {
    const valid = points.filter(
      (p) =>
        typeof p.latitude === "number" &&
        typeof p.longitude === "number" &&
        Number.isFinite(p.latitude) &&
        Number.isFinite(p.longitude)
    )
    if (valid.length === 0) return

    const bounds = L.latLngBounds(
      valid.map((p) => [p.latitude, p.longitude] as [number, number])
    )
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 })
  }, [map, points])

  return null
}

// ── Main map component ──────────────────────────────────────────────

export default function MapView({
  points,
  mode = "both",
  height = "calc(100vh - 180px)",
}: {
  points: MapPoint[]
  mode?: MapViewMode
  height?: string
}) {
  const withCoords = useMemo(
    () =>
      points.filter(
        (p) =>
          typeof p.latitude === "number" &&
          typeof p.longitude === "number" &&
          Number.isFinite(p.latitude) &&
          Number.isFinite(p.longitude)
      ),
    [points]
  )

  // Default center: centroid of valid points, fallback to India center
  const center = useMemo<[number, number]>(() => {
    if (withCoords.length === 0) return [20.5937, 78.9629] // India center
    const lat = withCoords.reduce((s, p) => s + p.latitude, 0) / withCoords.length
    const lng = withCoords.reduce((s, p) => s + p.longitude, 0) / withCoords.length
    return [lat, lng]
  }, [withCoords])

  const showMarkers = mode === "markers" || mode === "both"
  const showHeat = mode === "heatmap" || mode === "both"

  return (
    <div className="space-y-3">
      <div
        className="w-full overflow-hidden rounded-lg border border-border"
        style={{ height }}
      >
        <MapContainer
          center={center}
          zoom={5}
          scrollWheelZoom
          className="h-full w-full"
          style={{ background: "#e5e7eb" }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | &copy; <a href="https://carto.com/attributions">CARTO</a>'
            url={`https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${process.env.NEXT_PUBLIC_CARTO_API_KEY || "cb1_3k8f_1_101ed6ad81174f107811da99"}`}
            subdomains="abcd"
            maxZoom={20}
          />

          <LayersControl position="topright">
            <LayersControl.Overlay checked name="Facilities (clustered)">
              {showMarkers && <ClusterLayer points={withCoords} />}
            </LayersControl.Overlay>
            <LayersControl.Overlay checked name="Stock heatmap">
              {showHeat && <HeatmapLayer points={withCoords} />}
            </LayersControl.Overlay>
          </LayersControl>

          <FitBounds points={withCoords} />
        </MapContainer>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="font-medium">Status:</span>
        <Legend color="#dc2626" label="Stock out" />
        <Legend color="#f59e0b" label="Low stock" />
        <Legend color="#16a34a" label="Adequately stocked" />
        <span className="mx-1 text-border">|</span>
        <span className="font-medium">Type:</span>
        <Legend color="#dc2626" label="DW" shape="square" />
        <Legend color="#2563eb" label="CHC" shape="square" />
        <Legend color="#16a34a" label="PHC" shape="square" />
        <span className="ml-auto text-muted-foreground">
          {withCoords.length.toLocaleString()} facilities with coordinates
        </span>
      </div>
    </div>
  )
}

// ── Legend helper ────────────────────────────────────────────────────

function Legend({
  color,
  label,
  shape = "circle",
}: {
  color: string
  label: string
  shape?: "circle" | "square"
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`h-3 w-3 ${shape === "circle" ? "rounded-full" : "rounded-sm"}`}
        style={{ background: color }}
      />
      {label}
    </span>
  )
}
