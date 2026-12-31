import {
  AcDbAnnotScaleObjectContextData,
  AcDbBlkRefObjectContextData,
  acdbDecodeMLeaderStyleRawColor,
  AcDbDictionaryVar,
  AcDbDimensionObjectContextData,
  AcDbGroup,
  AcDbHatchScaleContextData,
  AcDbLayerFilter,
  AcDbLayerIndex,
  AcDbLeaderObjectContextData,
  AcDbMLeaderObjectContextData,
  AcDbMLeaderStyle,
  AcDbMTextAttributeObjectContextData,
  AcDbMTextObjectContextData,
  AcDbObject,
  AcDbResultBuffer,
  AcDbScale,
  AcDbSpatialFilter,
  AcDbTextObjectContextData,
  AcDbXrecord,
  AcGePoint2d,
  AcGePoint3d,
  AcGeVector3d,
  matrixFrom4x3RowMajor
} from '@mlightcad/data-model'
import type {
  DwgAlDimObjectContextDataObject,
  DwgAnnotScaleObjectContextDataObject,
  DwgBlkRefObjectContextDataObject,
  DwgCommonObject,
  DwgDictionaryVarObject,
  DwgDimensionObjectContextDataObject,
  DwgFcfObjectContextDataObject,
  DwgGroupObject,
  DwgLayerFilterObject,
  DwgLayerIndexObject,
  DwgMLeaderStyleObject,
  DwgMTextObjectContextDataObject,
  DwgScaleObject,
  DwgSpatialFilterObject,
  DwgTextObjectContextDataObject,
  DwgXRecordObject
} from '@mlightcad/libredwg-web'

/** LibreDWG DICTIONARYVAR object exported by libredwg-web 0.10.5. */
export type LibreDwgDictionaryVarObject = DwgDictionaryVarObject & {
  /** Older LibreDWG field name, kept for compatibility. */
  strvalue?: string
}

/**
 * Dimension context. Only ALDIM contexts (typed as
 * {@link DwgAlDimObjectContextDataObject}) are exported by libredwg-web so far;
 * the other dimension kinds share the base fields but lack the dim line point.
 */
export type LibreDwgDimensionObjectContextDataObject =
  DwgDimensionObjectContextDataObject &
    Partial<Pick<DwgAlDimObjectContextDataObject, 'dimensionLinePoint'>>

/** Hatch contexts are not exported by libredwg-web yet. */
export interface LibreDwgHatchScaleContextDataObject
  extends DwgAnnotScaleObjectContextDataObject {
  patternScale?: number
  scale?: number
}

/** MLEADER contexts are not exported by libredwg-web yet. */
export interface LibreDwgMLeaderObjectContextDataObject
  extends DwgAnnotScaleObjectContextDataObject {
  contentScale?: number
  textHeight?: number
  arrowheadSize?: number
  arrowSize?: number
  textAnchor?: { x: number; y: number; z?: number }
  landingPoint?: { x: number; y: number; z?: number }
}

/**
 * Converts libredwg object records to AcDbObject instances.
 */
