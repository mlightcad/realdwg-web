import { acdbHostApplicationServices } from '../src/base'
import {
  AcDbBlockTableRecord,
  AcDbDatabase,
  AcDbFileType
} from '../src/database'
import { AcDbBlockReference } from '../src/entity'
import {
  acdbGetBlockReferenceSpatialFilter,
  acdbImportDynBlockMetadata
} from '../src/misc'
import {
  AcDbDictionary,
  AcDbSpatialFilter,
  AcDbUnknownObject
} from '../src/object'

const createDb = () => {
  const db = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = db
  return db
}

/** Names of the root dictionaries with the handles a new database gives them. */
const rootHandles = Object.entries(new AcDbDatabase().objects).map(
  ([name, dict]) => [name, dict.objectId] as const
)
const handleOf = (name: string) => rootHandles.find(([key]) => key === name)![1]

/** Every object of the database that the handle registry should know. */
const expectOwnHandles = (db: AcDbDatabase) => {
  const containers = [...Object.values(db.tables), ...Object.values(db.objects)]
  for (const container of containers) {
    expect(db.getObjectById(container.objectId)).toBe(container)
    for (const child of container.newIterator()) {
      expect(db.getObjectById(child.objectId)).toBe(child)
    }
  }
}

describe('dictionary with the handle of a root dictionary, DWG import', () => {
  const createInsert = (db: AcDbDatabase) => {
    db.createDefaultData()
    const block = new AcDbBlockTableRecord()
    block.name = 'PLAN'
    db.tables.blockTable.add(block)
    const insert = new AcDbBlockReference('PLAN')
    insert.objectId = 'F0'
    db.tables.blockTable.modelSpace.appendEntity(insert)
    const filter = new AcDbSpatialFilter()
    filter.objectId = 'F3'
    db.objects.spatialFilter.setAt('F3', filter)
    return { insert, filter }
  }

  const importClip = (
    db: AcDbDatabase,
    insert: AcDbBlockReference,
    dict: string,
    list: string
  ) => {
    insert.extensionDictionary = dict
    acdbImportDynBlockMetadata(db, {
      dictionaries: [
        {
          handle: dict,
          ownerHandle: 'F0',
          entries: [{ name: 'ACAD_FILTER', handle: list }]
        },
        {
          handle: list,
          ownerHandle: dict,
          entries: [{ name: 'SPATIAL', handle: 'F3' }]
        },
        { handle: 'BB', ownerHandle: '0', entries: [] }
      ]
    })
  }

  it.each(rootHandles)('keeps the clip next to %s (%s)', (name, handle) => {
    for (const [dict, list] of [
      [handle, 'F2'],
      ['F1', handle]
    ]) {
      const db = createDb()
      const { insert, filter } = createInsert(db)
      const root = db.objects[name as keyof typeof db.objects]
      const entries = [...root.entries()]

      importClip(db, insert, dict, list)

      expect(acdbGetBlockReferenceSpatialFilter(insert)).toBe(filter)
      expect(db.getObjectById(handle)).not.toBe(root)
      expect(root.objectId).not.toBe(handle)
      if (name !== 'spatialFilter') {
        expect([...root.entries()]).toEqual(entries)
        for (const [, entry] of entries) {
          expect(entry.ownerId).toBe(root.objectId)
        }
      }
      expectOwnHandles(db)
    }
  })

  it.each([undefined, '0'])(
    'still skips the named object dictionary with the owner %s',
    ownerHandle => {
      const db = createDb()
      db.createDefaultData()
      const { layout, group, dictionary } = db.objects
      const model = layout.getAt('Model')!
      const layoutHandle = layout.objectId
      const groupHandle = group.objectId
      const count = dictionary.numEntries

      acdbImportDynBlockMetadata(db, {
        dictionaries: [
          // The child is listed before its owner. Its entry has a name that was
          // decoded with the wrong code page.
          {
            handle: layoutHandle,
            ownerHandle: groupHandle,
            entries: [{ name: '潍敤l', handle: model.objectId }]
          },
          {
            handle: groupHandle,
            ownerHandle,
            entries: [{ name: 'ACAD_LAYOUT', handle: layoutHandle }]
          }
        ]
      })

      expect(db.getObjectById(layoutHandle)).toBe(layout)
      expect(db.getObjectById(groupHandle)).toBe(group)
      expect([...layout.entries()].map(([key]) => key)).toEqual([
        'Model',
        'Layout1'
      ])
      expect(group.numEntries).toBe(0)
      expect(dictionary.numEntries).toBe(count)
    }
  )

  it('still skips children of a named object dictionary with another handle', () => {
    const db = createDb()
    db.createDefaultData()
    const { layout } = db.objects
    const handle = layout.objectId

    acdbImportDynBlockMetadata(db, {
      dictionaries: [
        { handle: 'BB', ownerHandle: '0', entries: [] },
        {
          handle,
          ownerHandle: 'bb',
          entries: [{ name: '潍敤l', handle: layout.getAt('Model')!.objectId }]
        }
      ]
    })

    expect(db.getObjectById(handle)).toBe(layout)
    expect(layout.numEntries).toBe(2)
  })

  it('does not move a root dictionary onto a dictionary that follows', () => {
    const db = createDb()
    const { insert } = createInsert(db)
    // The next handles the database would generate.
    const children = ['F4', 'F5', 'F6']

    acdbImportDynBlockMetadata(db, {
      dictionaries: [
        { handle: handleOf('scale'), ownerHandle: 'F0', entries: [] },
        { handle: 'BB', ownerHandle: '0', entries: [] },
        ...children.map(handle => ({
          handle,
          ownerHandle: 'BB',
          entries: [{ name: 'INSERT', handle: insert.objectId }]
        }))
      ]
    })

    for (const handle of children) {
      const dict = db.getObjectById(handle) as AcDbDictionary
      expect(dict).not.toBe(db.objects.scale)
      expect(dict.getAt('INSERT')).toBe(insert)
    }
  })
})

