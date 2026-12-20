/**
 * A10 随行 品牌与合规信息（单一事实来源）。
 * 改名只需修改本文件，并同步 capacitor.config.ts 的 appId / appName 与原生工程标识。
 */
export const brand = {
  name: 'A10 随行',
  nameEn: 'A10 Companion',
  packageId: 'com.a10mate.app',
  tagline: '零跑 A10 专属车联助手',
  disclaimer: 'A10 随行 是基于开源项目 LeapMore 修改的第三方非官方工具，与零跑汽车无隶属关系。车况来自你授权的数据源，历史记录存于本机。',
  upstream: {
    name: 'LeapMore',
    repository: 'https://github.com/MiRaToo/LeapMore',
    license: 'GNU GPL v3.0',
  },
  /** 车型数据来源说明，展示在 A10 专区页脚 */
  dataSourceNote: 'A10 参数依据零跑官网配置表与公开资料整理（2026 款，5 个配置），实际以实车与官方最新公布为准。',
} as const;
