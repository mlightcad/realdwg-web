import {
  AcGiContext,
  AcGiRenderMode,
  AcGiVisualStyleType,
  DEFAULT_ACGI_CONTEXT
} from '@mlightcad/graphic-interface'

import { acdbHostApplicationServices } from '../src/base'
import { AcDbDatabase } from '../src/database'
import {
  acdbPreferMeshWireframe,
  acdbResolveMeshDisplay
} from '../src/misc/AcDbVisualStyleDisplay'
import { AcDbVisualStyle } from '../src/object/AcDbVisualStyle'

const createWorkingDb = () => {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  return db
}

const rendererFor = (db: AcDbDatabase) => ({
  context: new AcGiContext({
    ...DEFAULT_ACGI_CONTEXT,
    database: db
  })
})

const applyStyle = (
  db: AcDbDatabase,
  description: string,
  type: AcGiVisualStyleType,
  renderMode: AcGiRenderMode
) => {
  const style = new AcDbVisualStyle()
  style.description = description
  style.type = type
  db.objects.visualStyle.setAt(description, style)
  const vport = db.ensureActiveVport()
  vport.visualStyleObjectId = style.objectId
  vport.renderMode = renderMode
  return style
}

describe('acdbResolveMeshDisplay', () => {
  it('defaults to wireframe when no viewport style is set', () => {
    const db = createWorkingDb()
    expect(acdbResolveMeshDisplay(rendererFor(db))).toEqual({
      kind: 'wireframe',
      lighting: 'none',
      faceQuality: 'smooth',
      specular: false
    })
    expect(acdbPreferMeshWireframe(rendererFor(db))).toBe(true)
  })

  it('maps Realistic to smooth Phong shading', () => {
    const db = createWorkingDb()
    applyStyle(
      db,
      'Realistic',
      AcGiVisualStyleType.Realistic,
      AcGiRenderMode.GOURAUD_SHADED
    )
    expect(acdbResolveMeshDisplay(rendererFor(db))).toEqual({
      kind: 'shaded',
      lighting: 'phong',
      faceQuality: 'smooth',
      specular: true
    })
  })

  it('maps Conceptual to Gooch and ShadesOfGray to gray', () => {
    const db = createWorkingDb()
    applyStyle(
      db,
      'Conceptual',
      AcGiVisualStyleType.Conceptual,
      AcGiRenderMode.GOURAUD_SHADED
    )
    expect(acdbResolveMeshDisplay(rendererFor(db)).lighting).toBe('gooch')

    applyStyle(
      db,
      'ShadesOfGray',
      AcGiVisualStyleType.ShadesOfGray,
      AcGiRenderMode.GOURAUD_SHADED
    )
    expect(acdbResolveMeshDisplay(rendererFor(db)).lighting).toBe('gray')
  })

  it('maps ShadedWithEdges to filled triangles plus edges', () => {
    const db = createWorkingDb()
    applyStyle(
      db,
      'Shaded with edges',
      AcGiVisualStyleType.ShadedWithEdges,
      AcGiRenderMode.GOURAUD_SHADED_WITH_WIREFRAME
    )
    expect(acdbResolveMeshDisplay(rendererFor(db))).toEqual({
      kind: 'shadedWithEdges',
      lighting: 'phong',
      faceQuality: 'smooth',
      specular: false
    })
    expect(acdbPreferMeshWireframe(rendererFor(db))).toBe(false)
  })

  it('maps Flat to per-face shading and FlatWithEdges to flat plus edges', () => {
    const db = createWorkingDb()
    applyStyle(db, 'Flat', AcGiVisualStyleType.Flat, AcGiRenderMode.FLAT_SHADED)
    expect(acdbResolveMeshDisplay(rendererFor(db))).toEqual({
      kind: 'shaded',
      lighting: 'phong',
      faceQuality: 'flat',
      specular: false
    })

    applyStyle(
      db,
      'FlatWithEdges',
      AcGiVisualStyleType.FlatWithEdges,
      AcGiRenderMode.FLAT_SHADED_WITH_WIREFRAME
    )
    expect(acdbResolveMeshDisplay(rendererFor(db)).kind).toBe('shadedWithEdges')
    expect(acdbResolveMeshDisplay(rendererFor(db)).faceQuality).toBe('flat')
  })

  it('treats custom per-face and unlit quality as flat shading', () => {
    const db = createWorkingDb()
    const style = applyStyle(
      db,
      'Mine',
      AcGiVisualStyleType.Custom,
      AcGiRenderMode.GOURAUD_SHADED
    )
    style.faceLightingQuality = 0
    expect(acdbResolveMeshDisplay(rendererFor(db)).faceQuality).toBe('flat')
    style.faceLightingQuality = 2
    expect(acdbResolveMeshDisplay(rendererFor(db)).faceQuality).toBe('smooth')
  })

  it('keeps Hidden on the filled path with flat faces', () => {
    const db = createWorkingDb()
    applyStyle(
      db,
      'Hidden',
      AcGiVisualStyleType.Hidden,
      AcGiRenderMode.HIDDEN_LINE
    )
    expect(acdbResolveMeshDisplay(rendererFor(db)).kind).toBe('shaded')
    expect(acdbPreferMeshWireframe(rendererFor(db))).toBe(false)
  })

  it('falls back to legacy renderMode when the visual style id is missing', () => {
    const db = createWorkingDb()
    const vport = db.ensureActiveVport()
    vport.visualStyleObjectId = undefined
    vport.renderMode = AcGiRenderMode.GOURAUD_SHADED_WITH_WIREFRAME
    expect(acdbResolveMeshDisplay(rendererFor(db)).kind).toBe('shadedWithEdges')
  })

  it('honours the is2dWireframe override', () => {
    const db = createWorkingDb()
    applyStyle(
      db,
      'Realistic',
      AcGiVisualStyleType.Realistic,
      AcGiRenderMode.GOURAUD_SHADED
    )
    const renderer = rendererFor(db)
    renderer.context.is2dWireframe = true
    expect(acdbResolveMeshDisplay(renderer).kind).toBe('wireframe')
  })

  it('keeps Realistic lighting when is2dWireframe is forced off', () => {
    const db = createWorkingDb()
    applyStyle(
      db,
      'Realistic',
      AcGiVisualStyleType.Realistic,
      AcGiRenderMode.GOURAUD_SHADED
    )
    const renderer = rendererFor(db)
    renderer.context.is2dWireframe = false
    expect(acdbResolveMeshDisplay(renderer)).toEqual({
      kind: 'shaded',
      lighting: 'phong',
      faceQuality: 'smooth',
      specular: true
    })
  })
})