export class AcDbObjectConverter {
  /**
   * Converts a DWG MLEADERSTYLE object to an AcDbMLeaderStyle.
   */
  convertMLeaderStyle(style: DwgMLeaderStyleObject) {
    const dbObject = new AcDbMLeaderStyle()
    dbObject.unknown1 = style.unknown1
    if (style.contentType != null) dbObject.contentType = style.contentType
    if (style.drawMLeaderOrderType != null) {
      dbObject.drawMLeaderOrderType = style.drawMLeaderOrderType
    }
    if (style.drawLeaderOrderType != null) {
      dbObject.drawLeaderOrderType = style.drawLeaderOrderType
    }
    if (style.maxLeaderSegmentPoints != null) {
      dbObject.maxLeaderSegmentPoints = style.maxLeaderSegmentPoints
    }
    if (style.firstSegmentAngleConstraint != null) {
      dbObject.firstSegmentAngleConstraint = style.firstSegmentAngleConstraint
    }
    if (style.secondSegmentAngleConstraint != null) {
      dbObject.secondSegmentAngleConstraint = style.secondSegmentAngleConstraint
    }
    if (style.leaderLineType != null) {
      dbObject.leaderLineType = style.leaderLineType
    }
    if (style.leaderLineColor != null) {
      dbObject.leaderLineColor = acdbDecodeMLeaderStyleRawColor(
        style.leaderLineColor
      )
    }
    dbObject.leaderLineTypeId = style.leaderLineTypeId
    if (style.leaderLineWeight != null) {
      dbObject.leaderLineWeight = style.leaderLineWeight
    }
    if (style.landingEnabled != null) {
      dbObject.landingEnabled = style.landingEnabled
    }
    if (style.landingGap != null) dbObject.landingGap = style.landingGap
    if (style.doglegEnabled != null)
      dbObject.doglegEnabled = style.doglegEnabled
    if (style.doglegLength != null) dbObject.doglegLength = style.doglegLength
    if (style.description != null) dbObject.description = style.description
    dbObject.arrowheadId = style.arrowheadId
    if (style.arrowheadSize != null)
      dbObject.arrowheadSize = style.arrowheadSize
    if (style.defaultMTextContents != null) {
      dbObject.defaultMTextContents = style.defaultMTextContents
    }
    dbObject.textStyleId = style.textStyleId
    if (style.textLeftAttachmentType != null) {
      dbObject.textLeftAttachmentType = style.textLeftAttachmentType
    }
    if (style.textAngleType != null)
      dbObject.textAngleType = style.textAngleType
    if (style.textAlignmentType != null) {
      dbObject.textAlignmentType = style.textAlignmentType
    }
    if (style.textRightAttachmentType != null) {
      dbObject.textRightAttachmentType = style.textRightAttachmentType
    }
    if (style.textColor != null) {
      dbObject.textColor = acdbDecodeMLeaderStyleRawColor(style.textColor)
    }
    if (style.textHeight != null) dbObject.textHeight = style.textHeight
    if (style.textFrameEnabled != null) {
      dbObject.textFrameEnabled = style.textFrameEnabled
    }
    if (style.textAlignAlwaysLeft != null) {
      dbObject.textAlignAlwaysLeft = style.textAlignAlwaysLeft
    }
    if (style.alignSpace != null) dbObject.alignSpace = style.alignSpace
    dbObject.blockContentId = style.blockContentId
    if (style.blockContentColor != null) {
      dbObject.blockContentColor = acdbDecodeMLeaderStyleRawColor(
        style.blockContentColor
      )
    }
    if (style.blockContentScale) {
      dbObject.blockContentScale = {
        x: style.blockContentScale.x,
        y: style.blockContentScale.y,
        z: style.blockContentScale.z ?? 1
      }
    }
    if (style.blockContentScaleEnabled != null) {
      dbObject.blockContentScaleEnabled = style.blockContentScaleEnabled
    }
    if (style.blockContentRotation != null) {
      dbObject.blockContentRotation = style.blockContentRotation
    }
    if (style.blockContentRotationEnabled != null) {
      dbObject.blockContentRotationEnabled = style.blockContentRotationEnabled
    }
    if (style.blockContentConnectionType != null) {
      dbObject.blockContentConnectionType = style.blockContentConnectionType
    }
    if (style.scale != null) dbObject.scale = style.scale
    if (style.overwritePropertyValue != null) {
      dbObject.overwritePropertyValue = style.overwritePropertyValue
    }
    if (style.annotative != null) dbObject.annotative = style.annotative
    if (style.breakGapSize != null) dbObject.breakGapSize = style.breakGapSize
    if (style.textAttachmentDirection != null) {
      dbObject.textAttachmentDirection = style.textAttachmentDirection
    }
    if (style.bottomTextAttachmentDirection != null) {
      dbObject.bottomTextAttachmentDirection =
        style.bottomTextAttachmentDirection
    }
    if (style.topTextAttachmentDirection != null) {
      dbObject.topTextAttachmentDirection = style.topTextAttachmentDirection
    }
    dbObject.unknown2 = style.unknown2
    this.processCommonAttrs(style, dbObject)
    return dbObject
  }

