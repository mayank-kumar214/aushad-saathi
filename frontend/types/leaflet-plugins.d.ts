/* eslint-disable @typescript-eslint/no-explicit-any */

// Type declarations for leaflet plugins without bundled types

declare module "leaflet.heat" {
  import * as L from "leaflet"

  namespace L {
    function heatLayer(
      data: Array<[number, number, number]>,
      options?: {
        radius?: number
        blur?: number
        maxZoom?: number
        max?: number
        gradient?: Record<number, string>
      }
    ): L.Layer
  }
}

declare module "leaflet.markercluster" {
  import * as L from "leaflet"

  namespace L {
    class MarkerClusterGroup extends L.LayerGroup {
      constructor(options?: {
        chunkedLoading?: boolean
        maxClusterRadius?: number
        spiderfyOnMaxZoom?: boolean
        showCoverageOnHover?: boolean
        zoomToBoundsOnClick?: boolean
        iconCreateFunction?: (cluster: any) => L.DivIcon
      })
      addLayer(layer: L.Layer): this
      removeLayer(layer: L.Layer): this
      getChildCount(): number
      getAllChildMarkers(): L.Marker[]
    }
  }
}
