# 自建更新通道

A10 随行 不检查上游仓库，更新完全走自己托管的「签名清单 + Release 安装包」通道。格式与思路参考 [nanamitk/leap-updates](https://github.com/nanamitk/leap-updates)，客户端实现见 `app/src/data/updateChannel.ts`，配置见 `app/src/data/updateChannelConfig.ts`。

## 清单格式

`latest.json` 是一个 UTF-8 JSON 对象：

```json
{
  "payload": "<Base64(UTF-8 紧凑 JSON 元数据)>",
  "signature": "<Base64(SHA256withRSA(payload 字节))>"
}
```

`payload` 解码后的字段：

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| `platform` | `android` \| `ios` \| `openharmony` | 必须与当前客户端平台一致 |
| `versionName` | string | `x.y.z`，可带 `-beta.1` / `+build` 后缀 |
| `versionCode` | integer | 1 – 2147483647，与客户端 `buildNumber` 比较 |
| `downloadUrl` | string | 仅允许 `https://`（本机调试允许 `http://127.0.0.1` / `http://localhost`），不允许带用户名密码 |
| `releaseNote` | string | 最多 8000 字符，Markdown 简版渲染 |
| `forceUpdate` | boolean | 为 `true` 时客户端在「关于」页常驻提示且不提供「稍后提醒 / 此版本不再提示」 |
| `sha256` | string | 安装包 SHA-256，64 位小写十六进制 |
| `fileSize` | integer | 安装包字节数，正整数 |
| `minSupportedVersionCode` | integer（可选） | 预留字段，当前客户端未强制使用 |
| `publishedAt` | string（可选） | ISO 8601 发布时间，仅展示 |

## 客户端校验流程

1. **取清单**：按 `manifestUrls` 顺序尝试（仓库原始地址 → `gh-proxy.org` → `ghproxy.net`，也可用 `VITE_UPDATE_MANIFEST_URLS` 覆盖），`cache: 'no-store'`，单次 9 秒超时。
2. **验签**：用内置 RSA-2048 公钥（SPKI）以 `RSASSA-PKCS1-v1_5 + SHA-256` 验证 `signature` 对 `payload` 原始字节的签名。签名不通过直接拒绝（`bad-signature`），不解析内容。
3. **校验字段**：平台不匹配、版本号/URL/哈希/大小格式非法都会被拒绝（`invalid-payload`）。
4. **比较版本**：`versionCode` 大于当前 `buildNumber` 才提示；强制更新无视「跳过此版本」。
5. **下载前提示**：详情面板展示版本说明、文件名、大小、SHA-256（可复制）与各下载渠道；每个渠道用 HEAD/GET 探测可达性。
6. **校验下载包**：`verifyArtifactDigest(data, sha256)` 对下载完成的文件计算 SHA-256 并与清单比对；`formatFileSize` 展示人类可读大小。实际安装由系统浏览器 / 下载管理器完成，若在应用内接管下载，必须先通过该校验再交给安装器。

错误码：`unsupported`（平台不支持）、`invalid-manifest`、`bad-signature`、`invalid-payload`、`unreachable`（所有清单地址都失败）。

## 1. 生成签名密钥

```sh
node tools/update-channel/keygen.mjs --write-config
```

- 生成 RSA-2048 密钥对到 `tools/update-channel/secrets/`：
  - `a10-update-private.pem`（PKCS#8，仅 0600，**绝不提交**，`tools/update-channel/secrets/` 已在 `.gitignore`）
  - `a10-update-public.pem`、`a10-update-public-key.txt`
- `--write-config` 会把公钥（Base64 SPKI）自动回填到 `app/src/data/updateChannelConfig.ts` 的 `// <public-key>` 标记之间，重新构建即可生效。
- `--force` 用于轮换密钥；`--out <目录>` 可另存密钥。
- 仓库里当前内置的是开发阶段生成的密钥。正式发布前请自行再执行一次 `--force --write-config`（或首次生成）并妥善备份私钥；私钥丢失后旧版本客户端无法验证新清单，只能让用户手动安装一次带新公钥的版本。

> 也可以在 CI 中只使用 `VITE_UPDATE_PUBLIC_KEY` 环境变量注入公钥，但发布清单时仍需使用同一私钥。

## 2. 构建安装包

```sh
# Android（详见 app/README.md）
cd app
VITE_UPDATE_REPOSITORY=your-name/a10-updates pnpm native:android
cd android && ./gradlew :app:assembleRelease
```

产物先重命名为稳定文件名，例如 `a10-companion-1.0.1.apk`，上传到 GitHub Release（tag 建议 `v1.0.1`）。安装包的 `version` / `buildNumber` 来自 `app/package.json`，发版前记得同步递增。

## 3. 生成并签名清单

```sh
node tools/update-channel/make-manifest.mjs \
  --artifact dist/a10-companion-1.0.1.apk \
  --platform android \
  --version 1.0.1 \
  --code 2 \
  --url https://github.com/OWNER/a10-updates/releases/download/v1.0.1/a10-companion-1.0.1.apk \
  --note "A10 专区与自建更新通道" \
  --key tools/update-channel/secrets/a10-update-private.pem \
  --out latest.json
```

- `sha256` 与 `fileSize` 由脚本对安装包实体计算，不需要手填。
- `payload` 是 UTF-8 紧凑 JSON 的 Base64；`signature` 是对 `payload` 字节的 SHA256withRSA 签名。
- 生成后脚本会立即用对应公钥自检，自检失败会以非零退出码结束。
- 可选参数：`--min-supported <code>`、`--published-at <ISO 时间>`、`--force`（覆盖已存在的输出文件）。
- 示例产物见 `updates/sample-latest.json`（对应版本 1.0.1 / build 2）。

校验清单（可选，排障用）：

```sh
node tools/update-channel/verify-manifest.mjs --manifest latest.json \
  --public-key tools/update-channel/secrets/a10-update-public.pem --platform android
```

退出码：0 有效；2 签名无效；3 平台不匹配。

## 4. 发布

把 `latest.json` 提交到更新仓库的默认分支根目录（默认 `main`），同时把安装包上传到 Release：

```sh
git add latest.json && git commit -m "release 1.0.1" && git push
gh release create v1.0.1 dist/a10-companion-1.0.1.apk --title "A10 随行 1.0.1" --notes "A10 专区与自建更新通道"
```

客户端会依次请求：

1. `https://raw.githubusercontent.com/<owner>/<repo>/<branch>/latest.json`
2. `https://gh-proxy.org/https://raw.githubusercontent.com/<owner>/<repo>/<branch>/latest.json`
3. `https://ghproxy.net/https://raw.githubusercontent.com/<owner>/<repo>/<branch>/latest.json`

下载地址则展示 `downloadUrl` 直链，以及 `gh-proxy.org/`、`ghproxy.net/` 两个镜像前缀版本（`buildDownloadOptions`）。

### 发布检查清单

- [ ] `app/package.json` 的 `version` 与 `buildNumber` 已递增
- [ ] 使用 `VITE_UPDATE_REPOSITORY`（或直接修改配置）指向真实仓库后构建
- [ ] 清单已用当前发布私钥签名，并通过 `verify-manifest.mjs`
- [ ] `downloadUrl` 指向已上传的 Release 资产，文件名与 `versionName` 对应
- [ ] 在旧版本客户端上实际点一次「检查更新 → 查看详情 → 下载」，确认提示与校验值正确
- [ ] 私钥未进入仓库、未打进安装包

## 5. 本地联调

QA 或内网环境可用 `VITE_UPDATE_MANIFEST_URLS` 指向本地静态服务，无需改仓库配置：

```sh
# 任选静态服务器，在仓库根目录提供 updates/ 目录，例如 8787 端口
cd app
VITE_UPDATE_MANIFEST_URLS=http://127.0.0.1:8787/sample-latest.json pnpm build
pnpm preview --host 127.0.0.1 --port 5175 --strictPort
```

`tests/update-channel.test.ts` 覆盖验签、篡改拒绝、换公钥拒绝、字段约束、多镜像重试与摘要校验；`tests/browser-a10.mjs` 在浏览器里走完整「检查更新 → 发现新版本 v1.0.1 → 详情面板 → 下载链接」链路。