  /**
   * Converts a DWG LAYER_FILTER object to an AcDbLayerFilter.
   *
   * @param filter - The DWG layer filter object to convert
   * @returns The converted AcDbLayerFilter instance
   */
  convertLayerFilter(filter: DwgLayerFilterObject) {
    const dbObject = new AcDbLayerFilter()
    if (filter.layerNames?.length) {
      dbObject.layerNames = filter.layerNames
    }
    this.processCommonAttrs(filter, dbObject)
    return dbObject
  }

  /**
   * Converts a DWG SPATIAL_FILTER object to an AcDbSpatialFilter.
   */
  convertSpatialFilter(filter: DwgSpatialFilterObject) {
    const dbObject = new AcDbSpatialFilter()
    const vertices = filter.vertices ?? []
    if (vertices.length) {
      dbObject.boundaryVertices = vertices.map(
        pt => new AcGePoint2d(pt.x, pt.y)
      )
    }
    if (filter.extrusionDirection) {
      dbObject.clipBoundaryNormal = new AcGePoint3d(
        filter.extrusionDirection.x,
        filter.extrusionDirection.y,
        filter.extrusionDirection.z ?? 0
      )
    }
    if (filter.origin) {
      dbObject.clipBoundaryOrigin = new AcGePoint3d(
        filter.origin.x,
        filter.origin.y,
        filter.origin.z ?? 0
      )
    }
    dbObject.clipBoundaryDisplayEnabled = !!filter.clipBoundaryVisible
    dbObject.frontClippingEnabled = !!filter.frontClippingPlaneFlag
    dbObject.frontClippingDistance = filter.frontClippingPlaneDistance ?? 0
    dbObject.backClippingEnabled = !!filter.backClippingPlaneFlag
    dbObject.backClippingDistance = filter.backClippingPlaneDistance ?? 0
    if (filter.invertBlockMatrix?.length >= 12) {
      dbObject.originalInverseBlockXform = matrixFrom4x3RowMajor(
        filter.invertBlockMatrix
      )
    }
    if (filter.matrix?.length >= 12) {
      dbObject.clipSpaceTransform = matrixFrom4x3RowMajor(filter.matrix)
    }
    this.processCommonAttrs(filter, dbObject)
    return dbObject
  }

  /**
   * Converts a DWG LAYER_INDEX object to an AcDbLayerIndex.
   *
   * @param index - The DWG layer index object to convert
   * @returns The converted AcDbLayerIndex instance
   */
  convertLayerIndex(index: DwgLayerIndexObject) {
    const dbObject = new AcDbLayerIndex()
    if (index.timeStamp != null) {
      dbObject.lastUpdatedAt = index.timeStamp
      dbObject.lastUpdatedAtU = index.timeStamp
    }
    if (index.layerNames?.length) {
      dbObject.layerNames = index.layerNames
    }
    if (index.idBufferIds?.length) {
      dbObject.idBufferIds = index.idBufferIds
    }
    if (index.idBufferEntryCounts?.length) {
      dbObject.idBufferEntryCounts = index.idBufferEntryCounts
    }
    dbObject.isUptoDate = true
    this.processCommonAttrs(index, dbObject)
    return dbObject
  }

  convertScale(scale: DwgScaleObject) {
    const dbObject = new AcDbScale()
    dbObject.classVersion = scale.flag
    dbObject.scaleName = scale.name
    dbObject.paperUnits = scale.paperUnits
    dbObject.drawingUnits = scale.drawingUnits
    dbObject.isUnitScale = scale.isUnitScale
    this.processCommonAttrs(scale, dbObject)
    return dbObject
  }

