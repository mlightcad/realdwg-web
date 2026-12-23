import { AcCmColor, AcCmTransparency } from '@mlightcad/common'

import { acdbHostApplicationServices } from '../src/base/AcDbHostApplicationServices'
import { AcDbDatabase } from '../src/database/AcDbDatabase'
import { AcDbSystemVariables } from '../src/database/AcDbSystemVariables'
import { AcDbSysVarManager } from '../src/database/AcDbSysVarManager'
import { AcDbDataGenerator } from '../src/misc/AcDbDataGenerator'

describe('AcDbSysVarManager', () => {
  it('gets and sets db/non-db vars with conversion and events', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()

    const unknownName = '__unit_test_unknown__'
    expect(() => manager.getVar(unknownName, db)).toThrow(
      'System variable __unit_test_unknown__ not found!'
    )

    const oldPickbox = manager.getVar(AcDbSystemVariables.PICKBOX, db)
    const oldPickstyle = manager.getVar(AcDbSystemVariables.PICKSTYLE, db)
    const oldGroupDisplayMode = manager.getVar(
      AcDbSystemVariables.GROUPDISPLAYMODE,
      db
    )
    const oldGripColor = manager.getVar(AcDbSystemVariables.GRIPCOLOR, db)
    const oldGripHot = manager.getVar(AcDbSystemVariables.GRIPHOT, db)
    const oldGripObjLimit = manager.getVar(AcDbSystemVariables.GRIPOBJLIMIT, db)
    const oldGrips = manager.getVar(AcDbSystemVariables.GRIPS, db)
    const oldGripSize = manager.getVar(AcDbSystemVariables.GRIPSIZE, db)
    const events: string[] = []
    manager.events.sysVarChanged.addEventListener(e => events.push(e.name))

    manager.setVar(AcDbSystemVariables.PICKBOX, '12', db)
    expect(manager.getVar(AcDbSystemVariables.PICKBOX, db)).toBe(12)

    expect(manager.getVar(AcDbSystemVariables.GRIPCOLOR, db)).toBe(150)
    manager.setVar(AcDbSystemVariables.GRIPCOLOR, '5', db)
    expect(manager.getVar(AcDbSystemVariables.GRIPCOLOR, db)).toBe(5)
    manager.setVar(AcDbSystemVariables.GRIPCOLOR, 255, db)
    expect(manager.getVar(AcDbSystemVariables.GRIPCOLOR, db)).toBe(255)
    expect(() => manager.setVar(AcDbSystemVariables.GRIPCOLOR, 0, db)).toThrow(
      'Invalid GRIPCOLOR value! Valid range is 1 to 255.'
    )
    expect(() =>
      manager.setVar(AcDbSystemVariables.GRIPCOLOR, 256, db)
    ).toThrow('Invalid GRIPCOLOR value! Valid range is 1 to 255.')

    expect(manager.getVar(AcDbSystemVariables.GRIPHOT, db)).toBe(12)
    manager.setVar(AcDbSystemVariables.GRIPHOT, '5', db)
    expect(manager.getVar(AcDbSystemVariables.GRIPHOT, db)).toBe(5)
    manager.setVar(AcDbSystemVariables.GRIPHOT, 255, db)
    expect(manager.getVar(AcDbSystemVariables.GRIPHOT, db)).toBe(255)
    expect(() => manager.setVar(AcDbSystemVariables.GRIPHOT, 0, db)).toThrow(
      'Invalid GRIPHOT value! Valid range is 1 to 255.'
    )
    expect(() => manager.setVar(AcDbSystemVariables.GRIPHOT, 256, db)).toThrow(
      'Invalid GRIPHOT value! Valid range is 1 to 255.'
    )

    expect(manager.getVar(AcDbSystemVariables.GRIPOBJLIMIT, db)).toBe(100)
    manager.setVar(AcDbSystemVariables.GRIPOBJLIMIT, '50', db)
    expect(manager.getVar(AcDbSystemVariables.GRIPOBJLIMIT, db)).toBe(50)
    manager.setVar(AcDbSystemVariables.GRIPOBJLIMIT, 0, db)
    expect(manager.getVar(AcDbSystemVariables.GRIPOBJLIMIT, db)).toBe(0)
    expect(() =>
      manager.setVar(AcDbSystemVariables.GRIPOBJLIMIT, 32768, db)
    ).toThrow('Invalid GRIPOBJLIMIT value! Valid range is 0 to 32767.')

    expect(manager.getVar(AcDbSystemVariables.GRIPS, db)).toBe(2)
    manager.setVar(AcDbSystemVariables.GRIPS, '1', db)
    expect(manager.getVar(AcDbSystemVariables.GRIPS, db)).toBe(1)
    manager.setVar(AcDbSystemVariables.GRIPS, 0, db)
    expect(manager.getVar(AcDbSystemVariables.GRIPS, db)).toBe(0)
    expect(() => manager.setVar(AcDbSystemVariables.GRIPS, 3, db)).toThrow(
      'Invalid GRIPS value! Valid range is 0 to 2.'
    )

    expect(manager.getVar(AcDbSystemVariables.PICKSTYLE, db)).toBe(1)
    manager.setVar(AcDbSystemVariables.PICKSTYLE, '3', db)
    expect(manager.getVar(AcDbSystemVariables.PICKSTYLE, db)).toBe(3)
    manager.setVar(AcDbSystemVariables.PICKSTYLE, 0, db)
    expect(manager.getVar(AcDbSystemVariables.PICKSTYLE, db)).toBe(0)
    expect(() => manager.setVar(AcDbSystemVariables.PICKSTYLE, 4, db)).toThrow(
      'Invalid PICKSTYLE value! Valid range is 0 to 3.'
    )

    expect(manager.getVar(AcDbSystemVariables.GROUPDISPLAYMODE, db)).toBe(2)
    manager.setVar(AcDbSystemVariables.GROUPDISPLAYMODE, '1', db)
    expect(manager.getVar(AcDbSystemVariables.GROUPDISPLAYMODE, db)).toBe(1)
    manager.setVar(AcDbSystemVariables.GROUPDISPLAYMODE, 0, db)
    expect(manager.getVar(AcDbSystemVariables.GROUPDISPLAYMODE, db)).toBe(0)
    expect(() =>
      manager.setVar(AcDbSystemVariables.GROUPDISPLAYMODE, 3, db)
    ).toThrow('Invalid GROUPDISPLAYMODE value! Valid range is 0 to 2.')

    expect(manager.getVar(AcDbSystemVariables.GRIPSIZE, db)).toBe(5)
    manager.setVar(AcDbSystemVariables.GRIPSIZE, '10', db)
    expect(manager.getVar(AcDbSystemVariables.GRIPSIZE, db)).toBe(10)
    manager.setVar(AcDbSystemVariables.GRIPSIZE, 255, db)
    expect(manager.getVar(AcDbSystemVariables.GRIPSIZE, db)).toBe(255)
    expect(() => manager.setVar(AcDbSystemVariables.GRIPSIZE, 0, db)).toThrow(
      'Invalid GRIPSIZE value! Valid range is 1 to 255.'
    )
    expect(() => manager.setVar(AcDbSystemVariables.GRIPSIZE, 256, db)).toThrow(
      'Invalid GRIPSIZE value! Valid range is 1 to 255.'
    )

    expect(manager.getVar(AcDbSystemVariables.CURSORSIZE, db)).toBe(5)
    manager.setVar(AcDbSystemVariables.CURSORSIZE, '20', db)
    expect(manager.getVar(AcDbSystemVariables.CURSORSIZE, db)).toBe(20)
    expect(() => manager.setVar(AcDbSystemVariables.CURSORSIZE, 0, db)).toThrow(
      /Invalid CURSORSIZE/
    )
    expect(() => manager.setVar(AcDbSystemVariables.CURSORSIZE, 101, db)).toThrow(
      /Invalid CURSORSIZE/
    )

    expect(manager.getVar(AcDbSystemVariables.PICKBOX, db)).toBe(12)
    manager.setVar(AcDbSystemVariables.PICKBOX, '0', db)
    expect(manager.getVar(AcDbSystemVariables.PICKBOX, db)).toBe(0)
    manager.setVar(AcDbSystemVariables.PICKBOX, 50, db)
    expect(manager.getVar(AcDbSystemVariables.PICKBOX, db)).toBe(50)
    expect(() => manager.setVar(AcDbSystemVariables.PICKBOX, -1, db)).toThrow(
      /Invalid PICKBOX/
    )
    expect(() => manager.setVar(AcDbSystemVariables.PICKBOX, 51, db)).toThrow(
      /Invalid PICKBOX/
    )
    manager.setVar(AcDbSystemVariables.PICKBOX, 12, db)

    manager.setVar(AcDbSystemVariables.DYNPROMPT, 'false', db)
    expect(manager.getVar(AcDbSystemVariables.DYNPROMPT, db)).toBe(false)

    expect(manager.getVar(AcDbSystemVariables.TILEMODE, db)).toBe(1)
    manager.setVar(AcDbSystemVariables.TILEMODE, 0, db)
    expect(manager.getVar(AcDbSystemVariables.TILEMODE, db)).toBe(0)
    expect(db.tilemode).toBe(0)
    manager.setVar(AcDbSystemVariables.TILEMODE, '1', db)
    expect(db.tilemode).toBe(1)

    expect(manager.getVar(AcDbSystemVariables.CTAB, db)).toBe('Model')
    expect(db.ctab).toBe('Model')

    expect(manager.getVar(AcDbSystemVariables.OPENPROF, db)).toBe(false)
    manager.setVar(AcDbSystemVariables.OPENPROF, true, db)
    expect(manager.getVar(AcDbSystemVariables.OPENPROF, db)).toBe(true)
    manager.setVar(AcDbSystemVariables.OPENPROF, 'false', db)
    expect(manager.getVar(AcDbSystemVariables.OPENPROF, db)).toBe(false)

    manager.setVar(AcDbSystemVariables.MEASUREMENTCOLOR, 'red', db)
    expect(
      manager.getVar(AcDbSystemVariables.MEASUREMENTCOLOR, db)
    ).toBeInstanceOf(AcCmColor)

    expect(events).toContain(AcDbSystemVariables.PICKBOX.toLowerCase())

    manager.setVar(AcDbSystemVariables.CLAYER, '0', db)
    expect(manager.getVar(AcDbSystemVariables.CLAYER, db)).toBe('0')

    manager.setVar(AcDbSystemVariables.CMLSTYLE, 'FILL', db)
    expect(manager.getVar(AcDbSystemVariables.CMLSTYLE, db)).toBe('FILL')
    manager.setVar(AcDbSystemVariables.CMLSCALE, 20, db)
    expect(manager.getVar(AcDbSystemVariables.CMLSCALE, db)).toBe(20)

    manager.setVar(AcDbSystemVariables.CMLEADERSTYLE, 'ANNOTATION', db)
    expect(manager.getVar(AcDbSystemVariables.CMLEADERSTYLE, db)).toBe(
      'ANNOTATION'
    )
    manager.setVar(AcDbSystemVariables.HPCOLOR, 'RGB:10,20,30', db)
    expect(manager.getVar(AcDbSystemVariables.HPCOLOR, db)?.toString()).toBe(
      'RGB:10,20,30'
    )
    expect(
      manager.getDescriptor(AcDbSystemVariables.CETRANSPARENCY)?.type
    ).toBe('transparency')
    manager.setVar(AcDbSystemVariables.CETRANSPARENCY, '25', db)
    const ceTransparency = manager.getVar(
      AcDbSystemVariables.CETRANSPARENCY,
      db
    )
    expect(ceTransparency).toBeInstanceOf(AcCmTransparency)
    expect((ceTransparency as AcCmTransparency).percentage).toBe(25)

    const serializedTransparency = new AcCmTransparency()
    serializedTransparency.percentage = 30
    manager.setVar(
      AcDbSystemVariables.CETRANSPARENCY,
      serializedTransparency.serialize(),
      db
    )
    expect(db.cetransparency.percentage).toBe(30)

    const directTransparency = new AcCmTransparency()
    directTransparency.percentage = 40
    db.cetransparency = directTransparency
    directTransparency.percentage = 45
    expect(db.cetransparency.percentage).toBe(40)

    manager.setVar(AcDbSystemVariables.HPTRANSPARENCY, '35', db)
    const hpTransparency = manager.getVar(
      AcDbSystemVariables.HPTRANSPARENCY,
      db
    )
    expect(hpTransparency).toBeInstanceOf(AcCmTransparency)
    expect((hpTransparency as AcCmTransparency).percentage).toBe(35)

    manager.setVar(AcDbSystemVariables.CELTYPE, 'BYLAYER', db)
    expect(manager.getVar(AcDbSystemVariables.CELTYPE, db)).toBe('ByLayer')

    manager.setVar(AcDbSystemVariables.POLARMODE, 3, db)
    expect(manager.getVar(AcDbSystemVariables.POLARMODE, db)).toBe(3)
    manager.setVar(AcDbSystemVariables.POLARANG, '45', db)
    expect(manager.getVar(AcDbSystemVariables.POLARANG, db)).toBe(45)
    manager.setVar(AcDbSystemVariables.POLARADDANG, '15;30;60', db)
    expect(manager.getVar(AcDbSystemVariables.POLARADDANG, db)).toBe('15;30;60')

    expect(() =>
      manager.setVar(AcDbSystemVariables.PICKBOX, 'NaN-input', db)
    ).toThrow('Invalid number input!')
    expect(() =>
      manager.setVar(AcDbSystemVariables.MEASUREMENTCOLOR, 'bad-color', db)
    ).toThrow('Invalid color value!')

    manager.setVar(AcDbSystemVariables.PICKBOX, oldPickbox as number, db)
    manager.setVar(AcDbSystemVariables.PICKSTYLE, oldPickstyle as number, db)
    manager.setVar(
      AcDbSystemVariables.GROUPDISPLAYMODE,
      oldGroupDisplayMode as number,
      db
    )
    manager.setVar(AcDbSystemVariables.GRIPCOLOR, oldGripColor as number, db)
    manager.setVar(AcDbSystemVariables.GRIPHOT, oldGripHot as number, db)
    manager.setVar(
      AcDbSystemVariables.GRIPOBJLIMIT,
      oldGripObjLimit as number,
      db
    )
    manager.setVar(AcDbSystemVariables.GRIPS, oldGrips as number, db)
    manager.setVar(AcDbSystemVariables.GRIPSIZE, oldGripSize as number, db)
  })

  it('accepts only 0 and 1 for PLOTOFFSET', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()
    const name = AcDbSystemVariables.PLOTOFFSET

    expect(manager.getDescriptor(name)?.isDbVar).toBe(false)
    manager.setVar(name, '1', db)
    expect(manager.getVar(name, db)).toBe(1)
    expect(() => manager.setVar(name, 2, db)).toThrow(/Invalid PLOTOFFSET/)
    expect(() => manager.setVar(name, -1, db)).toThrow(/Invalid PLOTOFFSET/)
    expect(manager.getVar(name, db)).toBe(1)
    manager.setVar(name, 0, db)
    expect(manager.getVar(name, db)).toBe(0)
  })

  it('supports registry helpers and defaults', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()

    manager.registerVar({
      name: '__UNIT_BOOL__',
      type: 'boolean',
      isDbVar: false,
      defaultValue: true
    })

    manager.registerMany([
      {
        name: '__UNIT_NUM__',
        type: 'number',
        isDbVar: false,
        defaultValue: 1
      }
    ])

    expect(manager.getDescriptor('__UNIT_BOOL__')?.name).toBe('__unit_bool__')
    expect(manager.getDefaultValue('__UNIT_BOOL__')).toBe(true)
    expect(manager.getVar('__UNIT_BOOL__', db)).toBe(true)
    expect(manager.getDefaultValue(AcDbSystemVariables.CMLSTYLE)).toBe(
      'Standard'
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.CMLSCALE)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.CMLEADERSTYLE)).toBe(
      'Standard'
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.HPASSOC)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.HPANG)).toBe(0)
    expect(
      manager.getDefaultValue(AcDbSystemVariables.HPBACKGROUNDCOLOR)?.toString()
    ).toBe('None')
    expect(
      manager.getDefaultValue(AcDbSystemVariables.HPCOLOR)?.toString()
    ).toBe('ByLayer')
    expect(manager.getDefaultValue(AcDbSystemVariables.HPDOUBLE)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.HPISLANDDETECTION)).toBe(
      1
    )
    expect(
      manager.getDefaultValue(AcDbSystemVariables.HPISLANDDETECTIONMODE)
    ).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.HPORIGIN)).toEqual({
      x: 0,
      y: 0,
      z: 0
    })
    expect(manager.getDefaultValue(AcDbSystemVariables.HPORIGINMODE)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.HPLAYER)).toBe('.')
    expect(manager.getDefaultValue(AcDbSystemVariables.HPNAME)).toBe('ANGLE')
    expect(manager.getDefaultValue(AcDbSystemVariables.HPSCALE)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.HPSEPARATE)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.HPQUICKPREVIEW)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.HPQUICKPREVTIMEOUT)).toBe(
      2
    )
    expect(
      manager.getDefaultValue(AcDbSystemVariables.CETRANSPARENCY)
    ).toBeInstanceOf(AcCmTransparency)
    expect(
      manager.getDefaultValue(AcDbSystemVariables.CETRANSPARENCY)?.toString()
    ).toBe('ByLayer')
    expect(
      manager.getDefaultValue(AcDbSystemVariables.HPTRANSPARENCY)
    ).toBeInstanceOf(AcCmTransparency)
    expect(
      manager.getDefaultValue(AcDbSystemVariables.HPTRANSPARENCY)?.toString()
    ).toBe('ByLayer')
    expect(manager.getDefaultValue(AcDbSystemVariables.CELTYPE)).toBe('ByLayer')
    expect(manager.getDefaultValue(AcDbSystemVariables.POLARADDANG)).toBe('')
    expect(manager.getDefaultValue(AcDbSystemVariables.POLARMODE)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.POLARANG)).toBe(90)
    expect(manager.getDefaultValue(AcDbSystemVariables.GRIPCOLOR)).toBe(150)
    expect(manager.getDefaultValue(AcDbSystemVariables.GRIPHOT)).toBe(12)
    expect(manager.getDefaultValue(AcDbSystemVariables.GRIPOBJLIMIT)).toBe(100)
    expect(manager.getDefaultValue(AcDbSystemVariables.GRIPS)).toBe(2)
    expect(manager.getDefaultValue(AcDbSystemVariables.PICKSTYLE)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.GROUPDISPLAYMODE)).toBe(
      2
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.GRIPSIZE)).toBe(5)
    expect(manager.getDefaultValue(AcDbSystemVariables.CURSORSIZE)).toBe(5)
    expect(manager.getDefaultValue(AcDbSystemVariables.PICKBOX)).toBe(3)
    expect(manager.getDefaultValue(AcDbSystemVariables.PLOTOFFSET)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.COMPAREHATCH)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.COMPAREPROPS)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.COMPARERCMARGIN)).toBe(5)
    expect(manager.getDefaultValue(AcDbSystemVariables.COMPARETEXT)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.COMPARETOLERANCE)).toBe(
      6
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.CTAB)).toBe('Model')
    expect(manager.getDescriptor(AcDbSystemVariables.CTAB)?.isDbVar).toBe(true)
    expect(manager.getDefaultValue(AcDbSystemVariables.TILEMODE)).toBe(1)
    expect(manager.getDescriptor(AcDbSystemVariables.TILEMODE)?.isDbVar).toBe(
      true
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.TRIMMODE)).toBe(1)
    expect(manager.getDescriptor(AcDbSystemVariables.TRIMMODE)?.isDbVar).toBe(
      false
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.FILLETRAD)).toBe(0)
    expect(manager.getDescriptor(AcDbSystemVariables.FILLETRAD)?.isDbVar).toBe(
      true
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.NORTHDIRECTION)).toBe(0)
    expect(
      manager.getDescriptor(AcDbSystemVariables.NORTHDIRECTION)?.isDbVar
    ).toBe(true)
    expect(manager.getDefaultValue(AcDbSystemVariables.CHAMFERA)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.CHAMFERB)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.CHAMFERC)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.CHAMFERD)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.CHAMMODE)).toBe(0)
    expect(manager.getDescriptor(AcDbSystemVariables.CHAMMODE)?.isDbVar).toBe(
      false
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.FILLETPOLYARC)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.COMMANDPREVIEW)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.LAYOUTTAB)).toBe(1)
    expect(manager.getDescriptor(AcDbSystemVariables.LAYOUTTAB)?.isDbVar).toBe(
      false
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.STATUSBAR)).toBe(1)
    expect(manager.getDescriptor(AcDbSystemVariables.STATUSBAR)?.isDbVar).toBe(
      false
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.ROLLOVERTIPS)).toBe(1)
    expect(
      manager.getDescriptor(AcDbSystemVariables.ROLLOVERTIPS)?.isDbVar
    ).toBe(false)
    expect(manager.getDefaultValue(AcDbSystemVariables.SELECTIONEFFECT)).toBe(1)
    expect(
      manager.getDescriptor(AcDbSystemVariables.SELECTIONEFFECT)?.isDbVar
    ).toBe(false)
    expect(
      manager.getDefaultValue(AcDbSystemVariables.SELECTIONEFFECTCOLOR)
    ).toBe(0)
    expect(
      manager.getDescriptor(AcDbSystemVariables.SELECTIONEFFECTCOLOR)?.isDbVar
    ).toBe(false)
    expect(manager.getDefaultValue(AcDbSystemVariables.PROJMODE)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSAXISANG)).toBe(90)
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSBASE)).toBe('')
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSFOLLOW)).toBe(0)
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSICON)).toBe(3)
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSVP)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSNAME)).toBe('')
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSORG)).toEqual({
      x: 0,
      y: 0,
      z: 0
    })
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSSELECTMODE)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSVIEW)).toBe(1)
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSXDIR)).toEqual({
      x: 1,
      y: 0,
      z: 0
    })
    expect(manager.getDefaultValue(AcDbSystemVariables.UCSYDIR)).toEqual({
      x: 0,
      y: 1,
      z: 0
    })
    expect(manager.getDefaultValue(AcDbSystemVariables.WORLDUCS)).toBe(1)
    expect(manager.getAllDescriptors().length).toBeGreaterThan(0)
    expect(() => manager.getDefaultValue('__NOT_FOUND__')).toThrow(
      'System variable __not_found__ not found!'
    )
  })

  it('exposes read-only DWGNAME on the working database', () => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    const manager = AcDbSysVarManager.instance()
    const workingDb = acdbHostApplicationServices().workingDatabase

    expect(workingDb.dwgname).toMatch(/^Drawing\d+\.dwg$/)
    expect(manager.getVar(AcDbSystemVariables.DWGNAME, workingDb)).toBe(
      workingDb.dwgname
    )
    expect(manager.getDefaultValue(AcDbSystemVariables.DWGNAME)).toBe(
      'Drawing1.dwg'
    )

    workingDb.setDwgName('Floor Plan.dwg')
    expect(manager.getVar(AcDbSystemVariables.DWGNAME, workingDb)).toBe(
      'Floor Plan.dwg'
    )

    expect(() =>
      manager.setVar(AcDbSystemVariables.DWGNAME, 'Other.dwg', workingDb)
    ).toThrow('System variable dwgname is read-only!')
  })

  it('exposes read-only LOGINNAME for the session', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()

    expect(typeof manager.getVar(AcDbSystemVariables.LOGINNAME, db)).toBe(
      'string'
    )
    expect(() =>
      manager.setVar(AcDbSystemVariables.LOGINNAME, 'alice', db)
    ).toThrow(/read-only/i)

    manager.setLoginName('alice')
    expect(manager.getVar(AcDbSystemVariables.LOGINNAME, db)).toBe('alice')
  })

  it('exposes read-only RIBBONSTATE for the session', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()
    const previous = manager.getVar(AcDbSystemVariables.RIBBONSTATE, db) as number

    expect(manager.getVar(AcDbSystemVariables.RIBBONSTATE, db)).toBe(1)
    expect(manager.getDescriptor(AcDbSystemVariables.RIBBONSTATE)?.isDbVar).toBe(
      false
    )
    expect(manager.getDescriptor(AcDbSystemVariables.RIBBONSTATE)?.readOnly).toBe(
      true
    )
    expect(() =>
      manager.setVar(AcDbSystemVariables.RIBBONSTATE, 0, db)
    ).toThrow(/read-only/i)

    manager.setRibbonState(0)
    expect(manager.getVar(AcDbSystemVariables.RIBBONSTATE, db)).toBe(0)
    manager.setRibbonState(1)
    expect(manager.getVar(AcDbSystemVariables.RIBBONSTATE, db)).toBe(1)
    manager.setRibbonState(previous)
  })

  it('registers DWG Compare system variables with AutoCAD defaults and ranges', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()
    const oldCompareProps = manager.getVar(
      AcDbSystemVariables.COMPAREPROPS,
      db
    ) as number

    expect(db.comparehatch).toBe(0)
    expect(db.comparercmargin).toBe(5)
    expect(db.comparetext).toBe(1)
    expect(db.comparetolerance).toBe(6)
    expect(manager.getVar(AcDbSystemVariables.COMPAREHATCH, db)).toBe(0)
    expect(manager.getVar(AcDbSystemVariables.COMPAREPROPS, db)).toBe(0)
    expect(manager.getVar(AcDbSystemVariables.COMPARERCMARGIN, db)).toBe(5)
    expect(manager.getVar(AcDbSystemVariables.COMPARETEXT, db)).toBe(1)
    expect(manager.getVar(AcDbSystemVariables.COMPARETOLERANCE, db)).toBe(6)
    expect(
      manager.getDescriptor(AcDbSystemVariables.COMPAREHATCH)?.isDbVar
    ).toBe(true)
    expect(
      manager.getDescriptor(AcDbSystemVariables.COMPAREPROPS)?.isDbVar
    ).toBe(false)
    expect(
      manager.getDescriptor(AcDbSystemVariables.COMPARERCMARGIN)?.isDbVar
    ).toBe(true)
    expect(
      manager.getDescriptor(AcDbSystemVariables.COMPARETEXT)?.isDbVar
    ).toBe(true)
    expect(
      manager.getDescriptor(AcDbSystemVariables.COMPARETOLERANCE)?.isDbVar
    ).toBe(true)

    manager.setVar(AcDbSystemVariables.COMPAREHATCH, '1', db)
    expect(db.comparehatch).toBe(1)
    manager.setVar(AcDbSystemVariables.COMPAREPROPS, 1 + 2 + 16, db)
    expect(manager.getVar(AcDbSystemVariables.COMPAREPROPS, db)).toBe(19)
    manager.setVar(AcDbSystemVariables.COMPARERCMARGIN, 25, db)
    expect(db.comparercmargin).toBe(25)
    manager.setVar(AcDbSystemVariables.COMPARETEXT, 0, db)
    expect(db.comparetext).toBe(0)
    manager.setVar(AcDbSystemVariables.COMPARETOLERANCE, '0', db)
    expect(db.comparetolerance).toBe(0)

    expect(() =>
      manager.setVar(AcDbSystemVariables.COMPAREHATCH, 2, db)
    ).toThrow('Invalid COMPAREHATCH value! Valid range is 0 to 1.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.COMPAREPROPS, 128, db)
    ).toThrow('Invalid COMPAREPROPS value! Valid range is 0 to 127.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.COMPARERCMARGIN, 0, db)
    ).toThrow('Invalid COMPARERCMARGIN value! Valid range is 1 to 25.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.COMPARETEXT, -1, db)
    ).toThrow('Invalid COMPARETEXT value! Valid range is 0 to 1.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.COMPARETOLERANCE, 15, db)
    ).toThrow('Invalid COMPARETOLERANCE value! Valid range is 0 to 14.')

    expect(() => {
      db.comparehatch = 2
    }).toThrow('Invalid COMPAREHATCH value! Valid range is 0 to 1.')
    expect(() => {
      db.comparercmargin = 0
    }).toThrow('Invalid COMPARERCMARGIN value! Valid range is 1 to 25.')
    expect(() => {
      db.comparetext = -1
    }).toThrow('Invalid COMPARETEXT value! Valid range is 0 to 1.')
    expect(() => {
      db.comparetolerance = 15
    }).toThrow('Invalid COMPARETOLERANCE value! Valid range is 0 to 14.')

    manager.setVar(AcDbSystemVariables.COMPAREHATCH, 0, db)
    manager.setVar(AcDbSystemVariables.COMPAREPROPS, oldCompareProps, db)
    manager.setVar(AcDbSystemVariables.COMPARERCMARGIN, 5, db)
    manager.setVar(AcDbSystemVariables.COMPARETEXT, 1, db)
    manager.setVar(AcDbSystemVariables.COMPARETOLERANCE, 6, db)
  })

  it('registers LAYOUTTAB with AutoCAD defaults and ranges', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()
    const oldLayoutTab = manager.getVar(
      AcDbSystemVariables.LAYOUTTAB,
      db
    ) as number

    expect(manager.getVar(AcDbSystemVariables.LAYOUTTAB, db)).toBe(1)
    expect(manager.getDescriptor(AcDbSystemVariables.LAYOUTTAB)?.isDbVar).toBe(
      false
    )

    manager.setVar(AcDbSystemVariables.LAYOUTTAB, 0, db)
    expect(manager.getVar(AcDbSystemVariables.LAYOUTTAB, db)).toBe(0)
    manager.setVar(AcDbSystemVariables.LAYOUTTAB, 1, db)
    expect(manager.getVar(AcDbSystemVariables.LAYOUTTAB, db)).toBe(1)

    expect(() => manager.setVar(AcDbSystemVariables.LAYOUTTAB, 2, db)).toThrow(
      'Invalid LAYOUTTAB value! Valid range is 0 to 1.'
    )
    expect(() => manager.setVar(AcDbSystemVariables.LAYOUTTAB, -1, db)).toThrow(
      'Invalid LAYOUTTAB value! Valid range is 0 to 1.'
    )

    manager.setVar(AcDbSystemVariables.LAYOUTTAB, oldLayoutTab, db)
  })

  it('registers CTAB and switches the active Model/layout tab', () => {
    const db = new AcDbDatabase()
    new AcDbDataGenerator(db).createDefaultLayout()
    const manager = AcDbSysVarManager.instance()

    expect(manager.getVar(AcDbSystemVariables.CTAB, db)).toBe('Model')
    expect(manager.getDescriptor(AcDbSystemVariables.CTAB)?.isDbVar).toBe(true)
    expect(db.tilemode).toBe(1)

    manager.setVar(AcDbSystemVariables.CTAB, 'Layout1', db)
    expect(manager.getVar(AcDbSystemVariables.CTAB, db)).toBe('Layout1')
    expect(db.ctab).toBe('Layout1')
    expect(db.tilemode).toBe(0)

    manager.setVar(AcDbSystemVariables.CTAB, 'model', db)
    expect(db.ctab).toBe('Model')
    expect(db.tilemode).toBe(1)

    expect(() => manager.setVar(AcDbSystemVariables.CTAB, 'Missing', db)).toThrow(
      /Invalid CTAB value/
    )
  })

  it('registers STATUSBAR with AutoCAD defaults and ranges', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()
    const oldStatusBar = manager.getVar(
      AcDbSystemVariables.STATUSBAR,
      db
    ) as number

    expect(manager.getVar(AcDbSystemVariables.STATUSBAR, db)).toBe(1)
    expect(manager.getDescriptor(AcDbSystemVariables.STATUSBAR)?.isDbVar).toBe(
      false
    )

    manager.setVar(AcDbSystemVariables.STATUSBAR, 0, db)
    expect(manager.getVar(AcDbSystemVariables.STATUSBAR, db)).toBe(0)
    manager.setVar(AcDbSystemVariables.STATUSBAR, 1, db)
    expect(manager.getVar(AcDbSystemVariables.STATUSBAR, db)).toBe(1)

    expect(() => manager.setVar(AcDbSystemVariables.STATUSBAR, 2, db)).toThrow(
      'Invalid STATUSBAR value! Valid range is 0 to 1.'
    )
    expect(() => manager.setVar(AcDbSystemVariables.STATUSBAR, -1, db)).toThrow(
      'Invalid STATUSBAR value! Valid range is 0 to 1.'
    )

    manager.setVar(AcDbSystemVariables.STATUSBAR, oldStatusBar, db)
  })

  it('registers ROLLOVERTIPS with AutoCAD defaults and ranges', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()
    const oldRolloverTips = manager.getVar(
      AcDbSystemVariables.ROLLOVERTIPS,
      db
    ) as number

    expect(manager.getVar(AcDbSystemVariables.ROLLOVERTIPS, db)).toBe(1)
    expect(
      manager.getDescriptor(AcDbSystemVariables.ROLLOVERTIPS)?.isDbVar
    ).toBe(false)

    manager.setVar(AcDbSystemVariables.ROLLOVERTIPS, 0, db)
    expect(manager.getVar(AcDbSystemVariables.ROLLOVERTIPS, db)).toBe(0)
    manager.setVar(AcDbSystemVariables.ROLLOVERTIPS, 1, db)
    expect(manager.getVar(AcDbSystemVariables.ROLLOVERTIPS, db)).toBe(1)

    expect(() =>
      manager.setVar(AcDbSystemVariables.ROLLOVERTIPS, 2, db)
    ).toThrow('Invalid ROLLOVERTIPS value! Valid range is 0 to 1.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.ROLLOVERTIPS, -1, db)
    ).toThrow('Invalid ROLLOVERTIPS value! Valid range is 0 to 1.')

    manager.setVar(AcDbSystemVariables.ROLLOVERTIPS, oldRolloverTips, db)
  })

  it('registers SELECTIONEFFECT and SELECTIONEFFECTCOLOR with AutoCAD defaults and ranges', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()
    const oldSelectionEffect = manager.getVar(
      AcDbSystemVariables.SELECTIONEFFECT,
      db
    ) as number
    const oldSelectionEffectColor = manager.getVar(
      AcDbSystemVariables.SELECTIONEFFECTCOLOR,
      db
    ) as number

    expect(manager.getVar(AcDbSystemVariables.SELECTIONEFFECT, db)).toBe(1)
    expect(
      manager.getDescriptor(AcDbSystemVariables.SELECTIONEFFECT)?.isDbVar
    ).toBe(false)
    expect(manager.getVar(AcDbSystemVariables.SELECTIONEFFECTCOLOR, db)).toBe(0)
    expect(
      manager.getDescriptor(AcDbSystemVariables.SELECTIONEFFECTCOLOR)?.isDbVar
    ).toBe(false)

    manager.setVar(AcDbSystemVariables.SELECTIONEFFECT, 0, db)
    expect(manager.getVar(AcDbSystemVariables.SELECTIONEFFECT, db)).toBe(0)
    manager.setVar(AcDbSystemVariables.SELECTIONEFFECT, 1, db)
    expect(manager.getVar(AcDbSystemVariables.SELECTIONEFFECT, db)).toBe(1)
    expect(() =>
      manager.setVar(AcDbSystemVariables.SELECTIONEFFECT, 2, db)
    ).toThrow('Invalid SELECTIONEFFECT value! Valid range is 0 to 1.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.SELECTIONEFFECT, -1, db)
    ).toThrow('Invalid SELECTIONEFFECT value! Valid range is 0 to 1.')

    manager.setVar(AcDbSystemVariables.SELECTIONEFFECTCOLOR, 164, db)
    expect(manager.getVar(AcDbSystemVariables.SELECTIONEFFECTCOLOR, db)).toBe(
      164
    )
    manager.setVar(AcDbSystemVariables.SELECTIONEFFECTCOLOR, 255, db)
    expect(manager.getVar(AcDbSystemVariables.SELECTIONEFFECTCOLOR, db)).toBe(
      255
    )
    manager.setVar(AcDbSystemVariables.SELECTIONEFFECTCOLOR, 0, db)
    expect(manager.getVar(AcDbSystemVariables.SELECTIONEFFECTCOLOR, db)).toBe(0)
    expect(() =>
      manager.setVar(AcDbSystemVariables.SELECTIONEFFECTCOLOR, 256, db)
    ).toThrow('Invalid SELECTIONEFFECTCOLOR value! Valid range is 0 to 255.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.SELECTIONEFFECTCOLOR, -1, db)
    ).toThrow('Invalid SELECTIONEFFECTCOLOR value! Valid range is 0 to 255.')

    manager.setVar(AcDbSystemVariables.SELECTIONEFFECT, oldSelectionEffect, db)
    manager.setVar(
      AcDbSystemVariables.SELECTIONEFFECTCOLOR,
      oldSelectionEffectColor,
      db
    )
  })

  it('registers fillet/chamfer system variables with AutoCAD defaults and ranges', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()
    const oldTrimmode = manager.getVar(AcDbSystemVariables.TRIMMODE, db) as number
    const oldChammode = manager.getVar(AcDbSystemVariables.CHAMMODE, db) as number
    const oldFilletPolyArc = manager.getVar(
      AcDbSystemVariables.FILLETPOLYARC,
      db
    ) as number
    const oldCommandPreview = manager.getVar(
      AcDbSystemVariables.COMMANDPREVIEW,
      db
    ) as number
    const oldProjmode = manager.getVar(AcDbSystemVariables.PROJMODE, db) as number

    expect(db.filletrad).toBe(0)
    expect(db.northdirection).toBe(0)
    expect(db.chamfera).toBe(0)
    expect(db.chamferb).toBe(0)
    expect(db.chamferc).toBe(0)
    expect(db.chamferd).toBe(0)
    expect(manager.getVar(AcDbSystemVariables.TRIMMODE, db)).toBe(1)
    expect(manager.getVar(AcDbSystemVariables.CHAMMODE, db)).toBe(0)
    expect(manager.getVar(AcDbSystemVariables.FILLETPOLYARC, db)).toBe(1)
    expect(manager.getVar(AcDbSystemVariables.COMMANDPREVIEW, db)).toBe(1)
    expect(manager.getVar(AcDbSystemVariables.PROJMODE, db)).toBe(1)

    manager.setVar(AcDbSystemVariables.FILLETRAD, 2.5, db)
    expect(db.filletrad).toBe(2.5)
    manager.setVar(AcDbSystemVariables.NORTHDIRECTION, Math.PI / 4, db)
    expect(db.northdirection).toBe(Math.PI / 4)
    expect(manager.getVar(AcDbSystemVariables.NORTHDIRECTION, db)).toBe(
      Math.PI / 4
    )
    manager.setVar(AcDbSystemVariables.NORTHDIRECTION, '1.5708', db)
    expect(db.northdirection).toBe(1.5708)
    manager.setVar(AcDbSystemVariables.CHAMFERA, 1, db)
    manager.setVar(AcDbSystemVariables.CHAMFERB, 2, db)
    manager.setVar(AcDbSystemVariables.CHAMFERC, 3, db)
    manager.setVar(AcDbSystemVariables.CHAMFERD, 45, db)
    expect(db.chamfera).toBe(1)
    expect(db.chamferb).toBe(2)
    expect(db.chamferc).toBe(3)
    expect(db.chamferd).toBe(45)

    manager.setVar(AcDbSystemVariables.TRIMMODE, 0, db)
    expect(manager.getVar(AcDbSystemVariables.TRIMMODE, db)).toBe(0)
    manager.setVar(AcDbSystemVariables.CHAMMODE, 1, db)
    expect(manager.getVar(AcDbSystemVariables.CHAMMODE, db)).toBe(1)
    manager.setVar(AcDbSystemVariables.FILLETPOLYARC, 0, db)
    expect(manager.getVar(AcDbSystemVariables.FILLETPOLYARC, db)).toBe(0)
    manager.setVar(AcDbSystemVariables.PROJMODE, 2, db)
    expect(manager.getVar(AcDbSystemVariables.PROJMODE, db)).toBe(2)

    expect(() => manager.setVar(AcDbSystemVariables.TRIMMODE, 2, db)).toThrow(
      'Invalid TRIMMODE value! Valid range is 0 to 1.'
    )
    expect(() => manager.setVar(AcDbSystemVariables.CHAMMODE, -1, db)).toThrow(
      'Invalid CHAMMODE value! Valid range is 0 to 1.'
    )
    expect(() =>
      manager.setVar(AcDbSystemVariables.FILLETPOLYARC, 3, db)
    ).toThrow('Invalid FILLETPOLYARC value! Valid range is 0 to 1.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.COMMANDPREVIEW, 2, db)
    ).toThrow('Invalid COMMANDPREVIEW value! Valid range is 0 to 1.')
    expect(() => manager.setVar(AcDbSystemVariables.PROJMODE, 3, db)).toThrow(
      'Invalid PROJMODE value! Valid range is 0 to 2.'
    )

    manager.setVar(AcDbSystemVariables.FILLETRAD, 0, db)
    manager.setVar(AcDbSystemVariables.NORTHDIRECTION, 0, db)
    manager.setVar(AcDbSystemVariables.CHAMFERA, 0, db)
    manager.setVar(AcDbSystemVariables.CHAMFERB, 0, db)
    manager.setVar(AcDbSystemVariables.CHAMFERC, 0, db)
    manager.setVar(AcDbSystemVariables.CHAMFERD, 0, db)
    manager.setVar(AcDbSystemVariables.TRIMMODE, oldTrimmode, db)
    manager.setVar(AcDbSystemVariables.CHAMMODE, oldChammode, db)
    manager.setVar(AcDbSystemVariables.FILLETPOLYARC, oldFilletPolyArc, db)
    manager.setVar(AcDbSystemVariables.COMMANDPREVIEW, oldCommandPreview, db)
    manager.setVar(AcDbSystemVariables.PROJMODE, oldProjmode, db)
  })

  it('registers UCS system variables with AutoCAD defaults and ranges', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()
    const oldAxisAng = manager.getVar(
      AcDbSystemVariables.UCSAXISANG,
      db
    ) as number
    const oldSelectMode = manager.getVar(
      AcDbSystemVariables.UCSSELECTMODE,
      db
    ) as number
    const oldView = manager.getVar(AcDbSystemVariables.UCSVIEW, db) as number

    expect(db.ucsbase).toBe('')
    expect(manager.getVar(AcDbSystemVariables.UCSFOLLOW, db)).toBe(0)
    expect(manager.getVar(AcDbSystemVariables.UCSICON, db)).toBe(3)
    expect(manager.getVar(AcDbSystemVariables.UCSVP, db)).toBe(1)
    expect(db.ucsname).toBe('')
    expect(db.ucsorg.equals({ x: 0, y: 0, z: 0 })).toBe(true)
    expect(db.ucsxdir.equals({ x: 1, y: 0, z: 0 })).toBe(true)
    expect(db.ucsydir.equals({ x: 0, y: 1, z: 0 })).toBe(true)
    expect(db.worlducs).toBe(1)
    expect(manager.getVar(AcDbSystemVariables.UCSAXISANG, db)).toBe(90)
    expect(manager.getVar(AcDbSystemVariables.UCSSELECTMODE, db)).toBe(1)
    expect(manager.getVar(AcDbSystemVariables.UCSVIEW, db)).toBe(1)
    expect(manager.getDescriptor(AcDbSystemVariables.UCSAXISANG)?.isDbVar).toBe(
      false
    )
    expect(manager.getDescriptor(AcDbSystemVariables.UCSBASE)?.isDbVar).toBe(
      true
    )
    expect(manager.getDescriptor(AcDbSystemVariables.UCSFOLLOW)?.isDbVar).toBe(
      false
    )
    expect(manager.getDescriptor(AcDbSystemVariables.UCSICON)?.isDbVar).toBe(
      false
    )
    expect(manager.getDescriptor(AcDbSystemVariables.UCSVP)?.isDbVar).toBe(
      false
    )
    expect(manager.getDescriptor(AcDbSystemVariables.UCSNAME)?.readOnly).toBe(
      true
    )
    expect(manager.getDescriptor(AcDbSystemVariables.UCSORG)?.readOnly).toBe(
      true
    )
    expect(
      manager.getDescriptor(AcDbSystemVariables.UCSSELECTMODE)?.isDbVar
    ).toBe(false)
    expect(manager.getDescriptor(AcDbSystemVariables.UCSVIEW)?.isDbVar).toBe(
      false
    )
    expect(manager.getDescriptor(AcDbSystemVariables.UCSXDIR)?.readOnly).toBe(
      true
    )
    expect(manager.getDescriptor(AcDbSystemVariables.UCSYDIR)?.readOnly).toBe(
      true
    )
    expect(manager.getDescriptor(AcDbSystemVariables.WORLDUCS)?.readOnly).toBe(
      true
    )

    manager.setVar(AcDbSystemVariables.UCSAXISANG, 22.5, db)
    expect(manager.getVar(AcDbSystemVariables.UCSAXISANG, db)).toBe(22.5)
    manager.setVar(AcDbSystemVariables.UCSBASE, 'MyUCS', db)
    expect(db.ucsbase).toBe('MyUCS')
    manager.setVar(AcDbSystemVariables.UCSFOLLOW, 1, db)
    expect(db.ensureActiveVport().ucsFollowMode).toBe(true)
    expect(manager.getVar(AcDbSystemVariables.UCSFOLLOW, db)).toBe(1)
    manager.setVar(AcDbSystemVariables.UCSICON, 1, db)
    expect(db.ensureActiveVport().getUcsIconSysVar()).toBe(1)
    expect(manager.getVar(AcDbSystemVariables.UCSICON, db)).toBe(1)
    manager.setVar(AcDbSystemVariables.UCSVP, 0, db)
    expect(db.ensureActiveVport().ucsSavedWithViewport).toBe(false)
    expect(manager.getVar(AcDbSystemVariables.UCSVP, db)).toBe(0)
    manager.setVar(AcDbSystemVariables.UCSVP, 1, db)
    expect(db.ensureActiveVport().ucsSavedWithViewport).toBe(true)
    expect(manager.getVar(AcDbSystemVariables.UCSVP, db)).toBe(1)
    manager.setVar(AcDbSystemVariables.UCSSELECTMODE, 0, db)
    expect(manager.getVar(AcDbSystemVariables.UCSSELECTMODE, db)).toBe(0)
    manager.setVar(AcDbSystemVariables.UCSVIEW, 0, db)
    expect(manager.getVar(AcDbSystemVariables.UCSVIEW, db)).toBe(0)

    db.ucsname = 'Named'
    db.ucsorg = { x: 10, y: 20, z: 30 }
    db.ucsxdir = { x: 0, y: 1, z: 0 }
    db.ucsydir = { x: -1, y: 0, z: 0 }
    // WORLDUCS tracks UCSORG/UCSXDIR/UCSYDIR (not set via SETVAR).
    expect(manager.getVar(AcDbSystemVariables.UCSNAME, db)).toBe('Named')
    expect(
      (manager.getVar(AcDbSystemVariables.UCSORG, db) as { x: number }).x
    ).toBe(10)
    expect(manager.getVar(AcDbSystemVariables.WORLDUCS, db)).toBe(0)

    expect(() =>
      manager.setVar(AcDbSystemVariables.UCSAXISANG, 60, db)
    ).toThrow(
      'Invalid UCSAXISANG value! Valid values are 5, 10, 15, 18, 22.5, 30, 45, 90, 180.'
    )
    expect(() => manager.setVar(AcDbSystemVariables.UCSFOLLOW, 2, db)).toThrow(
      'Invalid UCSFOLLOW value! Valid range is 0 to 1.'
    )
    expect(() => manager.setVar(AcDbSystemVariables.UCSICON, 4, db)).toThrow(
      'Invalid UCSICON value! Valid range is 0 to 3.'
    )
    expect(() => manager.setVar(AcDbSystemVariables.UCSVP, 2, db)).toThrow(
      'Invalid UCSVP value! Valid range is 0 to 1.'
    )
    expect(() =>
      manager.setVar(AcDbSystemVariables.UCSSELECTMODE, 2, db)
    ).toThrow('Invalid UCSSELECTMODE value! Valid range is 0 to 1.')
    expect(() => manager.setVar(AcDbSystemVariables.UCSVIEW, -1, db)).toThrow(
      'Invalid UCSVIEW value! Valid range is 0 to 1.'
    )
    expect(() =>
      manager.setVar(AcDbSystemVariables.UCSNAME, 'Nope', db)
    ).toThrow('System variable ucsname is read-only!')
    expect(() =>
      manager.setVar(AcDbSystemVariables.UCSORG, { x: 1, y: 2, z: 3 }, db)
    ).toThrow('System variable ucsorg is read-only!')
    expect(() => manager.setVar(AcDbSystemVariables.WORLDUCS, 0, db)).toThrow(
      'System variable worlducs is read-only!'
    )

    manager.setVar(AcDbSystemVariables.UCSAXISANG, oldAxisAng, db)
    manager.setVar(AcDbSystemVariables.UCSBASE, '', db)
    manager.setVar(AcDbSystemVariables.UCSFOLLOW, 0, db)
    manager.setVar(AcDbSystemVariables.UCSICON, 3, db)
    manager.setVar(AcDbSystemVariables.UCSVP, 1, db)
    manager.setVar(AcDbSystemVariables.UCSSELECTMODE, oldSelectMode, db)
    manager.setVar(AcDbSystemVariables.UCSVIEW, oldView, db)
    db.ucsname = ''
    db.ucsorg = { x: 0, y: 0, z: 0 }
    db.ucsxdir = { x: 1, y: 0, z: 0 }
    db.ucsydir = { x: 0, y: 1, z: 0 }
    db.worlducs = 1
  })

  it('rejects out-of-range hatch preview and origin mode system variables', () => {
    const db = new AcDbDatabase()
    const manager = AcDbSysVarManager.instance()

    expect(() =>
      manager.setVar(AcDbSystemVariables.HPISLANDDETECTIONMODE, 2, db)
    ).toThrow('Invalid HPISLANDDETECTIONMODE value! Valid range is 0 to 1.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.HPORIGINMODE, 6, db)
    ).toThrow('Invalid HPORIGINMODE value! Valid range is 0 to 5.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.HPQUICKPREVIEW, 2, db)
    ).toThrow('Invalid HPQUICKPREVIEW value! Valid range is 0 to 1.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.HPQUICKPREVTIMEOUT, 0, db)
    ).toThrow('Invalid HPQUICKPREVTIMEOUT value! Valid range is 1 to 300.')
    expect(() =>
      manager.setVar(AcDbSystemVariables.HPQUICKPREVTIMEOUT, 301, db)
    ).toThrow('Invalid HPQUICKPREVTIMEOUT value! Valid range is 1 to 300.')

    manager.setVar(AcDbSystemVariables.HPISLANDDETECTIONMODE, 0, db)
    manager.setVar(AcDbSystemVariables.HPORIGINMODE, 5, db)
    manager.setVar(AcDbSystemVariables.HPQUICKPREVIEW, 0, db)
    manager.setVar(AcDbSystemVariables.HPQUICKPREVTIMEOUT, 300, db)
    expect(manager.getVar(AcDbSystemVariables.HPISLANDDETECTIONMODE, db)).toBe(
      0
    )
    expect(manager.getVar(AcDbSystemVariables.HPORIGINMODE, db)).toBe(5)
    expect(manager.getVar(AcDbSystemVariables.HPQUICKPREVIEW, db)).toBe(0)
    expect(manager.getVar(AcDbSystemVariables.HPQUICKPREVTIMEOUT, db)).toBe(300)

    manager.setVar(AcDbSystemVariables.HPISLANDDETECTIONMODE, 1, db)
    manager.setVar(AcDbSystemVariables.HPORIGINMODE, 0, db)
    manager.setVar(AcDbSystemVariables.HPQUICKPREVIEW, 1, db)
    manager.setVar(AcDbSystemVariables.HPQUICKPREVTIMEOUT, 2, db)
  })
})
