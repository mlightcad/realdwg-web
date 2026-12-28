import {
  AcDb3dSolid,
  AcDb3PointAngularDimension,
  AcDbAlignedDimension,
  AcDbArc,
  AcDbAttribute,
  AcDbBlockReference,
  AcDbCircle,
  AcDbDatabase,
  AcDbFcf,
  AcDbHatch,
  AcDbLeader,
  AcDbLeaderAnnotationType,
  AcDbMInsertBlock,
  AcDbMText,
  AcDbOrdinateDimension,
  AcDbPolyFaceMesh,
  AcDbPolyline,
  AcDbProxyEntity,
  AcDbRegion,
  AcDbRotatedDimension,
  AcDbShape,
  AcDbSubDMesh,
  AcDbSolid,
  AcDbSurface,
  AcDbText,
  AcDbTrace,
  acdbHostApplicationServices
} from '@mlightcad/data-model'

import { AcDbEntityConverter } from '../src/AcDbEntitiyConverter'

const baseAttrib = (overrides: Record<string, unknown> = {}) => ({
  type: 'ATTRIB',
  handle: 'A1',
  layer: 'TAGS',
  ownerBlockRecordSoftId: 'INSERT_HANDLE',
  color: 0xff0000,
  lineType: 'CONTINUOUS',
  lineweight: 25,
  lineTypeScale: 1,
  text: {
    text: 'ROOM-101',
    styleName: 'STANDARD',
    textHeight: 2.5,
    startPoint: { x: 10, y: 20, z: 0 },
    rotation: 0,
    obliqueAngle: 0,
    thickness: 0,
    halign: 0,
    valign: 0,
    xScale: 1
  },
  tag: 'COMODO',
  fieldLength: 0,
  flags: 0,
  mtextFlag: 0,
  lockPositionFlag: false,
  isReallyLocked: false,
  ...overrides
})