describe('dictionary with the handle of a root dictionary, DXF import', () => {
  type Pair = [number, string | number]

  const dictionary = (
    handle: string,
    owner: string,
    entries: Record<string, string>
  ): Pair[] => [
    [0, 'DICTIONARY'],
    [5, handle],
    [330, owner],
    [100, 'AcDbDictionary'],
    ...Object.entries(entries).flatMap(([name, id]): Pair[] => [
      [3, name],
      [350, id]
    ])
  ]

  /** A drawing with a clipped INSERT, `dict` is its extension dictionary. */
  const clippedInsert = (dict: string, list: string, others: Pair[] = []) => {
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]
    const pairs: Pair[] = [
      [0, 'SECTION'],
      [2, 'HEADER'],
      [9, '$ACADVER'],
      [1, 'AC1024'],
      [0, 'ENDSEC'],
      [0, 'SECTION'],
      [2, 'BLOCKS'],
      [0, 'BLOCK'],
      [5, 'E1'],
      [8, '0'],
      [2, 'PLAN'],
      [0, 'ENDBLK'],
      [5, 'E2'],
      [0, 'ENDSEC'],
      [0, 'SECTION'],
      [2, 'ENTITIES'],
      [0, 'INSERT'],
      [5, 'F0'],
      [102, '{ACAD_XDICTIONARY'],
      [360, dict],
      [102, '}'],
      [100, 'AcDbEntity'],
      [8, '0'],
      [100, 'AcDbBlockReference'],
      [2, 'PLAN'],
      [10, 0],
      [20, 0],
      [0, 'ENDSEC'],
      [0, 'SECTION'],
      [2, 'OBJECTS'],
      ...dictionary('BB', '0', { ACAD_GROUP: 'BC', ACAD_PLOTSTYLENAME: 'BD' }),
      ...dictionary('BC', 'BB', {}),
      ...dictionary(dict, 'F0', { ACAD_FILTER: list }),
      ...dictionary(list, dict, { SPATIAL: 'F3' }),
      [0, 'SPATIAL_FILTER'],
      [5, 'F3'],
      [330, list],
      [100, 'AcDbFilter'],
      [100, 'AcDbSpatialFilter'],
      [70, 2],
      [10, 2],
      [20, 2],
      [10, 18],
      [20, 12],
      [71, 1],
      [72, 0],
      [73, 0],
      ...[...identity, ...identity].map((value): Pair => [40, value]),
      ...others,
      [0, 'ENDSEC'],
      [0, 'EOF']
    ]
    return pairs.map(([code, value]) => `${code}\n${value}\n`).join('')
  }

  const read = async (dxf: string) => {
    const db = createDb()
    await db.read(
      new TextEncoder().encode(dxf).buffer as ArrayBuffer,
      { readOnly: true },
      AcDbFileType.DXF
    )
    return db
  }

  const insertOf = (db: AcDbDatabase) =>
    [...db.tables.blockTable.modelSpace.newIterator()].find(
      entity => entity instanceof AcDbBlockReference
    ) as AcDbBlockReference

  const writtenHandles = (dxf: string) => {
    const lines = dxf.split(/\r?\n/)
    return lines.filter((_, i) => i % 2 === 1 && lines[i - 1].trim() === '5')
  }

  const tableHandles = Object.entries(new AcDbDatabase().tables).map(
    ([name, table]) => [name, table.objectId] as const
  )

  it.each([...rootHandles, ...tableHandles])(
    'keeps the clip next to %s (%s)',
    async (name, handle) => {
      for (const [dict, list] of [
        [handle, 'F2'],
        ['F1', handle]
      ]) {
        const db = await read(clippedInsert(dict, list))
        expect(acdbGetBlockReferenceSpatialFilter(insertOf(db))?.objectId).toBe(
          'F3'
        )
        const root = db.objects[name as keyof typeof db.objects]
        expect(root?.getAt('ACAD_FILTER')).toBeUndefined()
        expect(root?.getAt('SPATIAL')).toBeUndefined()
        expectOwnHandles(db)

        const out = db.dxfOut() as string
        const handles = writtenHandles(out)
        expect(new Set(handles).size).toBe(handles.length)
        const again = await read(out)
        expect(
          acdbGetBlockReferenceSpatialFilter(insertOf(again))
        ).toBeDefined()
      }
    }
  )

  it.each(['ACDBPLACEHOLDER', 'ACDBASSOCNETWORK'])(
    'gives %s its handle and moves the default object',
    async type => {
      for (const [, handle] of [...rootHandles, ...tableHandles]) {
        const object: Pair[] = [
          [0, type],
          [5, handle],
          [330, 'F0']
        ]
        const db = await read(clippedInsert('F1', 'F2', object))
        expect(db.getObjectById(handle)?.ownerId).toBe('F0')
        expectOwnHandles(db)

        const handles = writtenHandles(db.dxfOut() as string)
        expect(new Set(handles).size).toBe(handles.length)
      }
    }
  )

  it('keeps ACAD_PLOTSTYLENAME apart from the root dictionary E', async () => {
    const handle = handleOf('layerFilter')
    expect(handle).toBe('E') // as in the drawings of AutoCAD
    const plotStyles: Pair[] = [
      [0, 'ACDBDICTIONARYWDFLT'],
      [5, handle],
      [330, 'BB'],
      [100, 'AcDbDictionary'],
      [3, 'Normal'],
      [350, 'BE'],
      [100, 'AcDbDictionaryWithDefault'],
      [340, 'BE'],
      [0, 'ACDBPLACEHOLDER'],
      [5, 'BE'],
      [330, handle]
    ]
    const db = await read(
      clippedInsert('F1', 'F2', plotStyles).replace('350\nBD\n', '350\nE\n')
    )

    expect(db.objects.layerFilter.numEntries).toBe(0)
    const dict = db.objects.dictionary.getAt('ACAD_PLOTSTYLENAME')
    expect(dict).toBe(db.getObjectById(handle))
    expect((dict as AcDbDictionary).defaultId).toBe('BE')
    expect((dict as AcDbDictionary).getAt('Normal')).toBeInstanceOf(
      AcDbUnknownObject
    )
    expect(db.dxfOut()).toMatch(
      /ACDBDICTIONARYWDFLT\r?\n\s*5\r?\nE\r?\n[^]*?AcDbDictionaryWithDefault\r?\n\s*340\r?\nBE\r?\n/
    )
  })

  it('still reads the named object dictionary into the root one', async () => {
    const db = await read(clippedInsert('F1', 'F2'))
    const { dictionary: root, group } = db.objects
    expect(root.objectId).toBe('BB')
    expect(group.objectId).toBe('BC')
    expect(root.getAt('ACAD_GROUP')).toBe(group)
    expect(db.getObjectById('BB')).toBe(root)
    expect(db.getObjectById('BC')).toBe(group)
  })
})
