# A10 随行（A10 Companion）

零跑 A10 专属车联助手 —— 基于开源项目 [LeapMore](https://github.com/MiRaToo/LeapMore) 修改的第三方非官方 App，GPL-3.0-only。

- 独立应用身份：应用名「A10 随行」，包名 / Bundle ID `com.a10mate.app`，可与上游 LeapMore 并存安装
- A10 专区：5 个配置的车型档案、续航两口径、补能时间/费用估算、车色一键同步、参数速览
- 车况与电池：实时车况六格、四轮胎压与提醒范围、电池温度/电压/电流/充电功率/充电口锁/剩余充满/健康充电、空调控制、停车照片刷新、车辆定位、行程查看、附近充电站
- 座舱控制：座椅加热/通风、方向盘/后视镜加热、车窗、遮阳帘、哨兵模式、充电预约、立即/预约电池预热、预约备车
- 导航与趋势：充电站地址推送导航到车机（命令 180）、电池温度/电压/胎压历史趋势曲线、行程轨迹预览
- 自建更新通道：签名清单（Base64 payload + SHA256withRSA 签名）+ SHA-256 / 文件大小校验 + 多镜像下载（格式参考 [nanamitk/leap-updates](https://github.com/nanamitk/leap-updates)）
- 保留 LeapMore 全部车况、能耗、行程、充电、桌面小组件与「关于」页能力；移除上游的赞赏码与上游更新检查

> A10 随行 与零跑汽车无隶属关系，不代表官方立场。车况数据来自你自行授权的数据源，历史记录仅保存在本机。

## 截图

| A10 专区 | 补能估算 | 关于与更新 | 更新详情 |
| --- | --- | --- | --- |
| ![](docs/screenshots/a10-page-top.png) | ![](docs/screenshots/a10-calc-result.png) | ![](docs/screenshots/a10-about-update-found.png) | ![](docs/screenshots/a10-update-details.png) |

## 目录结构

```
a10-companion/
├─ app/                         # React + TypeScript + Vite + Capacitor 应用
│  ├─ src/features/a10/         # A10 专区（页面 + 纯 TS 模型 + 样式）
│  ├─ src/data/updateChannel.ts # 自建更新通道客户端（验签、字段校验、多镜像）
│  ├─ src/data/updateChannelConfig.ts # 清单仓库 / 公钥 / 镜像配置
│  ├─ src/brand.ts              # 品牌、包名、免责声明单一来源
│  ├─ native/                   # Android / iOS / 鸿蒙原生插件源码
│  ├─ scripts/                  # 原生工程生成与打包脚本
│  └─ tests/                    # 单元测试与 CDP 浏览器自测
├─ icons/                       # 新品牌图标（源文件与 Android 各密度）
├─ tools/update-channel/        # keygen / make-manifest / verify-manifest（RSA-2048）
├─ tools/brand/                 # 图标生成脚本（sharp）
├─ updates/sample-latest.json   # 已签名的示例更新清单（1.0.3 / build 4）
├─ docs/a10.md                  # A10 车型档案与估算公式
├─ docs/update-channel.md       # 更新通道格式、发布流程与检查清单
├─ NOTICE.md                    # 上游归属、修改清单与商标声明
└─ upstream-leap-updates-tools/ # 参考项目脚本留档（对照用）
```

## 快速开始

```sh
cd app
pnpm install --frozen-lockfile
pnpm test          # 单元测试（Node 22.12+）
pnpm dev --port 5175
```

浏览器打开 `http://127.0.0.1:5175`，用演示账号即可体验完整流程（含 A10 专区与更新通道检查）。`pnpm test` 中 `tests/harmony-release-paths.test.ts` 依赖系统 `zip` 命令，Windows 默认环境缺少时该文件失败，与本项目代码无关。

发布自己的版本前：

1. 执行 `node tools/update-channel/keygen.mjs --write-config` 生成并写入正式 RSA-2048 公钥（当前仓库内置的是开发示例密钥；`secrets/` 已在 `.gitignore` 中忽略）
2. 把 `app/src/data/updateChannelConfig.ts` 的 `repository` 改成你的更新仓库（或构建时设置 `VITE_UPDATE_REPOSITORY=owner/repo`）
3. 按 [docs/update-channel.md](docs/update-channel.md) 生成清单、发布 Release 并上传 `latest.json`

## 构建 Android

```sh
cd app
pnpm native:android
cd android
./gradlew :app:assembleDebug     # 或 :app:assembleRelease
```

产物位于 `app/android/app/build/outputs/apk/debug/app-debug.apk`。需要 JDK 21 与 Android SDK 36。设置 `A10_ANDROID_KEYSTORE` / `A10_ANDROID_KEYSTORE_PASSWORD` / `A10_ANDROID_KEY_ALIAS` / `A10_ANDROID_KEY_PASSWORD` 后，`pnpm native:android` 会注入 release 签名配置，`./gradlew :app:assembleRelease` 直接产出已签名 APK。密钥库示例放在 `tools/update-channel/secrets/a10-release.jks`（本地生成、已忽略、不要提交）。iOS / 鸿蒙构建见 [app/README.md](app/README.md)。

本工作区已构建并校验的安装包在 `release/`：

| 文件 | 签名 | 包名 / 版本 | 大小 | SHA-256 |
| --- | --- | --- | --- | --- |
| `a10-companion-1.0.2.apk` | release（v2，本地 RSA-2048 密钥） | `com.a10mate.app` / 1.0.2 (3) | 10.1 MB | `6702d79470179e675f02f4c264767429d7c39a47566c506cb0842f84a3551357` |
| `a10-companion-1.0.2-debug.apk` | Android Debug | `com.a10mate.app` / 1.0.2 (3) | 11.5 MB | `182aed77a597500ee8679829bdacd3f3921b13c9d30691e2b4a20087fb833f3d` |

## A10 专区

入口在「我的 → A10 专区」，分「车况 / 电池 / 补能 / 用车 / 选配」五个页签。默认配置为「505 激光雷达版」。选择配置后按车辆维度保存；30%-80% 且桩功率足够时直接采用官方参考时间（505 版直流 16 分钟 / 交流 5 小时），否则按电池容量、桩功率、效率与电价估算。车况页含实时车况六格、四轮胎压与提醒范围、空调控制；电池页含温度 / 电压 / 电流 / 充电功率 / 充电口锁 / 剩余充满 / 健康充电；用车页含位置与驻车照片、最近行程、附近充电站。详见 [docs/a10.md](docs/a10.md)。

| 配置 | 价格 | 电池 | CLTC | 直流 30-80% | 交流 30-80% |
| --- | --- | --- | --- | --- | --- |
| 403 舒享版 | 6.58 万 | 39.8 kWh | 403 km | 30 分钟 | 4 小时 |
| 403 悦享版 | 6.98 万 | 39.8 kWh | 403 km | 30 分钟 | 4 小时 |
| 505 悦享版 | 7.68 万 | 53 kWh | 505 km | 16 分钟 | 5 小时 |
| 505 激光雷达版 | 8.68 万 | 53 kWh | 505 km | 16 分钟 | 5 小时 |
| 505S | 9.28 万 | 53 kWh | 505 km | 16 分钟 | 5 小时 |

## 与上游的关系

A10 随行 是 LeapMore 的修改版（derivative work），沿用 GPL-3.0-only 许可证，完整保留 `LICENSE`、上游署名与源代码获取方式。相对上游的修改清单见 [NOTICE.md](NOTICE.md)。leap-updates 仅参考其清单格式与签名思路，不包含其代码。