  convertDictionaryVar(dictVar: LibreDwgDictionaryVarObject) {
    const dbObject = new AcDbDictionaryVar()
    if (dictVar.schema != null) dbObject.schema = dictVar.schema
    dbObject.value = dictVar.value ?? dictVar.strvalue ?? ''
    this.processCommonAttrs(dictVar, dbObject)
    return dbObject
  }

  convertMTextObjectContextData(context: DwgMTextObjectContextDataObject) {
    const dbObject = new AcDbMTextObjectContextData()
    this.applyMTextContextFields(context, dbObject)
    this.processCommonAttrs(context, dbObject)
    return dbObject
  }

  /**
   * @param resolveBlockName - Maps a BLOCK_RECORD handle to its name, for
   *   contexts that reference the per-scale dim block by handle.
   */
  convertDimensionObjectContextData(
    context: LibreDwgDimensionObjectContextDataObject,
    resolveBlockName?: (handle: string) => string | undefined
  ) {
    const dbObject = new AcDbDimensionObjectContextData()
    this.applyAnnotScaleContextBase(context, dbObject)
    dbObject.blockName = resolveBlockName?.(context.blockHandle) ?? ''
    const def = context.textPosition
    if (def) dbObject.definitionPoint = new AcGePoint3d(def.x, def.y, 0)
    const dimLine = context.dimensionLinePoint
    if (dimLine) {
      dbObject.dimLinePoint = new AcGePoint3d(dimLine.x, dimLine.y, dimLine.z)
    }
    this.processCommonAttrs(context, dbObject)
    return dbObject
  }

  convertTextObjectContextData(context: DwgTextObjectContextDataObject) {
    const dbObject = new AcDbTextObjectContextData()
    this.applyAnnotScaleContextBase(context, dbObject)
    dbObject.horizontalMode = context.horizontalMode
    dbObject.rotation = context.rotation
    dbObject.alignmentPoint = new AcGePoint3d(
      context.alignmentPoint.x,
      context.alignmentPoint.y,
      0
    )
    dbObject.position = new AcGePoint3d(
      context.insertionPoint.x,
      context.insertionPoint.y,
      0
    )
    this.processCommonAttrs(context, dbObject)
    return dbObject
  }

  convertHatchScaleContextData(
    context: LibreDwgHatchScaleContextDataObject
  ) {
    const dbObject = new AcDbHatchScaleContextData()
    this.applyAnnotScaleContextBase(context, dbObject)
    const patternScale = context.patternScale ?? context.scale
    if (patternScale != null && patternScale > 0) {
      dbObject.patternScale = patternScale
    }
    this.processCommonAttrs(context, dbObject)
    return dbObject
  }

  convertBlkRefObjectContextData(context: DwgBlkRefObjectContextDataObject) {
    const dbObject = new AcDbBlkRefObjectContextData()
    this.applyAnnotScaleContextBase(context, dbObject)
    const pos = context.insertionPoint
    dbObject.position = new AcGePoint3d(pos.x, pos.y, pos.z)
    dbObject.rotation = context.rotation
    dbObject.scaleX = context.scaleFactor.x
    dbObject.scaleY = context.scaleFactor.y
    dbObject.scaleZ = context.scaleFactor.z
    this.processCommonAttrs(context, dbObject)
    return dbObject
  }

  convertLeaderObjectContextData(
    context: DwgAnnotScaleObjectContextDataObject
  ) {
    const dbObject = new AcDbLeaderObjectContextData()
    this.applyAnnotScaleContextBase(context, dbObject)
    this.processCommonAttrs(context, dbObject)
    return dbObject
  }

  /**
   * Annotative TOLERANCE context (`ACDB_FCFOBJECTCONTEXTDATA_CLASS`).
   *
   * Only the scale link and default flag are kept: `AcDbFcf` sizes its frame
   * from the matched annotation scale, and data-model has no typed FCF context.
   */
  convertFcfObjectContextData(context: DwgFcfObjectContextDataObject) {
    const dbObject = new AcDbAnnotScaleObjectContextData()
    this.applyAnnotScaleContextBase(context, dbObject)
    this.processCommonAttrs(context, dbObject)
    return dbObject
  }