describe('libredwg AcDbEntityConverter', () => {
  it('preserves DWG 3DSOLID payload and metadata', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const sabBytes = new Uint8Array([0x41, 0x00, 0x42])
    const solid = new AcDbEntityConverter().convert({
      type: '3DSOLID',
      handle: 'SOLID1',
      layer: '0',
      version: 2,
      sabBytes,
      satCache: 0,
      guid: 'guid',
      historyObjectSoftId: 'ABC'
    } as never)

    expect(solid).toBeInstanceOf(AcDb3dSolid)
    if (!(solid instanceof AcDb3dSolid)) throw new Error('Expected 3DSOLID')
    expect(solid.sabBytes).toEqual(sabBytes)
    expect(solid.version).toBe(2)
    expect(solid.satCache).toBe(false)
    expect(solid.guid).toBe('guid')
    expect(solid.historyObjectSoftId).toBe('ABC')
  })

  it('preserves DWG REGION payload and metadata without creating a 3DSOLID', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const sabBytes = new Uint8Array([0x41, 0x00, 0x42])
    const region = new AcDbEntityConverter().convert({
      type: 'REGION',
      handle: 'REGION1',
      layer: '0',
      version: 2,
      sabBytes,
      satCache: 1,
      guid: 'guid',
      historyObjectSoftId: 'ABC'
    } as never)

    expect(region).toBeInstanceOf(AcDbRegion)
    expect(region).not.toBeInstanceOf(AcDb3dSolid)
    if (!(region instanceof AcDbRegion)) throw new Error('Expected REGION')
    expect(region.sabBytes).toEqual(sabBytes)
    expect(region.version).toBe(2)
    expect(region.satCache).toBe(true)
    expect(region.guid).toBe('guid')
    expect(region.historyObjectSoftId).toBe('ABC')
  })

  it('converts SURFACE payloads into a distinct modeler entity', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const sabBytes = new Uint8Array([0x41, 0x00, 0x42])
    const surface = new AcDbEntityConverter().convert({
      type: 'SURFACE',
      handle: 'SURFACE1',
      layer: '0',
      version: 2,
      sabBytes,
      uIsolineDensity: 6,
      vIsolineDensity: 8
    } as never)

    expect(surface).toBeInstanceOf(AcDbSurface)
    expect(surface).not.toBeInstanceOf(AcDb3dSolid)
    if (!(surface instanceof AcDbSurface)) throw new Error('Expected SURFACE')
    expect(surface.type).toBe('Surface')
    expect(surface.dxfTypeName).toBe('SURFACE')
    expect(surface.sabBytes).toEqual(sabBytes)
    expect(surface.uIsolineDensity).toBe(6)
    expect(surface.vIsolineDensity).toBe(8)
  })

  it('defaults missing SURFACE isoline densities to SURFU/SURFV (6)', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const surface = new AcDbEntityConverter().convert({
      type: 'SURFACE',
      handle: 'SURFACE2',
      layer: '0',
      version: 2,
      sabBytes: new Uint8Array([0x41])
    } as never)

    expect(surface).toBeInstanceOf(AcDbSurface)
    if (!(surface instanceof AcDbSurface)) throw new Error('Expected SURFACE')
    expect(surface.uIsolineDensity).toBe(6)
    expect(surface.vIsolineDensity).toBe(6)
  })

  it('reports an incompatible parser for REGION payload pointers', () => {
    expect(() =>
      new AcDbEntityConverter().convert({
        type: 'REGION',
        handle: 'REGION1',
        layer: '0',
        version: 2,
        data: 128
      } as never)
    ).toThrow('libredwg-web version with ACIS payload support')
  })

  it('reports an incompatible parser instead of treating a pointer as SAT text', () => {
    expect(() =>
      new AcDbEntityConverter().convert({
        type: '3DSOLID',
        handle: 'SOLID1',
        layer: '0',
        version: 2,
        data: 128
      } as never)
    ).toThrow('libredwg-web version with ACIS payload support')
  })

  it('converts MESH control meshes and draws them as triangles', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()

    const mesh = converter.convert({
      type: 'MESH',
      handle: 'MESH1',
      layer: '0',
      subdivisionLevel: 2,
      vertices: new Float64Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 5]),
      // One quad followed by one triangle
      faces: new Uint32Array([4, 0, 1, 2, 3, 3, 0, 1, 4])
    } as any) as AcDbSubDMesh

    expect(mesh).toBeInstanceOf(AcDbSubDMesh)
    expect(mesh.numberOfVertices).toBe(5)
    expect(mesh.numberOfFaces).toBe(2)
    expect(mesh.geometricExtents.max.z).toBe(5)

    let drawn: { positions: Float64Array; indices: Uint32Array } | undefined
    // Default display prefers mesh wireframe; force shaded so triangleMesh is used.
    mesh.subWorldDraw({
      context: { is2dWireframe: false },
      triangleMesh: (positions: Float64Array, indices: Uint32Array) => {
        drawn = { positions, indices }
        return {}
      }
    } as any)
    expect(Array.from(drawn!.indices)).toEqual([0, 1, 2, 0, 2, 3, 0, 1, 4])
  })

  it('falls back to face outline segments when the renderer has no triangleMesh', () => {
    const mesh = new AcDbSubDMesh(
      [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 5],
      [4, 0, 1, 2, 3, 3, 0, 1, 4]
    )
    const lines = jest.fn(() => ({}))
    const lineSegments = jest.fn(
      (_buffer: Float32Array, _itemSize: number, _indices: Uint16Array) => ({})
    )
    mesh.subWorldDraw({ lines, lineSegments } as any)
    // Face outlines must be independent segments, not one connected strip
    expect(lines).not.toHaveBeenCalled()
    expect(lineSegments).toHaveBeenCalledTimes(1)
    const [buffer, itemSize, indices] = lineSegments.mock.calls[0]!
    expect(itemSize).toBe(3)
    // 4 quad edges + 3 triangle edges, two endpoints each
    expect(indices).toHaveLength(14)
    expect(buffer).toHaveLength(14 * 3)
    // Last triangle edge closes 4 -> 0
    expect(Array.from(buffer.slice(36, 42))).toEqual([0, 0, 5, 0, 0, 0])
  })

  it('keeps signed 1-based polyface indices so the faces draw the right vertices', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const point = (x: number, y: number, z: number) => ({
      x,
      y,
      z,
      flag: 64 | 128
    })
    const face = (i0: number, i1: number, i2: number, i3: number) => ({
      x: 0,
      y: 0,
      z: 0,
      flag: 128,
      polyfaceIndex0: i0,
      polyfaceIndex1: i1,
      polyfaceIndex2: i2,
      polyfaceIndex3: i3
    })

    const mesh = converter.convert({
      type: 'POLYLINE2D',
      handle: 'PFACE1',
      layer: '0',
      flag: 64,
      vertices: [
        point(0, 0, 0),
        point(1, 0, 0),
        point(1, 1, 0),
        point(0, 1, 0),
        point(0.5, 0.5, 2),
        // Triangle with an unused slot, then a quad whose second edge is hidden
        face(1, 2, 5, 0),
        face(1, -2, 3, 4)
      ]
    } as never) as AcDbPolyFaceMesh

    expect(mesh).toBeInstanceOf(AcDbPolyFaceMesh)
    expect(mesh.numberOfVertices).toBe(5)
    expect(mesh.numberOfFaces).toBe(2)
    expect(mesh.getFaceAt(0).vertexIndices).toEqual([1, 2, 5])
    expect(mesh.getFaceAt(1).vertexIndices).toEqual([1, -2, 3, 4])

    let indices: Uint32Array | undefined
    // Default display prefers mesh wireframe; force shaded so triangleMesh is used.
    mesh.subWorldDraw({
      context: { is2dWireframe: false },
      triangleMesh: (_positions: Float64Array, drawn: Uint32Array) => {
        indices = drawn
        return {}
      }
    } as never)
    expect(Array.from(indices!)).toEqual([0, 1, 4, 0, 1, 2, 0, 2, 3])
  })

  it('converts ARC/CIRCLE OCS centers into WCS when extrusion points to -Z', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()

    const arc = converter.convert({
      type: 'ARC',
      center: { x: 1, y: 2, z: 0 },
      radius: 1,
      startAngle: 0,
      endAngle: Math.PI / 2,
      extrusionDirection: { x: 0, y: 0, z: -1 }
    } as any)

    const circle = converter.convert({
      type: 'CIRCLE',
      center: { x: 1, y: 2, z: 0 },
      radius: 1,
      extrusionDirection: { x: 0, y: 0, z: -1 }
    } as any)

    expect(arc).toBeInstanceOf(AcDbArc)
    expect(circle).toBeInstanceOf(AcDbCircle)

    const dbArc = arc as AcDbArc
    const dbCircle = circle as AcDbCircle

    expect(dbArc.center).toMatchObject({ x: -1, y: 2, z: 0 })
    expect(dbArc.startPoint).toMatchObject({ x: -2, y: 2, z: 0 })
    expect(dbArc.endPoint).toMatchObject({ x: -1, y: 3, z: 0 })
    expect(dbCircle.center).toMatchObject({ x: -1, y: 2, z: 0 })
  })

  it('converts ACAD_PROXY_ENTITY with graphics data to AcDbProxyEntity', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'ACAD_PROXY_ENTITY',
      subclassMarker: 'AcDbProxyEntity',
      originalDxfName: 'AECC_TIN_SURFACE',
      proxyEntityClassId: 498,
      applicationEntityClassId: 500,
      graphicsDataSize: 4,
      graphicsData: '01020304',
      entityDataSize: 0,
      objectDrawingFormat: 29,
      originalDataFormat: 0,
      layer: '0',
      handle: 'A1'
    } as any)

    expect(result).toBeInstanceOf(AcDbProxyEntity)
    const proxy = result as AcDbProxyEntity
    expect(proxy.type).toBe('ProxyEntity')
    expect(proxy.originalDxfName).toBe('AECC_TIN_SURFACE')
    expect(proxy.proxyEntityClassId).toBe(498)
    expect(proxy.applicationEntityClassId).toBe(500)
    expect(proxy.objectDrawingFormat).toBe(29)
    expect(proxy.originalDataFormat).toBe(0)
    expect(proxy.proxyGraphic).toEqual(new Uint8Array([0x01, 0x02, 0x03, 0x04]))
  })

  describe('ATTRIB common attribute propagation (issue #183 follow-up)', () => {
    beforeEach(() => {
      acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    })

    it('routes a top-level ATTRIB through convert() so common attrs are set', () => {
      const converter = new AcDbEntityConverter()
      const dbAttrib = converter.convert(baseAttrib() as any)

      expect(dbAttrib).toBeInstanceOf(AcDbAttribute)
      const attr = dbAttrib as AcDbAttribute
      // Common attrs from processCommonAttrs
      expect(attr.layer).toBe('TAGS')
      expect(attr.objectId).toBe('A1')
      expect(attr.ownerId).toBe('INSERT_HANDLE')
      expect(attr.lineType).toBe('CONTINUOUS')
      expect(attr.lineWeight).toBe(25)
      // ATTRIB-specific attrs from convertAttributeCommon
      expect(attr.tag).toBe('COMODO')
      expect(attr.textString).toBe('ROOM-101')
      expect(attr.styleName).toBe('STANDARD')
      expect(attr.height).toBe(2.5)
    })

    it('converts MINSERT into AcDbMInsertBlock', () => {
      const converter = new AcDbEntityConverter()
      const dbInsert = converter.convert({
        type: 'INSERT',
        handle: 'MINSERT1',
        layer: '0',
        name: 'CHAIR',
        insertionPoint: { x: 10, y: 20, z: 0 },
        xScale: 1,
        yScale: 1,
        zScale: 1,
        rotation: 0,
        columnCount: 4,
        rowCount: 3,
        columnSpacing: 1200,
        rowSpacing: 800,
        extrusionDirection: { x: 0, y: 0, z: 1 },
        attribs: []
      } as any) as AcDbMInsertBlock

      expect(dbInsert).toBeInstanceOf(AcDbMInsertBlock)
      expect(dbInsert.blockName).toBe('CHAIR')
      expect(dbInsert.position).toMatchObject({ x: 10, y: 20, z: 0 })
      expect(dbInsert.columns).toBe(4)
      expect(dbInsert.rows).toBe(3)
      expect(dbInsert.columnSpacing).toBe(1200)
      expect(dbInsert.rowSpacing).toBe(800)
    })

    it('converts a 1x1 INSERT into a plain AcDbBlockReference', () => {
      const converter = new AcDbEntityConverter()
      const dbInsert = converter.convert({
        type: 'INSERT',
        handle: 'INSERT1',
        layer: '0',
        name: 'CHAIR',
        insertionPoint: { x: 0, y: 0, z: 0 },
        xScale: 1,
        yScale: 1,
        zScale: 1,
        rotation: 0,
        columnCount: 1,
        rowCount: 1,
        columnSpacing: 0,
        rowSpacing: 0,
        extrusionDirection: { x: 0, y: 0, z: 1 },
        attribs: []
      } as any)

      expect(dbInsert).toBeInstanceOf(AcDbBlockReference)
      expect(dbInsert).not.toBeInstanceOf(AcDbMInsertBlock)
    })

    it('converts a 1x1 INSERT with non-zero spacing into AcDbMInsertBlock', () => {
      const converter = new AcDbEntityConverter()
      const dbInsert = converter.convert({
        type: 'INSERT',
        handle: 'INSERT_SPACING',
        layer: '0',
        name: 'CHAIR',
        insertionPoint: { x: 0, y: 0, z: 0 },
        xScale: 1,
        yScale: 1,
        zScale: 1,
        rotation: 0,
        columnCount: 1,
        rowCount: 1,
        columnSpacing: 15,
        rowSpacing: 0,
        extrusionDirection: { x: 0, y: 0, z: 1 },
        attribs: []
      } as any) as AcDbMInsertBlock

      expect(dbInsert).toBeInstanceOf(AcDbMInsertBlock)
      expect(dbInsert.columns).toBe(1)
      expect(dbInsert.rows).toBe(1)
      expect(dbInsert.columnSpacing).toBe(15)
      expect(dbInsert.rowSpacing).toBe(0)
    })

    it('appends ATTRIBs of an INSERT through convert() preserving common attrs', () => {
      const converter = new AcDbEntityConverter()
      const dbInsert = converter.convert({
        type: 'INSERT',
        handle: 'INSERT_HANDLE',
        layer: 'BLOCKS',
        ownerBlockRecordSoftId: 'MS',
        name: 'CARIMBO',
        insertionPoint: { x: 0, y: 0, z: 0 },
        xScale: 1,
        yScale: 1,
        zScale: 1,
        rotation: 0,
        extrusionDirection: { x: 0, y: 0, z: 1 },
        attribs: [
          baseAttrib({ handle: 'A1', tag: 'COMODO', layer: 'TAGS' }),
          baseAttrib({
            handle: 'A2',
            tag: 'AREA',
            layer: 'AREAS',
            color: 0x00ff00,
            text: {
              ...(baseAttrib().text as any),
              text: '23.45 m2'
            }
          })
        ]
      } as any) as AcDbBlockReference

      expect(dbInsert).toBeInstanceOf(AcDbBlockReference)
      const attrs = Array.from(dbInsert.attributeIterator())
      expect(attrs.length).toBe(2)
      // Each ATTRIB carries its OWN layer/color (not inherited from INSERT),
      // so per-attrib layer toggles can take effect downstream.
      const tag = attrs.find(a => a.tag === 'COMODO') as AcDbAttribute
      const area = attrs.find(a => a.tag === 'AREA') as AcDbAttribute
      expect(tag.layer).toBe('TAGS')
      expect(area.layer).toBe('AREAS')
      // Each ATTRIB has its own DWG handle (objectId), so they don't collide
      // in `_attribs` Map keyed by objectId.
      expect(tag.objectId).toBe('A1')
      expect(area.objectId).toBe('A2')
      // ATTRIB.ownerId points at the INSERT, not at the BTR — matches
      // ObjectARX semantics.
      expect(tag.ownerId).toBe('INSERT_HANDLE')
      expect(area.ownerId).toBe('INSERT_HANDLE')
    })
  })

  // The previous color-resolution path mutated the result of the entity
  // `color` getter (`dbEntity.color.<prop> = …`). That works for entities
  // whose getter returns the cached `_color` field, but breaks for
  // AcDbHatch — its override returns a clone of the HPCOLOR / CECOLOR
  // fallback when no color is explicitly set, so the mutations are
  // dropped and the hatch ends up stuck on the sysvar default. The
  // converter now builds a fresh AcCmColor and assigns it via the setter,
  // so colour reaches the data-model regardless of the getter's caching
  // strategy.
  describe('hatch color preservation (regression #228)', () => {
    it('persists explicit truecolor RGB on a HATCH entity', () => {
      acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
      const converter = new AcDbEntityConverter()

      const hatch = converter.convert({
        type: 'HATCH',
        handle: 'H1',
        layer: 'WALLS',
        ownerBlockRecordSoftId: 'MS',
        color: 0x00ff00,
        elevation: 0,
        extrusionDirection: { x: 0, y: 0, z: 1 },
        patternName: 'SOLID',
        solidFill: 1,
        gradientFlag: 0,
        boundaryPaths: []
      } as any) as AcDbHatch

      expect(hatch).toBeInstanceOf(AcDbHatch)
      // RGB must reach the data-model — not be lost on the clone.
      expect(hatch.color.RGB).toBe(0x00ff00)
      expect(hatch.color.isByColor).toBe(true)
    })

    it('persists ACI 7 (foreground) on a HATCH entity', () => {
      acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
      const converter = new AcDbEntityConverter()

      const hatch = converter.convert({
        type: 'HATCH',
        handle: 'H2',
        layer: 'WALLS',
        ownerBlockRecordSoftId: 'MS',
        colorIndex: 7,
        elevation: 0,
        extrusionDirection: { x: 0, y: 0, z: 1 },
        patternName: 'SOLID',
        solidFill: 1,
        gradientFlag: 0,
        boundaryPaths: []
      } as any) as AcDbHatch

      expect(hatch).toBeInstanceOf(AcDbHatch)
      // ACI 7 must surface as foreground so the renderer keeps the
      // theme-aware behaviour (fuse-with-bg for solid hatches).
      expect(hatch.color.colorIndex).toBe(7)
      expect(hatch.color.isForeground).toBe(true)
    })
  })

  it('converts libredwg SHAPE entity', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'SHAPE',
      subclassMarker: 'AcDbShape',
      layer: '0',
      handle: '19AAD3',
      insertionPoint: { x: 100, y: 200, z: 0 },
      size: 2.5,
      shapeNumber: 42,
      styleName: 'TECOGISSHAPE0',
      rotation: Math.PI / 4,
      xScale: 1.5,
      obliqueAngle: Math.PI / 18,
      thickness: 0.5,
      extrusionDirection: { x: 0, y: 0, z: 1 }
    } as any)

    expect(result).toBeInstanceOf(AcDbShape)
    const shape = result as AcDbShape
    expect(shape.type).toBe('Shape')
    expect(shape.shapeNumber).toBe(42)
    expect(shape.styleName).toBe('TECOGISSHAPE0')
    expect(shape.position).toMatchObject({ x: 100, y: 200, z: 0 })
    expect(shape.size).toBe(2.5)
    expect(shape.rotation).toBeCloseTo(Math.PI / 4)
    expect(shape.widthFactor).toBe(1.5)
    expect(shape.oblique).toBeCloseTo(Math.PI / 18)
    expect(shape.thickness).toBe(0.5)
    expect(shape.normal).toMatchObject({ x: 0, y: 0, z: 1 })
  })

  it('converts libredwg SHAPE OCS insertion point into WCS when extrusion points to -Z', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'SHAPE',
      subclassMarker: 'AcDbShape',
      insertionPoint: { x: 1, y: 2, z: 0 },
      size: 1,
      shapeNumber: 1,
      rotation: 0,
      xScale: 1,
      obliqueAngle: 0,
      thickness: 0,
      extrusionDirection: { x: 0, y: 0, z: -1 }
    } as any)

    expect(result).toBeInstanceOf(AcDbShape)
    expect((result as AcDbShape).position).toMatchObject({ x: -1, y: 2, z: 0 })
  })

  it('converts AcDb2LineAngularDimension entities with sparse libredwg fields', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'DIMENSION',
      subclassMarker: 'AcDb2LineAngularDimension',
      handle: '1D3C',
      ownerBlockRecordSoftId: '18',
      layer: '08',
      name: '*D64',
      styleName: 'INTE$2',
      text: '<>',
      textPoint: { x: 144.2555221096907, y: 96.83120801079416, z: 0 },
      measurement: 0.2094395102393174,
      definitionPoint: {
        x: 134.60218283003303,
        y: 129.01372599012376,
        z: 0
      },
      arcPoint: {
        x: 134.60218283003303,
        y: 129.01372599012376,
        z: 0
      }
    } as any)

    expect(result).toBeInstanceOf(AcDb3PointAngularDimension)
    expect((result as AcDb3PointAngularDimension).dimBlockId).toBe('*D64')
  })

  it('converts AcDbOrdinateDimension origin and X-axis flag from group 70', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'DIMENSION',
      subclassMarker: 'AcDbOrdinateDimension',
      handle: '2A01',
      ownerBlockRecordSoftId: '18',
      layer: '0',
      name: '*D10',
      styleName: 'Standard',
      text: '',
      textPoint: { x: 20, y: 7, z: 0 },
      measurement: 10,
      // 6 = ordinate, 64 = X-type, 32 = exclusive block ref (R13+)
      dimensionType: 6 | 64 | 32,
      definitionPoint: { x: 2, y: 1, z: 0 },
      subDefinitionPoint1: { x: 12, y: 7, z: 0 },
      subDefinitionPoint2: { x: 20, y: 7, z: 0 }
    } as any)

    expect(result).toBeInstanceOf(AcDbOrdinateDimension)
    const dim = result as AcDbOrdinateDimension
    expect(dim.origin).toMatchObject({ x: 2, y: 1, z: 0 })
    expect(dim.definingPoint).toMatchObject({ x: 12, y: 7, z: 0 })
    expect(dim.useXAxis).toBe(true)
    expect(dim.dimensionType & 0x40).toBe(0x40)
  })

  // libredwg-web reports DIMENSION_LINEAR with the aligned subclass marker and
  // the block insert rotation instead of the dimension rotation.
  const linearDimension = (overrides: Record<string, unknown>) => ({
    type: 'DIMENSION',
    subclassMarker: 'AcDbAlignedDimension',
    handle: '1729F',
    ownerBlockRecordSoftId: '18',
    layer: '0',
    name: '*D380',
    styleName: 'STANDARD',
    text: '',
    textPoint: { x: 6177.03, y: 608.04, z: 0 },
    measurement: 334.07,
    dimensionType: 32,
    rotationAngle: 0,
    obliqueAngle: 0,
    subDefinitionPoint1: { x: 6135.7, y: 775.07, z: 0 },
    subDefinitionPoint2: { x: 6135.7, y: 441, z: 0 },
    definitionPoint: { x: 6184.03, y: 441, z: 0 },
    ...overrides
  })

  it('converts linear dimensions reported as aligned into rotated dimensions', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()

    const vertical = converter.convert(
      linearDimension({}) as any
    ) as AcDbRotatedDimension
    expect(vertical).toBeInstanceOf(AcDbRotatedDimension)
    expect(Math.abs(Math.sin(vertical.rotation))).toBeCloseTo(1, 9)
    expect(Math.abs(Math.cos(vertical.rotation))).toBeCloseTo(0, 9)
    expect(vertical.measurement).toBeCloseTo(334.07, 1)

    // Horizontal 150 dimension whose extension line origins are not level:
    // as an aligned dimension it would measure the slanted 224.5 chord.
    const horizontal = converter.convert(
      linearDimension({
        handle: '172FD',
        measurement: 150,
        dimensionType: 160,
        subDefinitionPoint1: { x: 5985.7, y: 608.04, z: 0 },
        subDefinitionPoint2: { x: 6135.7, y: 775.07, z: 0 },
        definitionPoint: { x: 6135.7, y: 796.16, z: 0 }
      }) as any
    ) as AcDbRotatedDimension
    expect(horizontal).toBeInstanceOf(AcDbRotatedDimension)
    expect(horizontal.rotation).toBeCloseTo(0, 9)
    expect(horizontal.measurement).toBeCloseTo(150, 1)
    expect(horizontal.isUsingDefaultTextPosition).toBe(false)
  })

  it('keeps aligned dimensions aligned', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const aligned = converter.convert(
      linearDimension({ dimensionType: 33 }) as any
    )
    expect(aligned).toBeInstanceOf(AcDbAlignedDimension)
    expect(aligned).not.toBeInstanceOf(AcDbRotatedDimension)
  })

  it('classifies linear dimensions without dimensionType when measurement differs from chord', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const horizontal = converter.convert(
      linearDimension({
        handle: '172FD',
        measurement: 150,
        dimensionType: undefined,
        subDefinitionPoint1: { x: 5985.7, y: 608.04, z: 0 },
        subDefinitionPoint2: { x: 6135.7, y: 775.07, z: 0 },
        definitionPoint: { x: 6135.7, y: 796.16, z: 0 }
      }) as any
    ) as AcDbRotatedDimension
    expect(horizontal).toBeInstanceOf(AcDbRotatedDimension)
    expect(horizontal.measurement).toBeCloseTo(150, 1)
  })

  it('imports oblique and derives rotation from the extension for oblique linears', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    // Vertical linear (rotation −π/2): without oblique the extension is +X;
    // with oblique θ the extension angle is rotation + π/2 + θ.
    const oblique = Math.PI / 6
    const extLen = 50
    const extAngle = -Math.PI / 2 + Math.PI / 2 + oblique
    const dim = converter.convert(
      linearDimension({
        measurement: 334.07,
        obliqueAngle: oblique,
        subDefinitionPoint1: { x: 6135.7, y: 775.07, z: 0 },
        subDefinitionPoint2: { x: 6135.7, y: 441, z: 0 },
        definitionPoint: {
          x: 6135.7 + Math.cos(extAngle) * extLen,
          y: 441 + Math.sin(extAngle) * extLen,
          z: 0
        }
      }) as any
    ) as AcDbRotatedDimension
    expect(dim).toBeInstanceOf(AcDbRotatedDimension)
    expect(dim.oblique).toBeCloseTo(oblique, 9)
    expect(dim.rotation).toBeCloseTo(-Math.PI / 2, 6)
    expect(dim.measurement).toBeCloseTo(334.07, 1)
  })

  it('converts LEADER hook-line metadata from libredwg entities', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'LEADER',
      styleName: 'Standard',
      isArrowheadEnabled: true,
      isSpline: false,
      leaderCreationFlag: 0,
      isHooklineSameDirection: true,
      isHooklineExists: true,
      textHeight: 5,
      textWidth: 9.51,
      vertices: [
        { x: 0, y: 0, z: 0 },
        { x: 10, y: 5, z: 0 }
      ],
      horizontalDirection: { x: 1, y: 0, z: 0 }
    } as any)

    expect(result).toBeInstanceOf(AcDbLeader)
    const leader = result as AcDbLeader
    expect(leader.hasHookLine).toBe(true)
    expect(leader.isHookLineSameDirection).toBe(true)
    expect(leader.textWidth).toBeCloseTo(9.51)
    expect(leader.annoType).toBe(AcDbLeaderAnnotationType.MText)
    expect(leader.horizontalDirection).toMatchObject({ x: 1, y: 0, z: 0 })
  })

  /** LEADER carrying one `ACAD`/`DSTYLE` override with a 1005 handle value. */
  const leaderWithDimStyleHandle = (handle: bigint) => ({
    type: 'LEADER',
    styleName: '1-40-4',
    isArrowheadEnabled: true,
    isSpline: false,
    leaderCreationFlag: 3,
    isHooklineSameDirection: true,
    isHooklineExists: false,
    vertices: [
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 }
    ],
    xdata: [
      {
        appName: 'ACAD',
        value: [
          { code: 1000, value: 'DSTYLE' },
          { code: 1002, value: '{' },
          { code: 1070, value: 41 },
          { code: 1040, value: 0.08 },
          { code: 1070, value: 341 },
          { code: 1005, value: handle },
          { code: 1002, value: '}' }
        ]
      }
    ]
  })

  it('keeps DSTYLE DIMLDRBLK handle 0 when LibreDWG emits bigint 1005', () => {
    // LibreDWG WASM exposes EED group 1005 as bigint, and dropping the value
    // cleared `(1070 . 341) (1005 . 0)`. That left leaders on the style's
    // custom Dot block — huge filled circles instead of the closed-filled
    // arrow AutoCAD draws for that override.
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()

    const result = converter.convert(leaderWithDimStyleHandle(BigInt(0)) as any)

    expect(result).toBeInstanceOf(AcDbLeader)
    const leader = result as AcDbLeader
    const acad = [...leader.iterateXData('ACAD')]
    expect(acad).toEqual(
      expect.arrayContaining([
        { code: 1070, value: 341 },
        { code: 1005, value: '0' }
      ])
    )
  })

  it('encodes a nonzero bigint 1005 handle as uppercase hex, not decimal', () => {
    // Handle 0 cannot tell hex from decimal apart (both are "0"), so a
    // decimal-encoded handle would silently point at the wrong object. 0x77A
    // would become "1914" if the bigint were stringified directly.
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()

    const result = converter.convert(
      leaderWithDimStyleHandle(BigInt(0x77a)) as any
    )

    expect(result).toBeInstanceOf(AcDbLeader)
    const acad = [...(result as AcDbLeader).iterateXData('ACAD')]
    expect(acad).toEqual(expect.arrayContaining([{ code: 1005, value: '77A' }]))
  })

  it('converts MTEXT extentsWidth from libredwg entities', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'MTEXT',
      text: 'Note',
      textHeight: 2.5,
      rectWidth: 10,
      extentsWidth: 16.25,
      insertionPoint: { x: 0, y: 0, z: 0 }
    } as any)

    expect(result).toBeInstanceOf(AcDbMText)
    expect((result as AcDbMText).extentsWidth).toBeCloseTo(16.25)
  })

  it('converts MTEXT extentsHeight from libredwg entities', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'MTEXT',
      text: 'Note',
      textHeight: 0.33333333333333304,
      rectWidth: 5,
      extentsWidth: 4.98,
      extentsHeight: 0.44444444444444414,
      insertionPoint: { x: 0, y: 0, z: 0 }
    } as any)

    expect(result).toBeInstanceOf(AcDbMText)
    expect((result as AcDbMText).extentsHeight).toBeCloseTo(0.44444444444444414)
  })

  it('converts MTEXT line spacing factor and style', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'MTEXT',
      text: 'A\\PB',
      textHeight: 2,
      rectWidth: 10,
      lineSpacing: 0.25,
      lineSpacingStyle: 2,
      insertionPoint: { x: 0, y: 0, z: 0 }
    } as any)

    expect(result).toBeInstanceOf(AcDbMText)
    const mtext = result as AcDbMText
    expect(mtext.lineSpacingFactor).toBeCloseTo(0.25)
    expect(mtext.lineSpacingStyle).toBe(2)
  })

  it('keeps the default line spacing factor when libredwg reports 0', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'MTEXT',
      text: 'Note',
      textHeight: 2.5,
      rectWidth: 10,
      lineSpacing: 0,
      insertionPoint: { x: 0, y: 0, z: 0 }
    } as any)

    expect((result as AcDbMText).lineSpacingFactor).toBeCloseTo(1)
  })

  it('converts MTEXT background mask fields from LibreDWG', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()

    const colorFill = converter.convert({
      type: 'MTEXT',
      text: 'Masked',
      textHeight: 2,
      rectWidth: 10,
      insertionPoint: { x: 0, y: 0, z: 0 },
      backgroundFill: 1,
      backgroundFillColor: 0x336699,
      fillBoxScale: 1.5,
      backgroundFillTransparency: 200
    } as any) as AcDbMText

    expect(colorFill.backgroundFill).toBe(true)
    expect(colorFill.useBackgroundColor).toBe(false)
    expect(colorFill.backgroundFillColor).toBe(0x336699)
    expect(colorFill.backgroundScaleFactor).toBeCloseTo(1.5)
    expect(colorFill.backgroundFillTransparency).toBe(200)

    const windowFill = converter.convert({
      type: 'MTEXT',
      text: 'Window',
      textHeight: 2,
      rectWidth: 10,
      insertionPoint: { x: 0, y: 0, z: 0 },
      backgroundFill: 2,
      fillBoxScale: 1.25
    } as any) as AcDbMText

    expect(windowFill.backgroundFill).toBe(true)
    expect(windowFill.useBackgroundColor).toBe(true)
    expect(windowFill.backgroundScaleFactor).toBeCloseTo(1.25)

    const canvasFill = converter.convert({
      type: 'MTEXT',
      text: 'Canvas',
      textHeight: 2,
      rectWidth: 10,
      insertionPoint: { x: 0, y: 0, z: 0 },
      backgroundFill: 3,
      fillBoxScale: 1.5,
      // LibreDWG ByLayer CMC placeholder — must not become the fill colour.
      backgroundFillColor: 0xc0000000
    } as any) as AcDbMText

    expect(canvasFill.backgroundFill).toBe(true)
    expect(canvasFill.useBackgroundColor).toBe(true)
    expect(canvasFill.backgroundScaleFactor).toBeCloseTo(1.5)
    // Default grey kept; 0xC0000000 must not overwrite it.
    expect(canvasFill.backgroundFillColor).toBe(0xc8c8c8)

    // Older libredwg-web could leave packed CMC in colour-fill mode.
    const aciFill = converter.convert({
      type: 'MTEXT',
      text: 'ACI',
      textHeight: 2,
      rectWidth: 10,
      insertionPoint: { x: 0, y: 0, z: 0 },
      backgroundFill: 1,
      backgroundFillColor: 0xc3000001 // kByACI + index 1
    } as any) as AcDbMText
    expect(aciFill.useBackgroundColor).toBe(false)
    expect(aciFill.backgroundFillColor).toBe(1)

    const rgbFill = converter.convert({
      type: 'MTEXT',
      text: 'RGB',
      textHeight: 2,
      rectWidth: 10,
      insertionPoint: { x: 0, y: 0, z: 0 },
      backgroundFill: 1,
      backgroundFillColor: 0xc2112233 // kByColor + RGB
    } as any) as AcDbMText
    expect(rgbFill.backgroundFillColor).toBe(0x112233)

    const trueColorFill = converter.convert({
      type: 'MTEXT',
      text: 'TrueColor',
      textHeight: 2,
      rectWidth: 10,
      insertionPoint: { x: 0, y: 0, z: 0 },
      backgroundFill: 1,
      backgroundFillColor: 0xf6bafc
    } as any) as AcDbMText
    expect(trueColorFill.backgroundFillColor).toBe(0xf6bafc)

    const foreground = converter.convert({
      type: 'MTEXT',
      text: 'Foreground',
      textHeight: 2,
      rectWidth: 10,
      insertionPoint: { x: 0, y: 0, z: 0 },
      backgroundFill: 1,
      backgroundFillColor: 7
    } as any) as AcDbMText
    expect(foreground.backgroundFillColor).toBe(7)
  })

  it('keeps tapered LWPOLYLINE vertex widths (valve triangles)', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'LWPOLYLINE',
      flag: 0x20,
      constantWidth: 0,
      vertices: [
        { x: 0, y: 0, bulge: 0, startWidth: 0, endWidth: 0.75 },
        {
          x: 0.6617664691521554,
          y: 0,
          bulge: 0,
          startWidth: 0.25,
          endWidth: 0.25
        }
      ]
    } as any)

    expect(result).toBeInstanceOf(AcDbPolyline)
    const polyline = result as AcDbPolyline
    const vertices = polyline.properties.groups
      .find(group => group.groupName === 'geometry')
      ?.properties.find(property => property.name === 'vertices')
      ?.accessor.get() as Array<{
      startWidth?: number
      endWidth?: number
    }>
    expect(vertices).toHaveLength(2)
    expect(vertices[0].startWidth).toBe(0)
    expect(vertices[0].endWidth).toBeCloseTo(0.75)
    expect(vertices[1].startWidth).toBeCloseTo(0.25)
    expect(vertices[1].endWidth).toBeCloseTo(0.25)
    // Wide polylines draw fill + centerline stroke, so they stay unbatched.
    expect(polyline.directBatchPrimitive).toBeNull()
  })

  it('converts libredwg TOLERANCE entity to AcDbFcf', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const result = converter.convert({
      type: 'TOLERANCE',
      layer: '0',
      handle: '1A2B',
      styleName: 'Standard',
      insertionPoint: { x: 100, y: 200, z: 0 },
      text: '{\\Fgdt.shx|b0|i0|c134|p6;j}|0.05|A|',
      extrusionDirection: { x: 0, y: 0, z: 1 },
      xAxisDirection: { x: 1, y: 0, z: 0 }
    } as any)

    expect(result).toBeInstanceOf(AcDbFcf)
    const fcf = result as AcDbFcf
    expect(fcf.location).toMatchObject({ x: 100, y: 200, z: 0 })
    expect(fcf.text).toContain('gdt')
    expect(fcf.dimensionStyle).toBe('Standard')
    expect(fcf.normal).toMatchObject({ x: 0, y: 0, z: 1 })
    expect(fcf.direction).toMatchObject({ x: 1, y: 0, z: 0 })
  })

  it('converts TRACE to AcDbTrace and SOLID to AcDbSolid', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const corners = {
      corner1: { x: 0, y: 0, z: 4 },
      corner2: { x: 10, y: 0, z: 4 },
      corner3: { x: 10, y: 5, z: 4 },
      corner4: { x: 0, y: 5, z: 4 },
      thickness: 2,
      extrusionDirection: { x: 0, y: 0, z: 1 }
    }

    const trace = converter.convert({ type: 'TRACE', ...corners } as any)
    const solid = converter.convert({ type: 'SOLID', ...corners } as any)

    expect(trace?.constructor).toBe(AcDbTrace)
    expect(solid?.constructor).toBe(AcDbSolid)
    const dbTrace = trace as AcDbTrace
    expect(dbTrace.dxfTypeName).toBe('TRACE')
    expect(dbTrace.thickness).toBe(2)
    expect(dbTrace.elevation).toBeCloseTo(4)
    expect(dbTrace.getPointAt(0)).toMatchObject({ x: 0, y: 0, z: 4 })
    expect(dbTrace.getPointAt(3)).toMatchObject({ x: 0, y: 5, z: 4 })
    expect((solid as AcDbSolid).dxfTypeName).toBe('SOLID')
  })

  it('keeps ByBlock/ByLayer transparency without forcing ByAlpha from raw alpha 0', () => {
    // LibreDWG often reports transparencyType=ByBlock with alpha=0 on
    // dimension-arrow SOLIDs. Writing `.alpha` forces ByAlpha and made those
    // fills fully transparent in the viewer.
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const corners = {
      corner1: { x: 0, y: 0, z: 0 },
      corner2: { x: 1, y: 0, z: 0 },
      corner3: { x: 0, y: 1, z: 0 },
      corner4: { x: 0, y: 1, z: 0 },
      thickness: 0,
      extrusionDirection: { x: 0, y: 0, z: 1 }
    }

    const byBlock = converter.convert({
      type: 'SOLID',
      ...corners,
      transparency: 0,
      transparencyType: 1 // AcCmTransparencyMethod.ByBlock
    } as any) as AcDbSolid
    expect(byBlock.transparency.isByBlock).toBe(true)
    expect(byBlock.transparency.isByAlpha).toBe(false)

    const byLayer = converter.convert({
      type: 'SOLID',
      ...corners,
      transparency: 0,
      transparencyType: 0 // AcCmTransparencyMethod.ByLayer
    } as any) as AcDbSolid
    expect(byLayer.transparency.isByLayer).toBe(true)
    expect(byLayer.transparency.isByAlpha).toBe(false)

    // DXF / ObjectARX ByAlpha method byte
    const byAlphaDxf = converter.convert({
      type: 'SOLID',
      ...corners,
      transparency: 128,
      transparencyType: 2 // AcCmTransparencyMethod.ByAlpha
    } as any) as AcDbSolid
    expect(byAlphaDxf.transparency.isByAlpha).toBe(true)
    expect(byAlphaDxf.transparency.alpha).toBe(128)

    // LibreDWG ENC alpha_type uses 3 for explicit alpha (not enum ErrorValue)
    const byAlphaLibreDwg = converter.convert({
      type: 'SOLID',
      ...corners,
      transparency: 64,
      transparencyType: 3
    } as any) as AcDbSolid
    expect(byAlphaLibreDwg.transparency.isByAlpha).toBe(true)
    expect(byAlphaLibreDwg.transparency.alpha).toBe(64)
  })

  it('maps TRACE corners from OCS into WCS when extrusion points to -Z', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const trace = converter.convert({
      type: 'TRACE',
      corner1: { x: 1, y: 2, z: 4 },
      corner2: { x: 1, y: 2 },
      corner3: { x: 1, y: 2 },
      extrusionDirection: { x: 0, y: 0, z: -1 },
      thickness: 0
    } as any) as AcDbTrace

    expect(trace.getPointAt(0)).toMatchObject({ x: -1, y: 2, z: -4 })
    expect(trace.getPointAt(3)).toMatchObject({ x: -1, y: 2, z: 0 })
    expect(trace.normal).toMatchObject({ x: 0, y: 0, z: -1 })
    expect(trace.elevation).toBeCloseTo(-4)
  })

  it('propagates LWPOLYLINE extrusion, elevation, and thickness (issue #296)', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const polyline = converter.convert({
      type: 'LWPOLYLINE',
      flag: 0,
      elevation: 12.5,
      thickness: 0.3,
      extrusionDirection: { x: 0, y: 0, z: -1 },
      vertices: [
        { x: 600000, y: 2256000, bulge: 0 },
        { x: 600010, y: 2256000, bulge: 0 }
      ]
    } as any) as AcDbPolyline

    expect(polyline).toBeInstanceOf(AcDbPolyline)
    expect(polyline.elevation).toBeCloseTo(12.5)
    expect(polyline.thickness).toBeCloseTo(0.3)
    expect(polyline.normal).toMatchObject({ x: 0, y: 0, z: -1 })
    // OCS X is mirrored under (0,0,-1).
    expect(polyline.getPoint3dAt(0)).toMatchObject({
      x: -600000,
      y: 2256000,
      z: -12.5
    })
  })

  it('ignores LibreDWG zero-length LWPOLYLINE extrusion', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const polyline = converter.convert({
      type: 'LWPOLYLINE',
      flag: 0,
      elevation: 0,
      thickness: 0,
      extrusionDirection: { x: 0, y: 0, z: 0 },
      vertices: [{ x: 1, y: 2, bulge: 0 }]
    } as any) as AcDbPolyline

    expect(polyline.normal).toMatchObject({ x: 0, y: 0, z: 1 })
    expect(polyline.getPoint3dAt(0)).toMatchObject({ x: 1, y: 2, z: 0 })
  })

  it('propagates TEXT extrusion and elevation (issue #296)', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const text = converter.convert({
      type: 'TEXT',
      text: 'N',
      styleName: 'STANDARD',
      textHeight: 2.5,
      startPoint: { x: 100, y: 200 },
      endPoint: { x: 0, y: 0 },
      rotation: 0,
      thickness: 0,
      elevation: 7,
      extrusionDirection: { x: 0, y: 0.019, z: 0.9998 },
      obliqueAngle: 0,
      halign: 0,
      valign: 0,
      xScale: 1
    } as any) as AcDbText

    expect(text).toBeInstanceOf(AcDbText)
    expect(text.normal.x).toBeCloseTo(0)
    expect(text.normal.y).toBeCloseTo(0.019)
    expect(text.normal.z).toBeCloseTo(0.9998)
    expect(text.position.z).toBeCloseTo(7)
    expect(text.alignmentPoint.z).toBeCloseTo(7)
  })

  it('propagates ATTRIB extrusion and elevation (issue #296)', () => {
    acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
    const converter = new AcDbEntityConverter()
    const attrib = converter.convert(
      baseAttrib({
        text: {
          text: 'ROOM-101',
          styleName: 'STANDARD',
          textHeight: 2.5,
          startPoint: { x: 10, y: 20 },
          endPoint: { x: 0, y: 0 },
          rotation: 0,
          obliqueAngle: 0,
          thickness: 0,
          elevation: 3,
          extrusionDirection: { x: 0, y: 0, z: -1 },
          halign: 0,
          valign: 0,
          xScale: 1
        }
      }) as any
    ) as AcDbAttribute

    expect(attrib).toBeInstanceOf(AcDbAttribute)
    expect(attrib.normal).toMatchObject({ x: 0, y: 0, z: -1 })
    expect(attrib.position.z).toBeCloseTo(3)
    expect(attrib.alignmentPoint.z).toBeCloseTo(3)
  })

  describe.each(['TEXT', 'ATTRIB', 'ATTDEF'])(
    '%s alignment at the origin',
    type => {
      const convert = (
        halign: number,
        valign: number,
        elevation: number,
        alignment: { x: number; y: number; z?: number }
      ) => {
        acdbHostApplicationServices().workingDatabase = new AcDbDatabase()
        const text = {
          text: 'WM',
          styleName: 'STANDARD',
          textHeight: 2,
          startPoint: { x: 10, y: 20 },
          endPoint: alignment,
          rotation: 0,
          thickness: 0,
          elevation,
          halign,
          valign,
          xScale: 1
        }
        const source =
          type === 'TEXT'
            ? { type, handle: 'A1', layer: '0', ...text }
            : baseAttrib({ type, text, alignmentPoint: alignment })
        return new AcDbEntityConverter().convert(source as any) as AcDbText
      }

      it.each([
        [1, 0, 0],
        [0, 3, 0],
        [1, 2, 7],
        [0, 3, 7]
      ])(
        'preserves justified alignment at the origin (h=%s, v=%s, z=%s)',
        (halign, valign, elevation) => {
          const text = convert(halign, valign, elevation, { x: 0, y: 0 })
          expect(text.hasAlignmentPoint).toBe(true)
          expect(text.alignmentPoint).toMatchObject({
            x: 0,
            y: 0,
            z: elevation
          })
          expect(text.subGetGripPoints()[0]).toMatchObject({
            x: 0,
            y: 0,
            z: elevation
          })
        }
      )

      it.each([0, 7])(
        'uses the insertion point for default left-baseline text (z=%s)',
        elevation => {
          const text = convert(0, 0, elevation, { x: 0, y: 0, z: elevation })
          expect(text.hasAlignmentPoint).toBe(false)
          expect(text.alignmentPoint).toMatchObject({
            x: 10,
            y: 20,
            z: elevation
          })
          expect(text.subGetGripPoints()[0]).toMatchObject({
            x: 10,
            y: 20,
            z: elevation
          })
        }
      )
    }
  )
})
