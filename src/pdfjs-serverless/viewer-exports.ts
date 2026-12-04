/**
 * PDF.js' viewer layers and the helpers that only feed them. The layers build a
 * page's DOM, which serverless runtimes lack, so the serverless build leaves
 * them out. Generic DOM utilities like `stopEvent` stay, as they cost next to
 * nothing.
 */
export const viewerExports = [
  'AnnotationEditorLayer',
  'AnnotationEditorUIManager',
  'AnnotationLayer',
  'ColorPicker',
  'DOMSVGFactory',
  'DrawLayer',
  'SignatureExtractor',
  'TextLayer',
  'TextLayerImages',
  'TouchManager',
  'XfaLayer',
  'renderRichText',
  'setLayerDimensions',
] as const

export type ViewerExport = (typeof viewerExports)[number]
