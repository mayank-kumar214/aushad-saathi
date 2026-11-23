"use client"

import { useEffect, useMemo } from "react"
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from "react-leaflet"
import "leaflet/dist/leaflet.css"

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

function FitBounds({ points }: { points: MapPoint[] }) {
  const map = useMap()
  useEffect(() => {
    const valid = points.filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude))
    if (!valid.length) return
    map.fitBounds(valid.map((point) => [point.latitude, point.longitude] as [number, number]), { padding: [32, 32], maxZoom: 10 })
  }, [map, points])
  return null
}

export default function MapView({
  points,
  mode = "both",
  height = "420px",
}: {
  points: MapPoint[]
  mode?: MapViewMode
  height?: string
}) {
  const valid = useMemo(
    () => points.filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude)),
    [points]
  )

  if (!valid.length) {
    return (
      <div className="flex h-[420px] items-center justify-center border border-hairline bg-surface-1 px-6 text-center">
        <div><p className="text-[16px] font-semibold">Map coordinates unavailable</p><p className="mt-2 text-[14px] text-ink-muted">Use the table fallback below for the current facility summary.</p></div>
      </div>
    )
  }

  const center: [number, number] = [
    valid.reduce((sum, point) => sum + point.latitude, 0) / valid.length,
    valid.reduce((sum, point) => sum + point.longitude, 0) / valid.length,
  ]

  return (
    <div className="overflow-hidden rounded-[8px] border border-hairline" style={{ height }}>
      <MapContainer center={center} zoom={5} style={{ height: "100%", width: "100%" }} scrollWheelZoom>
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={valid} />
        {mode !== "heatmap" && valid.map((point) => {
          const fill = point.status === "OUT" ? "var(--error)" : point.status === "LOW" ? "var(--warning)" : "var(--success)"
          const radius = point.status === "OUT" ? 10 : point.status === "LOW" ? 8 : 6
          return (
            <CircleMarker
              key={point.facility_code}
              center={[point.latitude, point.longitude]}
              radius={radius}
              pathOptions={{ color: "var(--primary)", weight: 2, fillColor: fill, fillOpacity: 0.9 }}
            >
              <Popup className="facility-popup">
                <div className="min-w-[220px] text-[12px] text-ink">
                  <p className="text-[14px] font-semibold">{point.name}</p>
                  <p className="text-ink-muted">{point.facility_code} · {point.facility_type}</p>
                  {point.district && <p className="text-ink-muted">{point.district}{point.state_code ? `, ${point.state_code}` : ""}</p>}
                  <div className="mt-2 border-t border-hairline pt-2">
                    <p>Status: {point.status === "OUT" ? "Stock out" : point.status === "LOW" ? "Low stock" : "Healthy"}</p>
                    {point.days_of_cover != null && <p>Days of cover: {point.days_of_cover}</p>}
                    {point.beds_total != null && <p>Beds: {point.beds_total}</p>}
                  </div>
                  <p className="mt-2 text-ink-muted">Source: {point.status ? "Simulated / derived" : "Facility register"}</p>
                </div>
              </Popup>
            </CircleMarker>
          )
        })}
      </MapContainer>
    </div>
  )
}
