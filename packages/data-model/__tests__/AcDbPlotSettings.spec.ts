import { AcDbDxfFiler } from '../src/base'
import { AcDbPlotSettings } from '../src/object/layout/AcDbPlotSettings'
import { expectDetachedClone } from '../test-utils/cloneTestUtils'

describe('AcDbPlotSettings', () => {
  it('creates a detached clone with a new objectId', () => {
    expectDetachedClone(() => new AcDbPlotSettings())
  })

  it('round-trips PlotViewportBorders through DXF group 70', () => {
    const settings = new AcDbPlotSettings()
    settings.plotViewportBorders = true

    const out = new AcDbDxfFiler()
    settings.dxfOutFields(out)

    const restored = new AcDbPlotSettings()
    restored.dxfInFields(AcDbDxfFiler.fromString(out.toString()))
    expect(restored.plotViewportBorders).toBe(true)

    settings.plotViewportBorders = false
    const off = new AcDbDxfFiler()
    settings.dxfOutFields(off)
    const restoredOff = new AcDbPlotSettings()
    restoredOff.dxfInFields(AcDbDxfFiler.fromString(off.toString()))
    expect(restoredOff.plotViewportBorders).toBe(false)
  })
})