  convertMLeaderObjectContextData(
    context: LibreDwgMLeaderObjectContextDataObject
  ) {
    const dbObject = new AcDbMLeaderObjectContextData()
    this.applyAnnotScaleContextBase(context, dbObject)
    if (context.contentScale != null && context.contentScale > 0) {
      dbObject.contentScale = context.contentScale
    }
    if (context.textHeight != null && context.textHeight > 0) {
      dbObject.textHeight = context.textHeight
    }
    const arrow = context.arrowheadSize ?? context.arrowSize
    if (arrow != null && arrow > 0) dbObject.arrowheadSize = arrow
    const anchor = context.textAnchor ?? context.landingPoint
    if (anchor) {
      dbObject.textAnchor = new AcGePoint3d(
        anchor.x,
        anchor.y,
        anchor.z ?? 0
      )
    }
    this.processCommonAttrs(context, dbObject)
    return dbObject
  }

  convertMTextAttributeObjectContextData(
    context: DwgMTextObjectContextDataObject
  ) {
    const dbObject = new AcDbMTextAttributeObjectContextData()
    this.applyMTextContextFields(context, dbObject)
    this.processCommonAttrs(context, dbObject)
    return dbObject
  }

  private applyMTextContextFields(
    context: DwgMTextObjectContextDataObject,
    dbObject: AcDbMTextObjectContextData
  ) {
    this.applyAnnotScaleContextBase(context, dbObject)
    dbObject.attachmentPoint = context.attachmentPoint
    const xAxis = context.xAxisDirection
    dbObject.direction = new AcGeVector3d(xAxis.x, xAxis.y, xAxis.z)
    const insertion = context.insertionPoint
    dbObject.insertionPoint = new AcGePoint3d(
      insertion.x,
      insertion.y,
      insertion.z
    )
    dbObject.definedWidth = context.rectWidth
    dbObject.definedHeight = context.rectHeight
    dbObject.extentsWidth = context.extentsWidth
    dbObject.extentsHeight = context.extentsHeight
    dbObject.columnType = context.columnType
  }

  convertXRecord(xrecord: DwgXRecordObject) {
    const dbObject = new AcDbXrecord()
    this.processCommonAttrs(xrecord, dbObject)
    if (xrecord.extensionDictionary) {
      dbObject.extensionDictionary = xrecord.extensionDictionary
    }
    dbObject.data = new AcDbResultBuffer(
      (xrecord.data ?? []).map(group => ({
        code: Number(group.code),
        value: group.value
      }))
    )
    return dbObject
  }

  /**
   * Converts a LibreDWG GROUP object to {@link AcDbGroup}.
   *
   * LibreDWG's `description` (from `GROUP.name`) maps to ObjectARX
   * description / DXF 300. The ACAD_GROUP dictionary key supplies the name.
   */
  convertGroup(group: DwgGroupObject) {
    const dbObject = new AcDbGroup()
    this.processCommonAttrs(group, dbObject)
    dbObject.description = group.description ?? ''
    dbObject.anonymous = !!group.unnamed
    dbObject.selectable = group.selectable !== false
    for (const handle of group.objectHandles ?? []) {
      if (handle) dbObject.append(String(handle))
    }
    return dbObject
  }

  private applyAnnotScaleContextBase(
    context: DwgAnnotScaleObjectContextDataObject,
    dbObject: {
      classVersion: number
      isDefault: boolean
      scaleId: string
    }
  ) {
    dbObject.classVersion = context.classVersion
    dbObject.isDefault = context.isDefault
    dbObject.scaleId = context.scaleHandle
  }

  private processCommonAttrs(object: DwgCommonObject, dbObject: AcDbObject) {
    dbObject.objectId = object.handle
    if (object.ownerHandle != null) {
      dbObject.ownerId = object.ownerHandle
    }
  }
}
