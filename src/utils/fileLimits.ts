const MB = 1024 * 1024

/** 编辑器轻量模式阈值（超过 5MB 自动关闭语法高亮与自动折行以保证流畅度） */
export const EDITOR_LIGHT_MODE_SIZE = 5 * MB

/** 流式加载进度条阈值（超过 100MB 切换为分块流式读取并显示加载进度） */
export const STREAM_READ_THRESHOLD = 100 * MB

/** 流式读取时的单次缓冲块大小（4MB） */
export const STREAM_READ_CHUNK_SIZE = 4 * MB

/** 全量编辑体积上限（超过 300MB 禁止全量加载，进入只读分页预览模式） */
export const MAX_FULL_EDIT_SIZE = 300 * MB

/** 大文件只读分页预览时的单页切片大小（5MB / 页） */
export const PREVIEW_CHUNK_SIZE = 5 * MB
