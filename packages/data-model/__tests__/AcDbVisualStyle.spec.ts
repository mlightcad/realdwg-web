import { AcGiVisualStyleType } from '@mlightcad/graphic-interface'

import { AcDbDxfFiler } from '../src/base'
import { AcDbVisualStyle } from '../src/object/AcDbVisualStyle'

describe('AcDbVisualStyle', () => {
  it('reads description and type from classic DXF tags', () => {
    // dxfIn expects the filer past group 0 (as AcDbDxfObjectsReader provides).
    const dxf = [
      '5',
      'F5',
      '100',
      'AcDbVisualStyle',
      '2',
      '2dWireframe',
      '70',
      '4',
      '71',
      '1',
      '291',
      '0',
      '0',
      'EOF'
    ].join('\n')

    const style = new AcDbVisualStyle()
    style.dxfIn(AcDbDxfFiler.fromString(dxf))

    expect(style.objectId).toBe('F5')
    expect(style.description).toBe('2dWireframe')
    expect(style.type).toBe(AcGiVisualStyleType.Wireframe2D)
    expect(style.is2dWireframe()).toBe(true)
    expect(style.isWireframe()).toBe(true)
  })

  it('keeps the first group 70 as type when modern layouts repeat 70', () => {
    const dxf = [
      '5',
      '1',
      '100',
      'AcDbVisualStyle',
      '2',
      'Realistic',
      '70',
      '8',
      '177',
      '3',
      '70',
      '58',
      '0',
      'EOF'
    ].join('\n')

    const style = new AcDbVisualStyle()
    style.dxfIn(AcDbDxfFiler.fromString(dxf))

    expect(style.description).toBe('Realistic')
    expect(style.type).toBe(AcGiVisualStyleType.Realistic)
    expect(style.is2dWireframe()).toBe(false)
    expect(style.isWireframe()).toBe(false)
  })

  it('round-trips description and type through dxfOutFields', () => {
    const style = new AcDbVisualStyle()
    style.description = 'Wireframe'
    style.type = AcGiVisualStyleType.Wireframe3D

    const out = new AcDbDxfFiler()
    style.dxfOutFields(out)
    const restored = new AcDbVisualStyle()
    restored.dxfInFields(AcDbDxfFiler.fromString(out.toString()))

    expect(restored.description).toBe('Wireframe')
    expect(restored.type).toBe(AcGiVisualStyleType.Wireframe3D)
    expect(restored.isWireframe()).toBe(true)
    expect(restored.is2dWireframe()).toBe(false)
  })

  it('prefers description over the default type when group 70 is absent', () => {
    const style = new AcDbVisualStyle()
    style.description = 'Realistic'

    expect(style.type).toBe(AcGiVisualStyleType.Wireframe2D)
    expect(style.is2dWireframe()).toBe(false)
    expect(style.isWireframe()).toBe(false)
  })

  it('round-trips faceStyleMonoColor 0 through dxfOutFields', () => {
    const style = new AcDbVisualStyle()
    style.description = 'Realistic'
    style.type = AcGiVisualStyleType.Realistic
    style.faceStyleMonoColor = 0

    const out = new AcDbDxfFiler()
    style.dxfOutFields(out)
    expect(out.toString()).toContain('421')

    const restored = new AcDbVisualStyle()
    restored.dxfInFields(AcDbDxfFiler.fromString(out.toString()))
    expect(restored.faceStyleMonoColor).toBe(0)
  })
})
