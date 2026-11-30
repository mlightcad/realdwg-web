import { AcGePoint2d, AcGePoint3d } from '@mlightcad/geometry-engine'

export enum AcGiRenderMode {
  OPTIMIZED_2D = 0, // classic 2D
  WIREFRAME = 1,
  HIDDEN_LINE = 2,
  FLAT_SHADED = 3,
  GOURAUD_SHADED = 4,
  FLAT_SHADED_WITH_WIREFRAME = 5,
  GOURAUD_SHADED_WITH_WIREFRAME = 6
}

/**
 * Visual style type (`AcGiVisualStyle::Type` / .NET `VisualStyleType`).
 *
 * Stored on `AcDbVisualStyle` as DXF group 70. AutoCAD 2007+ SHADEMODE /
 * VSCURRENT apply one of these named styles to the active viewport.
 */
export enum AcGiVisualStyleType {
  Flat = 0,
  FlatWithEdges = 1,
  Gouraud = 2,
  GouraudWithEdges = 3,
  /** 2D wireframe (2D graphics system) — default for classic drafting. */
  Wireframe2D = 4,
  /** 3D wireframe (3D graphics system). */
  Wireframe3D = 5,
  Hidden = 6,
  Basic = 7,
  Realistic = 8,
  Conceptual = 9,
  Custom = 10,
  Dim = 11,
  Brighten = 12,
  Thicken = 13,
  LinePattern = 14,
  FacePattern = 15,
  ColorChange = 16,
  FaceOnly = 17,
  EdgeOnly = 18,
  DisplayOnly = 19,
  JitterOff = 20,
  OverhangOff = 21,
  EdgeColorOff = 22,
  ShadesOfGray = 23,
  Sketchy = 24,
  XRay = 25,
  ShadedWithEdges = 26,
  Shaded = 27,
  EmptyStyle = 31
}

export enum AcGiOrthographicType {
  NON_ORTHOGRAPHIC = 0,
  TOP = 1,
  BOTTOM = 2,
  FRONT = 3,
  BACK = 4,
  LEFT = 5,
  RIGHT = 6
}

export enum AcGiDefaultLightingType {
  ONE_DISTANT_LIGHT = 0,
  TWO_DISTANT_LIGHTS = 1
}

export interface AcGiView {
  center: AcGePoint2d
  viewDirectionFromTarget: AcGePoint3d
  viewTarget: AcGePoint3d
  lensLength: number
  frontClippingPlane: number
  backClippingPlane: number
  viewHeight: number
  viewTwistAngle: number
  frozenLayers: string[]
  styleSheet: string
  renderMode: AcGiRenderMode
  viewMode: number
  ucsIconSetting: number
  ucsOrigin: AcGePoint3d
  ucsXAxis: AcGePoint3d
  ucsYAxis: AcGePoint3d
  orthographicType: AcGiOrthographicType
  shadePlotSetting: number
  shadePlotObjectId?: string
  visualStyleObjectId?: string
  isDefaultLightingOn: boolean
  defaultLightingType: AcGiDefaultLightingType
  brightness: number
  contrast: number
  ambientColor?: number
  /** View width divided by view height (VPORT DXF group 41). */
  aspectRatio?: number
}
