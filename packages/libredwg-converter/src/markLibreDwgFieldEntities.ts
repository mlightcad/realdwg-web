import type { DwgDatabase } from '@mlightcad/libredwg-web'

type RawFieldEntity = {
  extensionDictionary?: unknown
  ownerDictionaryHardId?: unknown
  ownerDictionarySoftId?: unknown
  attribs?: RawFieldEntity[]
  hasFields?: boolean
}

function normHandle(value: unknown): string {
  if (value == null || value === '' || value === 0) return ''
  return String(value).trim().toUpperCase()
}

/**
 * Sets `hasFields` on raw entities (including INSERT attributes) whose
 * extension dictionary holds `ACAD_FIELD`. The converted database does not
 * carry entity extension dictionaries, so the parsed LibreDWG database is the
 * only place the field link is still visible.
 */
export function acdbMarkLibreDwgFieldEntities(database: DwgDatabase) {
  const fieldDicts = new Set<string>()
  for (const dict of database.objects?.DICTIONARY ?? []) {
    const entries = (dict as { entries?: Record<string, unknown> }).entries
    if (entries?.ACAD_FIELD != null) fieldDicts.add(normHandle(dict.handle))
  }
  if (fieldDicts.size === 0) return

  const mark = (entities: RawFieldEntity[] | undefined) => {
    for (const ent of entities ?? []) {
      const xdict = normHandle(
        ent.extensionDictionary ??
          ent.ownerDictionaryHardId ??
          ent.ownerDictionarySoftId
      )
      if (xdict && fieldDicts.has(xdict)) {
        ent.hasFields = true
      }
      if (ent.attribs) mark(ent.attribs)
    }
  }
  mark(database.entities as RawFieldEntity[])
  for (const block of database.tables?.BLOCK_RECORD?.entries ?? []) {
    mark(block.entities as RawFieldEntity[])
  }
}
