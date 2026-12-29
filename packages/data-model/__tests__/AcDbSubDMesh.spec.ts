import {
  AcGiContext,
  AcGiRenderMode,
  AcGiVisualStyleType,
  DEFAULT_ACGI_CONTEXT
} from '@mlightcad/graphic-interface'

import { AcDbDxfFiler, acdbHostApplicationServices } from '../src/base'
import { AcDbDatabase } from '../src/database'
import {
  acdbCreateEntityForDxfIn,
  acdbDxfInEntity
} from '../src/dxf/AcDbDxfEntityFactory'
import { AcDbSubDMesh } from '../src/entity'
import { AcDbVisualStyle } from '../src/object/AcDbVisualStyle'

const createWorkingDb = () => {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db
  return db
}

/** Unit quad: two triangles worth of faces as one quad face list. */
function unitQuadMesh(subdivisionLevel = 0) {
  return new AcDbSubDMesh(
    [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
    [4, 0, 1, 2, 3],
    subdivisionLevel
  )
}

describe('AcDbSubDMesh', () => {
  beforeEach(() => {
    createWorkingDb()
  })

  it('exposes type names and control-mesh counts', () => {
    const mesh = unitQuadMesh(2)
    expect(AcDbSubDMesh.typeName).toBe('SubDMesh')
    expect(mesh.dxfTypeName).toBe('MESH')
    expect(mesh.numberOfVertices).toBe(4)
    expect(mesh.numberOfFaces).toBe(1)
    expect(mesh.subdivisionLevel).toBe(2)
  })

  it('writes MESH subclass fields', () => {
    const db = createWorkingDb()
    const mesh = unitQuadMesh(1)
    db.tables.blockTable.modelSpace.appendEntity(mesh)

    const filer = new AcDbDxfFiler()
    expect(mesh.dxfOutFields(filer)).toBe(mesh)

    const dxf = filer.toString()
    expect(dxf).toContain('100\nAcDbSubDMesh\n')
    expect(dxf).toContain('71\n2\n')
    expect(dxf).toContain('72\n0\n')
    expect(dxf).toContain('91\n1\n')
    expect(dxf).toContain('92\n4\n')
    expect(dxf).toContain('93\n5\n')
    expect(dxf).toContain('90\n4\n')
    expect(dxf).toContain('94\n0\n')
    expect(dxf).toContain('95\n0\n')
  })

  it('round-trips vertices, faces, and subdivision level through dxfInFields', () => {
    const db = createWorkingDb()
    const original = unitQuadMesh(3)
    db.tables.blockTable.modelSpace.appendEntity(original)

    const out = new AcDbDxfFiler()
    original.dxfOutFields(out)

    const restored = new AcDbSubDMesh([], [], 0)
    restored.dxfInFields(AcDbDxfFiler.fromString(out.toString()))

    expect(restored.subdivisionLevel).toBe(3)
    expect(restored.numberOfVertices).toBe(4)
    expect(restored.numberOfFaces).toBe(1)
    expect(Array.from(restored.vertices)).toEqual(Array.from(original.vertices))
    expect(Array.from(restored.faces)).toEqual(Array.from(original.faces))
    expect(restored.geometricExtents.max).toMatchObject({ x: 1, y: 1, z: 0 })
  })

  it('reads AutoCAD MESH layout including edges and creases', () => {
    // Cube-top quad with one crease edge — mirrors the AutoCAD / ezdxf layout.
    const dxf = [
      '0',
      'MESH',
      '5',
      '1E4',
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbSubDMesh',
      '71',
      '2',
      '72',
      '0',
      '91',
      '2',
      '92',
      '4',
      '10',
      '0',
      '20',
      '0',
      '30',
      '0',
      '10',
      '1',
      '20',
      '0',
      '30',
      '0',
      '10',
      '1',
      '20',
      '1',
      '30',
      '0',
      '10',
      '0',
      '20',
      '1',
      '30',
      '0',
      '93',
      '5',
      '90',
      '4',
      '90',
      '0',
      '90',
      '1',
      '90',
      '2',
      '90',
      '3',
      '94',
      '1',
      '90',
      '0',
      '90',
      '1',
      '95',
      '1',
      '140',
      '2.0',
      '90',
      '0',
      '0',
      'EOF'
    ].join('\n')

    const filer = AcDbDxfFiler.fromString(dxf)
    const mesh = acdbDxfInEntity(filer)
    expect(mesh).toBeInstanceOf(AcDbSubDMesh)
    const subd = mesh as AcDbSubDMesh
    expect(subd.subdivisionLevel).toBe(2)
    expect(subd.numberOfVertices).toBe(4)
    expect(subd.numberOfFaces).toBe(1)
    expect(Array.from(subd.faces)).toEqual([4, 0, 1, 2, 3])
    expect(Array.from(subd.vertices)).toEqual([
      0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0
    ])
  })

  it('registers MESH in the DXF entity factory', () => {
    const empty = acdbCreateEntityForDxfIn('MESH')
    expect(empty).toBeInstanceOf(AcDbSubDMesh)
    expect((empty as AcDbSubDMesh).numberOfVertices).toBe(0)
  })

  it('reads multi-face meshes', () => {
    const dxf = [
      '0',
      'MESH',
      '5',
      'AB',
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbSubDMesh',
      '71',
      '2',
      '72',
      '0',
      '91',
      '0',
      '92',
      '6',
      '10',
      '0',
      '20',
      '0',
      '30',
      '0',
      '10',
      '1',
      '20',
      '0',
      '30',
      '0',
      '10',
      '1',
      '20',
      '1',
      '30',
      '0',
      '10',
      '0',
      '20',
      '1',
      '30',
      '0',
      '10',
      '2',
      '20',
      '0',
      '30',
      '0',
      '10',
      '2',
      '20',
      '1',
      '30',
      '0',
      '93',
      '10',
      '90',
      '4',
      '90',
      '0',
      '90',
      '1',
      '90',
      '2',
      '90',
      '3',
      '90',
      '4',
      '90',
      '1',
      '90',
      '4',
      '90',
      '5',
      '90',
      '2',
      '94',
      '0',
      '95',
      '0',
      '90',
      '0',
      '0',
      'EOF'
    ].join('\n')

    const mesh = acdbDxfInEntity(AcDbDxfFiler.fromString(dxf)) as AcDbSubDMesh
    expect(mesh).toBeInstanceOf(AcDbSubDMesh)
    expect(mesh.numberOfVertices).toBe(6)
    expect(Array.from(mesh.faces)).toEqual([4, 0, 1, 2, 3, 4, 1, 4, 5, 2])
    expect(mesh.numberOfFaces).toBe(2)
  })

  it('ignores extra face 90s before 94 instead of treating them as overrides', () => {
    // 93=5 seals one quad; an extra 90 before 94 must not wipe/truncate faces.
    const dxf = [
      '0',
      'MESH',
      '5',
      'EF',
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbSubDMesh',
      '71',
      '2',
      '72',
      '0',
      '91',
      '0',
      '92',
      '4',
      '10',
      '0',
      '20',
      '0',
      '30',
      '0',
      '10',
      '1',
      '20',
      '0',
      '30',
      '0',
      '10',
      '1',
      '20',
      '1',
      '30',
      '0',
      '10',
      '0',
      '20',
      '1',
      '30',
      '0',
      '93',
      '5',
      '90',
      '4',
      '90',
      '0',
      '90',
      '1',
      '90',
      '2',
      '90',
      '3',
      '90',
      '99',
      '94',
      '0',
      '95',
      '0',
      '90',
      '0',
      '0',
      'EOF'
    ].join('\n')

    const mesh = acdbDxfInEntity(AcDbDxfFiler.fromString(dxf)) as AcDbSubDMesh
    expect(Array.from(mesh.faces)).toEqual([4, 0, 1, 2, 3])
    expect(mesh.numberOfFaces).toBe(1)
  })

  it('keeps faces when 93 overstates and 94 seals the section', () => {
    const dxf = [
      '0',
      'MESH',
      '5',
      'CD',
      '100',
      'AcDbEntity',
      '8',
      '0',
      '100',
      'AcDbSubDMesh',
      '71',
      '2',
      '72',
      '0',
      '91',
      '1',
      '92',
      '3',
      '10',
      '0',
      '20',
      '0',
      '30',
      '0',
      '10',
      '1',
      '20',
      '0',
      '30',
      '0',
      '10',
      '0',
      '20',
      '1',
      '30',
      '0',
      '93',
      '10',
      '90',
      '3',
      '90',
      '0',
      '90',
      '1',
      '90',
      '2',
      '94',
      '0',
      '95',
      '0',
      '90',
      '0',
      '0',
      'EOF'
    ].join('\n')

    const mesh = acdbDxfInEntity(AcDbDxfFiler.fromString(dxf)) as AcDbSubDMesh
    expect(mesh.subdivisionLevel).toBe(1)
    expect(Array.from(mesh.faces)).toEqual([3, 0, 1, 2])
    expect(mesh.numberOfFaces).toBe(1)
  })

  describe('subWorldDraw visual style', () => {
    const createGiEntity = () => ({
      objectId: '',
      ownerId: '',
      layerName: '',
      visible: true,
      applyMatrix: jest.fn(),
      addChild: jest.fn(),
      fastDeepClone: jest.fn()
    })

    const createRenderer = (db: AcDbDatabase) => {
      const traits: Record<string, unknown> = {}
      return {
        context: new AcGiContext({
          ...DEFAULT_ACGI_CONTEXT,
          database: db
        }),
        subEntityTraits: traits,
        triangleMesh: jest.fn(() => createGiEntity()),
        lineSegments: jest.fn(() => createGiEntity()),
        group: jest.fn((children: unknown[] = []) => {
          const group = createGiEntity() as Record<string, unknown>
          group.children = children
          return group
        })
      }
    }

    it('draws edges under default OPTIMIZED_2D even when triangleMesh exists', () => {
      const db = createWorkingDb()
      const mesh = unitQuadMesh()
      db.tables.blockTable.modelSpace.appendEntity(mesh)
      const renderer = createRenderer(db)

      mesh.worldDraw(renderer as never)

      expect(renderer.triangleMesh).not.toHaveBeenCalled()
      expect(renderer.lineSegments).toHaveBeenCalled()
    })

    it('draws edges for an explicit 2dWireframe visual style', () => {
      const db = createWorkingDb()
      const style = new AcDbVisualStyle()
      style.description = '2dWireframe'
      style.type = AcGiVisualStyleType.Wireframe2D
      db.objects.visualStyle.setAt(style.description, style)
      const active = db.ensureActiveVport()
      active.visualStyleObjectId = style.objectId

      const mesh = unitQuadMesh()
      db.tables.blockTable.modelSpace.appendEntity(mesh)
      const renderer = createRenderer(db)

      mesh.worldDraw(renderer as never)

      expect(renderer.triangleMesh).not.toHaveBeenCalled()
      expect(renderer.lineSegments).toHaveBeenCalled()
    })

    it('draws a filled mesh plus edges for ShadedWithEdges', () => {
      const db = createWorkingDb()
      const style = new AcDbVisualStyle()
      style.description = 'ShadedWithEdges'
      style.type = AcGiVisualStyleType.ShadedWithEdges
      db.objects.visualStyle.setAt(style.description, style)
      const active = db.ensureActiveVport()
      active.visualStyleObjectId = style.objectId
      active.renderMode = AcGiRenderMode.GOURAUD_SHADED_WITH_WIREFRAME

      const mesh = unitQuadMesh()
      db.tables.blockTable.modelSpace.appendEntity(mesh)
      const renderer = createRenderer(db)

      mesh.worldDraw(renderer as never)

      expect(renderer.triangleMesh).toHaveBeenCalled()
      expect(renderer.lineSegments).toHaveBeenCalled()
      expect(renderer.group).toHaveBeenCalled()
    })

    it('draws a triangle mesh for Realistic when the renderer supports it', () => {
      const db = createWorkingDb()
      const style = new AcDbVisualStyle()
      style.description = 'Realistic'
      style.type = AcGiVisualStyleType.Realistic
      db.objects.visualStyle.setAt(style.description, style)
      const active = db.ensureActiveVport()
      active.visualStyleObjectId = style.objectId
      active.renderMode = AcGiRenderMode.GOURAUD_SHADED

      const mesh = unitQuadMesh()
      db.tables.blockTable.modelSpace.appendEntity(mesh)
      const renderer = createRenderer(db)

      mesh.worldDraw(renderer as never)

      expect(renderer.triangleMesh).toHaveBeenCalled()
    })

    it('honours AcGiContext.is2dWireframe override', () => {
      const db = createWorkingDb()
      const style = new AcDbVisualStyle()
      style.description = 'Realistic'
      style.type = AcGiVisualStyleType.Realistic
      db.objects.visualStyle.setAt(style.description, style)
      const active = db.ensureActiveVport()
      active.visualStyleObjectId = style.objectId
      active.renderMode = AcGiRenderMode.GOURAUD_SHADED

      const mesh = unitQuadMesh()
      db.tables.blockTable.modelSpace.appendEntity(mesh)
      const renderer = createRenderer(db)
      renderer.context.is2dWireframe = true

      mesh.worldDraw(renderer as never)

      expect(renderer.triangleMesh).not.toHaveBeenCalled()
      expect(renderer.lineSegments).toHaveBeenCalled()
    })
  })
})
