import {
  AcGeBox3d,
  AcGeMatrix3d,
  AcGePoint2d,
  AcGePoint3d,
  AcGeVector3d
} from '@mlightcad/geometry-engine'
import { AcGiLineWeight } from '@mlightcad/graphic-interface'

import {
  AcDbCloneDependencies,
  AcDbDxfFiler,
  acdbHostApplicationServices
} from '../src/base'
import {
  AcDbBlockTableRecord,
  AcDbDatabase,
  AcDbLayerTableRecord
} from '../src/database'
import { AcDbCircle, AcDbLine, AcDbPolyline, AcDbViewport } from '../src/entity'
import { acdbRestorePaperSpaceOverallViewportIds } from '../src/misc'
import { expectDetachedClone } from '../test-utils/cloneTestUtils'

const createDb = () => {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  return db
}

describe('AcDbViewport', () => {
  it('creates a detached clone with a new objectId', () => {
    expectDetachedClone(() => new AcDbViewport())
  })

  it('supports default values and all public getters/setters', () => {
    const viewport = new AcDbViewport()

    expect(AcDbViewport.typeName).toBe('Viewport')
    expect(viewport.dxfTypeName).toBe('VIEWPORT')
    expect(viewport.number).toBe(-1)
    expect(viewport.height).toBe(0)
    expect(viewport.width).toBe(0)
    expect(viewport.viewHeight).toBe(0)
    expect(viewport.centerPoint).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(viewport.viewCenter).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(viewport.viewTarget).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(viewport.viewTwistAngle).toBe(0)

    viewport.number = 2
    viewport.height = 8
    viewport.width = 12
    viewport.viewHeight = 24
    viewport.centerPoint = new AcGePoint3d(10, 20, 0)
    viewport.viewCenter = new AcGePoint3d(5, 6, 0)
    viewport.viewTarget = new AcGePoint3d(100, 200, 0)
    viewport.viewTwistAngle = Math.PI / 4

    expect(viewport.number).toBe(2)
    expect(viewport.height).toBe(8)
    expect(viewport.width).toBe(12)
    expect(viewport.viewHeight).toBe(24)
    expect(viewport.centerPoint).toMatchObject({ x: 10, y: 20, z: 0 })
    expect(viewport.viewCenter).toMatchObject({ x: 5, y: 6, z: 0 })
    expect(viewport.viewTarget).toMatchObject({ x: 100, y: 200, z: 0 })
    expect(viewport.viewTwistAngle).toBeCloseTo(Math.PI / 4)
  })

  it('returns geometricExtents and maps itself to AcGiViewport', () => {
    const db = createDb()
    const viewport = new AcDbViewport()
    viewport.number = 3
    viewport.width = 10
    viewport.height = 6
    viewport.viewHeight = 20
    viewport.centerPoint = new AcGePoint3d(2, 4, 0)
    viewport.viewCenter = new AcGePoint3d(1, 1, 0)
    db.tables.blockTable.modelSpace.appendEntity(viewport)

    expect(viewport.geometricExtents).toBeInstanceOf(AcGeBox3d)

    const giViewport = viewport.toGiViewport()
    expect(giViewport.id).toBe(viewport.objectId)
    expect(giViewport.groupId).toBe(db.tables.blockTable.modelSpace.objectId)
    expect(giViewport.number).toBe(3)
    expect(giViewport.width).toBe(10)
    expect(giViewport.height).toBe(6)
    expect(giViewport.viewHeight).toBe(20)
    expect(giViewport.centerPoint).toMatchObject({ x: 2, y: 4, z: 0 })
    expect(giViewport.viewCenter).toMatchObject({ x: 1, y: 1, z: 0 })
    expect(giViewport.viewTarget).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(giViewport.viewTwistAngle).toBe(0)
    expect(giViewport.frozenLayerIds).toEqual([])
    expect(giViewport.frozenLayers).toEqual([])
  })

  it('passes frozen layer ids and resolved names through toGiViewport', () => {
    const db = createDb()
    const layer = new AcDbLayerTableRecord({ name: 'DetailA' })
    db.tables.layerTable.add(layer)

    const viewport = new AcDbViewport()
    viewport.frozenLayerIds = [layer.objectId, 'missing-handle']
    db.tables.blockTable.modelSpace.appendEntity(viewport)

    const giViewport = viewport.toGiViewport()
    expect(giViewport.frozenLayerIds).toEqual([
      layer.objectId,
      'missing-handle'
    ])
    expect(giViewport.frozenLayers).toEqual(['DetailA'])

    const cloned = giViewport.clone()
    expect(cloned.frozenLayerIds).toEqual(giViewport.frozenLayerIds)
    expect(cloned.frozenLayers).toEqual(['DetailA'])
  })

  it('maps DCS view center through viewTarget into WCS viewBox', () => {
    const db = createDb()
    const viewport = new AcDbViewport()
    viewport.width = 420
    viewport.height = 296.6468489892975
    viewport.viewHeight = 8899.405469678924
    viewport.viewCenter = new AcGePoint3d(
      -1108628.2173647524,
      -354100.8830431862,
      0
    )
    viewport.viewTarget = new AcGePoint3d(
      1111867.66380098,
      300645.9460363481,
      -24329.16594455871
    )
    db.tables.blockTable.modelSpace.appendEntity(viewport)

    const giViewport = viewport.toGiViewport()
    const box = giViewport.viewBox
    const centerX = (box.min.x + box.max.x) / 2
    const centerY = (box.min.y + box.max.y) / 2

    expect(centerX).toBeCloseTo(3239.446436227532, 3)
    expect(centerY).toBeCloseTo(-53454.937006838096, 3)
    expect(box.max.x - box.min.x).toBeCloseTo(giViewport.viewWidth, 3)
    expect(box.max.y - box.min.y).toBeCloseTo(giViewport.viewHeight, 3)
  })

  it('returns geometricExtents and recomputes when centerPoint changes', () => {
    const viewport = new AcDbViewport()
    viewport.width = 10
    viewport.height = 6
    viewport.centerPoint = new AcGePoint3d(10, 20, 0)

    expect(viewport.geometricExtents.min).toMatchObject({ x: 5, y: 17, z: 0 })
    expect(viewport.geometricExtents.max).toMatchObject({ x: 15, y: 23, z: 0 })

    viewport.centerPoint = new AcGePoint3d(0, 0, 0)

    expect(viewport.geometricExtents.min).toMatchObject({ x: -5, y: -3, z: 0 })
    expect(viewport.geometricExtents.max).toMatchObject({ x: 5, y: 3, z: 0 })
  })

  it('transforms center/size/viewHeight and returns self', () => {
    const viewport = new AcDbViewport()
    viewport.centerPoint = new AcGePoint3d(1, 2, 0)
    viewport.width = 2
    viewport.height = 4
    viewport.viewHeight = 12

    expect(viewport.transformBy(new AcGeMatrix3d().makeScale(3, 2, 1))).toBe(
      viewport
    )
    expect(viewport.centerPoint).toMatchObject({ x: 3, y: 4, z: 0 })
    expect(viewport.width).toBeCloseTo(6)
    expect(viewport.height).toBeCloseTo(8)
    expect(viewport.viewHeight).toBeCloseTo(24)
  })

  it('keeps viewHeight unchanged when height is zero during transform', () => {
    const viewport = new AcDbViewport()
    viewport.centerPoint = new AcGePoint3d(1, 1, 0)
    viewport.width = 5
    viewport.height = 0
    viewport.viewHeight = 7

    viewport.transformBy(new AcGeMatrix3d().makeScale(2, 9, 1))

    expect(viewport.width).toBeCloseTo(10)
    expect(viewport.height).toBeCloseTo(0)
    expect(viewport.viewHeight).toBe(7)
  })

  describe('display methods', () => {
    it('treats MVIEW Off from status bit 131072', () => {
      const db = createDb()
      const viewport = new AcDbViewport()
      expect(viewport.isOn()).toBe(true)
      viewport.statusBitFlags = 131072
      expect(viewport.isOn()).toBe(false)
      db.tables.blockTable.modelSpace.appendEntity(viewport)
      expect(viewport.toGiViewport().viewportOff).toBe(true)
    })

    it('reads non-rectangular clipping from status bit 65536', () => {
      const viewport = new AcDbViewport()
      expect(viewport.isNonRectClipOn()).toBe(false)
      viewport.statusBitFlags = 65536
      expect(viewport.isNonRectClipOn()).toBe(true)
    })

    it('resolves a circular VPCLIP boundary and skips the rectangle', () => {
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const circle = new AcDbCircle(new AcGePoint3d(0, 0, 0), 5)
      paperSpace.appendEntity(circle)

      const viewport = new AcDbViewport()
      viewport.number = 2
      viewport.centerPoint = new AcGePoint3d(0, 0, 0)
      viewport.viewCenter = new AcGePoint3d(100, 100, 0)
      viewport.viewHeight = 20
      viewport.width = 12
      viewport.height = 10
      viewport.clippingBoundaryId = circle.objectId
      viewport.statusBitFlags = 65536
      paperSpace.appendEntity(viewport)

      const clip = viewport.resolveClipBoundary()
      expect(clip).toBeDefined()
      expect(clip!.length).toBeGreaterThanOrEqual(8)
      expect(viewport.isNonRectClipOn()).toBe(true)
      expect(viewport.shouldDrawRectangularBorder()).toBe(false)
      expect(viewport.containsClipPoint({ x: 0, y: 0 })).toBe(true)
      expect(viewport.containsClipPoint({ x: 20, y: 0 })).toBe(false)
      expect(viewport.distanceToClipBoundary({ x: 5, y: 0 })).toBeLessThan(0.5)
    })

    it('falls back to the rectangular border when the clip id is missing', () => {
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const viewport = new AcDbViewport()
      viewport.number = 2
      viewport.centerPoint = new AcGePoint3d(0, 0, 0)
      viewport.viewCenter = new AcGePoint3d(10, 10, 0)
      viewport.width = 8
      viewport.height = 6
      viewport.clippingBoundaryId = 'missing'
      viewport.statusBitFlags = 65536
      paperSpace.appendEntity(viewport)

      expect(viewport.isNonRectClipOn()).toBe(true)
      expect(viewport.resolveClipBoundary()).toBeUndefined()
      expect(viewport.shouldDrawRectangularBorder()).toBe(true)
      expect(viewport.containsClipPoint({ x: 0, y: 0 })).toBe(false)
      expect(viewport.distanceToClipBoundary({ x: 0, y: 0 })).toBe(
        Number.POSITIVE_INFINITY
      )
    })

    it('ignores open curves as clip boundaries', () => {
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const line = new AcDbLine(
        new AcGePoint3d(0, 0, 0),
        new AcGePoint3d(10, 0, 0)
      )
      paperSpace.appendEntity(line)

      const viewport = new AcDbViewport()
      viewport.number = 2
      viewport.centerPoint = new AcGePoint3d(0, 0, 0)
      viewport.viewCenter = new AcGePoint3d(10, 10, 0)
      viewport.width = 8
      viewport.height = 6
      viewport.clippingBoundaryId = line.objectId
      viewport.statusBitFlags = 65536
      paperSpace.appendEntity(viewport)

      expect(viewport.resolveClipBoundary()).toBeUndefined()
      expect(viewport.shouldDrawRectangularBorder()).toBe(true)
    })

    it('keeps polyline VPCLIP corners on the clip polygon', () => {
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const pline = new AcDbPolyline()
      const corners: Array<[number, number]> = [
        [0, 0],
        [6, 0],
        [8, 3],
        [6, 6],
        [0, 6],
        [-2, 3]
      ]
      corners.forEach(([x, y], i) =>
        pline.addVertexAt(i, new AcGePoint2d(x, y))
      )
      pline.closed = true
      paperSpace.appendEntity(pline)

      const viewport = new AcDbViewport()
      viewport.number = 2
      viewport.centerPoint = new AcGePoint3d(3, 3, 0)
      viewport.viewCenter = new AcGePoint3d(10, 10, 0)
      viewport.width = 12
      viewport.height = 10
      viewport.clippingBoundaryId = pline.objectId
      viewport.statusBitFlags = 65536
      paperSpace.appendEntity(viewport)

      expect(viewport.resolveClipBoundary()).toBeDefined()
      for (const [x, y] of corners) {
        expect(viewport.distanceToClipBoundary({ x, y })).toBeLessThan(1e-6)
      }
      expect(viewport.containsClipPoint({ x: 3, y: 3 })).toBe(true)
      expect(viewport.shouldDrawRectangularBorder()).toBe(false)
    })

    it('falls back to the rectangular border when non-rect clip is off', () => {
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const circle = new AcDbCircle(new AcGePoint3d(0, 0, 0), 5)
      paperSpace.appendEntity(circle)

      const viewport = new AcDbViewport()
      viewport.number = 2
      viewport.centerPoint = new AcGePoint3d(0, 0, 0)
      viewport.viewCenter = new AcGePoint3d(10, 10, 0)
      viewport.width = 12
      viewport.height = 10
      viewport.clippingBoundaryId = circle.objectId
      viewport.statusBitFlags = 0
      paperSpace.appendEntity(viewport)

      expect(viewport.isNonRectClipOn()).toBe(false)
      expect(viewport.resolveClipBoundary()).toBeUndefined()
      expect(viewport.shouldDrawRectangularBorder()).toBe(true)
    })

    it('collects the VPCLIP boundary as a clone dependency', () => {
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const circle = new AcDbCircle(new AcGePoint3d(0, 0, 0), 5)
      paperSpace.appendEntity(circle)

      const viewport = new AcDbViewport()
      viewport.clippingBoundaryId = circle.objectId
      paperSpace.appendEntity(viewport)

      const deps = new AcDbCloneDependencies()
      viewport.collectCloneDependencies(deps)
      expect(deps.ids()).toContain(circle.objectId)
    })
  })

  describe('subWorldDraw', () => {
    const createRenderer = () => {
      const renderer = {
        lines: jest.fn((points: AcGePoint3d[]) => ({ points })),
        group: jest.fn((children: unknown[]) => ({ children })),
        subEntityTraits: {
          lineWeight: AcGiLineWeight.ByLayer as AcGiLineWeight
        },
        lineWeightsAtLines: [] as AcGiLineWeight[]
      }
      renderer.lines.mockImplementation((points: AcGePoint3d[]) => {
        renderer.lineWeightsAtLines.push(renderer.subEntityTraits.lineWeight)
        return { points }
      })
      return renderer
    }

    const appendPaperSpaceViewport = (
      db: AcDbDatabase,
      attrs?: Partial<{
        number: number
        layer: string
        centerPoint: AcGePoint3d
        width: number
        height: number
      }>
    ) => {
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const viewport = new AcDbViewport()
      viewport.number = attrs?.number ?? 2
      viewport.layer = attrs?.layer ?? '0'
      viewport.centerPoint = attrs?.centerPoint ?? new AcGePoint3d(10, 20, 0)
      viewport.width = attrs?.width ?? 8
      viewport.height = attrs?.height ?? 6
      paperSpace.appendEntity(viewport)
      return viewport
    }

    it('draws rectangle in paper space for non-default viewports only', () => {
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const viewport = new AcDbViewport()
      viewport.number = 2
      viewport.centerPoint = new AcGePoint3d(10, 20, 0)
      viewport.viewCenter = new AcGePoint3d(1000, 2000, 0)
      viewport.viewHeight = 500
      viewport.width = 8
      viewport.height = 6
      paperSpace.appendEntity(viewport)

      const renderer = createRenderer()
      // Entity/layer may carry a fat weight; AutoCAD still draws a hairline frame.
      viewport.lineWeight = AcGiLineWeight.LineWeight100
      renderer.subEntityTraits.lineWeight = viewport.lineWeight

      const drawn = viewport.subWorldDraw(renderer as never)
      expect(renderer.lines).toHaveBeenCalledTimes(4)
      expect(renderer.group).toHaveBeenCalledTimes(1)
      expect(drawn).toBeDefined()
      expect(renderer.lineWeightsAtLines).toEqual([
        AcGiLineWeight.LineWeight000,
        AcGiLineWeight.LineWeight000,
        AcGiLineWeight.LineWeight000,
        AcGiLineWeight.LineWeight000
      ])
      expect(renderer.subEntityTraits.lineWeight).toBe(
        AcGiLineWeight.LineWeight000
      )

      const firstEdge = renderer.lines.mock.calls[0][0] as AcGePoint3d[]
      expect(firstEdge[0]).toMatchObject({ x: 6, y: 17, z: 0 })
      expect(firstEdge[1]).toMatchObject({ x: 14, y: 17, z: 0 })

      // Template default (looks at itself) — no border, regardless of number.
      const paperDefault = new AcDbViewport()
      paperDefault.number = 1
      paperDefault.centerPoint = new AcGePoint3d(6, 4.5, 0)
      paperDefault.viewCenter = new AcGePoint3d(6, 4.5, 0)
      paperDefault.width = 12
      paperDefault.height = 9
      paperDefault.viewHeight = 9
      paperSpace.appendEntity(paperDefault)
      expect(paperDefault.subWorldDraw(renderer as never)).toBeUndefined()

      const inModelSpace = new AcDbViewport()
      inModelSpace.number = 2
      inModelSpace.centerPoint = new AcGePoint3d(10, 20, 0)
      inModelSpace.viewCenter = new AcGePoint3d(1000, 2000, 0)
      inModelSpace.viewHeight = 500
      db.tables.blockTable.modelSpace.appendEntity(inModelSpace)
      expect(inModelSpace.subWorldDraw(renderer as never)).toBeUndefined()
    })

    it('draws border when converter left number at 0 (dwg-converter R2000+)', () => {
      // Regression: 问题二 layout “布局” viewport handle 19787 — dwg-converter
      // does not store CVPORT in modern DWG, so number stays 0; the old
      // `number > 1` gate skipped the border while LibreDWG (reassigned id)
      // and 浩辰看图王 still showed it.
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space'
      db.tables.blockTable.add(paperSpace)

      const viewport = new AcDbViewport()
      viewport.number = 0
      viewport.centerPoint = new AcGePoint3d(
        1558.7394497890868,
        93.48507437709213,
        0
      )
      viewport.viewCenter = new AcGePoint3d(
        339754.98695536767,
        2025093.080585795,
        0
      )
      viewport.width = 854.1590439310542
      viewport.height = 735.8498850687847
      viewport.viewHeight = 294.3399540275139
      paperSpace.appendEntity(viewport)

      const renderer = createRenderer()
      expect(viewport.subWorldDraw(renderer as never)).toBeDefined()
      expect(renderer.lines).toHaveBeenCalledTimes(4)
    })

    it('after restore, a content viewport that stole ID 1 draws a border', () => {
      // LibreDWG may assign CVPORT=1 to a real viewport when its handle sorts
      // first. Restore reassigns per-layout IDs so number===1 means overall.
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const content = new AcDbViewport()
      content.number = 1
      content.centerPoint = new AcGePoint3d(100, 80, 0)
      content.viewCenter = new AcGePoint3d(50000, 60000, 0)
      content.width = 200
      content.height = 150
      content.viewHeight = 3000

      const overall = new AcDbViewport()
      overall.number = 2
      overall.centerPoint = new AcGePoint3d(10, 10, 0)
      overall.viewCenter = new AcGePoint3d(10, 10, 0)
      overall.width = 100
      overall.height = 80
      overall.viewHeight = 80

      paperSpace.appendEntity([content, overall])
      acdbRestorePaperSpaceOverallViewportIds(paperSpace)

      expect(overall.number).toBe(1)
      expect(content.number).toBe(2)

      const renderer = createRenderer()
      expect(content.subWorldDraw(renderer as never)).toBeDefined()
      expect(renderer.lines).toHaveBeenCalledTimes(4)
      expect(overall.subWorldDraw(renderer as never)).toBeUndefined()
    })

    it('does not draw the rectangular border after VPCLIP', () => {
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const circle = new AcDbCircle(new AcGePoint3d(10, 20, 0), 4)
      paperSpace.appendEntity(circle)

      const viewport = new AcDbViewport()
      viewport.number = 2
      viewport.centerPoint = new AcGePoint3d(10, 20, 0)
      viewport.viewCenter = new AcGePoint3d(1000, 2000, 0)
      viewport.viewHeight = 500
      viewport.width = 8
      viewport.height = 6
      viewport.clippingBoundaryId = circle.objectId
      viewport.statusBitFlags = 65536
      paperSpace.appendEntity(viewport)

      const renderer = createRenderer()
      expect(viewport.subWorldDraw(renderer as never)).toBeUndefined()
      expect(renderer.lines).not.toHaveBeenCalled()

      const gi = viewport.toGiViewport()
      expect(gi.clipBoundary.length).toBeGreaterThanOrEqual(8)
      expect(gi.viewportOff).toBe(false)
      const clip = viewport.resolveClipBoundary()
      expect(clip?.length).toBe(gi.clipBoundary.length)
      const cloned = gi.clone()
      expect(cloned.clipBoundary).toEqual(gi.clipBoundary)
      expect(cloned.viewportOff).toBe(false)
    })

    it('still draws border on a non-plottable layer when called directly', () => {
      const db = createDb()
      ;(db as unknown as { _drawNoPlotLayers: boolean })._drawNoPlotLayers =
        false
      db.tables.layerTable.add(
        new AcDbLayerTableRecord({ name: 'NPLT', isPlottable: false })
      )

      const viewport = appendPaperSpaceViewport(db, { layer: 'NPLT' })
      const renderer = createRenderer()

      expect(viewport.subWorldDraw(renderer as never)).toBeDefined()
      expect(renderer.lines).toHaveBeenCalledTimes(4)
      expect(renderer.group).toHaveBeenCalledTimes(1)
    })
  })

  describe('worldDraw', () => {
    it('delegates no-plot suppression to AcDbEntity.worldDraw', () => {
      const db = createDb()
      ;(db as unknown as { _drawNoPlotLayers: boolean })._drawNoPlotLayers =
        false
      db.tables.layerTable.add(
        new AcDbLayerTableRecord({ name: 'NPLT', isPlottable: false })
      )

      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const viewport = new AcDbViewport()
      viewport.number = 2
      viewport.layer = 'NPLT'
      viewport.centerPoint = new AcGePoint3d(10, 20, 0)
      viewport.width = 8
      viewport.height = 6
      paperSpace.appendEntity(viewport)

      const subWorldDraw = jest.spyOn(viewport, 'subWorldDraw')
      const renderer = {
        subEntityTraits: {},
        lines: jest.fn((points: AcGePoint3d[]) => ({ points })),
        group: jest.fn((children: unknown[]) => ({ children }))
      }

      expect(viewport.worldDraw(renderer as never)).toBeUndefined()
      expect(subWorldDraw).not.toHaveBeenCalled()
    })

    it('forces a hairline border even when worldDraw applies a fat weight', () => {
      const db = createDb()
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = '*Paper_Space0'
      db.tables.blockTable.add(paperSpace)

      const viewport = new AcDbViewport()
      viewport.number = 2
      viewport.centerPoint = new AcGePoint3d(10, 20, 0)
      viewport.width = 8
      viewport.height = 6
      viewport.lineWeight = AcGiLineWeight.LineWeight100
      paperSpace.appendEntity(viewport)

      const lineWeightsAtLines: AcGiLineWeight[] = []
      const renderer = {
        context: { database: undefined as unknown },
        subEntityTraits: {
          lineWeight: AcGiLineWeight.ByLayer as AcGiLineWeight
        },
        lines: jest.fn((points: AcGePoint3d[]) => {
          lineWeightsAtLines.push(renderer.subEntityTraits.lineWeight)
          return { points }
        }),
        group: jest.fn((children: unknown[]) => ({ children }))
      }

      expect(viewport.worldDraw(renderer as never)).toBeDefined()
      expect(lineWeightsAtLines).toEqual([
        AcGiLineWeight.LineWeight000,
        AcGiLineWeight.LineWeight000,
        AcGiLineWeight.LineWeight000,
        AcGiLineWeight.LineWeight000
      ])
    })
  })

  it('writes viewport DXF fields and returns self', () => {
    const db = createDb()
    const viewport = new AcDbViewport()
    viewport.number = 4
    viewport.centerPoint = new AcGePoint3d(1, 2, 3)
    viewport.width = 11
    viewport.height = 22
    viewport.viewCenter = new AcGePoint3d(4, 5, 6)
    viewport.viewHeight = 33
    db.tables.blockTable.modelSpace.appendEntity(viewport)

    const filer = new AcDbDxfFiler()
    expect(viewport.dxfOutFields(filer)).toBe(viewport)
    const out = filer.toString()

    expect(out).toContain('100\nAcDbViewport\n')
    expect(out).toContain('10\n1\n20\n2\n30\n3\n')
    // DXF VIEWPORT: group 40 = width, group 41 = height (paper space units)
    expect(out).toContain('40\n11\n')
    expect(out).toContain('41\n22\n')
    expect(out).toContain('12\n4\n22\n5\n32\n6\n')
    expect(out).toContain('45\n33\n')
    expect(out).toContain('69\n4\n')
  })

  it('reads DXF group 40 as width and 41 as height', () => {
    createDb()
    const groups = [
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbViewport',
      '10',
      0,
      '20',
      0,
      '30',
      0,
      '40',
      433.5,
      '41',
      354.25
    ]
    const viewport = new AcDbViewport()
    viewport.dxfIn(AcDbDxfFiler.fromString(groups.join('\n') + '\n'))

    expect(viewport.width).toBe(433.5)
    expect(viewport.height).toBe(354.25)
  })

  it('round-trips VPCLIP handle and status flags through DXF', () => {
    const db = createDb()
    const viewport = new AcDbViewport()
    viewport.clippingBoundaryId = '6A9'
    viewport.statusBitFlags = 65536 | 131072
    viewport.frozenLayerIds = ['10']
    db.tables.blockTable.modelSpace.appendEntity(viewport)

    const filer = new AcDbDxfFiler()
    viewport.dxfOutFields(filer)
    const out = filer.toString()
    expect(out).toContain('340\n6A9\n')
    expect(out).toContain('90\n196608\n')
    expect(out).toContain('331\n10\n')

    const restored = new AcDbViewport()
    restored.dxfInFields(AcDbDxfFiler.fromString(out))
    expect(restored.clippingBoundaryId).toBe('6A9')
    expect(restored.statusBitFlags).toBe(65536 | 131072)
    expect(restored.frozenLayerIds).toEqual(['10'])
  })

  it('returns center and corner grip points', () => {
    const viewport = new AcDbViewport()
    viewport.width = 10
    viewport.height = 6
    viewport.centerPoint = new AcGePoint3d(2, 4, 0)

    const grips = viewport.subGetGripPoints()

    expect(grips).toHaveLength(5)
    expect(grips[0]).toBe(viewport.centerPoint)
    expect(grips[1]).toMatchObject({ x: -3, y: 1, z: 0 })
    expect(grips[2]).toMatchObject({ x: 7, y: 1, z: 0 })
    expect(grips[3]).toMatchObject({ x: 7, y: 7, z: 0 })
    expect(grips[4]).toMatchObject({ x: -3, y: 7, z: 0 })
  })

  it('moves center and resizes from opposite corner grips', () => {
    const viewport = new AcDbViewport()
    viewport.width = 10
    viewport.height = 6
    viewport.centerPoint = new AcGePoint3d(2, 4, 0)

    viewport.subMoveGripPointsAt([0], new AcGeVector3d(1, 1, 0))
    expect(viewport.centerPoint).toMatchObject({ x: 3, y: 5, z: 0 })

    viewport.subMoveGripPointsAt([2], new AcGeVector3d(2, 0, 0))
    expect(viewport.width).toBeCloseTo(12)
    expect(viewport.height).toBe(6)
    expect(viewport.centerPoint).toMatchObject({ x: 4, y: 5, z: 0 })
  })
})
