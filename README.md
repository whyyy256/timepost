# TimePost · 时间邮局

现在从自己的邮箱寄信，到约定时间后在浏览器里拆信。纯静态 HTML、CSS 和 TypeScript，无后端、数据库、账号系统或邮件中继。免费使用公开的 drand quicknet 信标。页面不加载第三方字体、脚本或统计服务。

**部署前试用**可以直接用浏览器打开构建产物 `dist/TimePost.html`，设置两分钟后解锁，填写测试邮箱和正文，点击「加密并准备寄出」→「本机试拆」。到点须能取得有效信标，测试不需要发送邮件。生成的链接固定指向配置的公开站点，站点上线前可用单文件版「拆信」粘贴完整链接或导入附件。

## 寄信和拆信

1. 填写一个邮箱、纯文本正文和未来的北京时间。私人标题和署名可选。默认时间是下一个元旦零时。选择时间时请确认设备时钟准确，页面要求至少留出 15 秒。
2. 点击「加密并准备寄出」。浏览器在本地生成密文，通知只包括通用主题、计划时间和加密链接。草稿仅留在当前页面，刷新可能丢失。
3. 点击「打开邮箱发送」，核对预填的收件人、主题、正文和完整链接，再在邮箱中亲自点击发送。Apple Mail 和 Outlook 客户端可设为默认邮箱。网页无法确认实际发送、投递或阅读状态。
4. 没有默认客户端时，分别复制地址、主题和正文，再打开 QQ、163、126、Outlook 或 iCloud 网页邮箱粘贴。自动复制受限时页面会显示可手动选择的文本。网页邮箱入口不会带上私人信息。
5. 长邮件优先使用复制。若邮箱截断、折行或重写链接，选择「改用附件」，下载 `.timepost`，在邮箱中**手动添加附件**。也可保存标准 AGE 装甲文本 `.age`。发送过的链接不能撤销。
6. 收件人打开完整链接即可查看倒计时。也可在另一份可信的 TimePost 中选择「拆信」并导入文件、密文或完整链接。到期自动尝试拆信，无需寄件人在线。设备时间偏慢时可主动检查信标。网络失败时可重试，或在其他可联网设备上打开页面列出的相应轮次入口，将完整公开 JSON 手动粘贴回来。手动导入同样要验签。

## 开发、测试和构建

使用 Node.js 24 和 npm，提交了精确版本与 package-lock.json。在仓库根目录执行以下命令。

```sh
npm ci
npm run dev
```

开发服务器仅用于本地调试。构建和验证可在另一终端执行。

```sh
npm test
npm run build
npx playwright install chromium firefox webkit
npm run test:e2e
npm run test:live
npm run test:browser-live
npm run preview
```

- `npm test` 离线运行 Vitest，含真实历史签名、时间边界、错误链与伪造信标、篡改密文、官方库互通、超时和邮件编码。
- `npm run build` 执行 TypeScript 检查、Vite 生产构建和单文件打包。输出 `dist/index.html`、本地静态资源、`LICENSES.txt` 和可下载的 `TimePost.html`。Vite 会提示 tlock-js 的 Node `crypto` 分支被外部化。浏览器分支使用 Web Crypto 的 `getRandomValues`，测试覆盖了实际浏览器加密。
- `npm run test:e2e` 要先构建。Playwright 自动在本机 4173 端口通过 `/timepost/` 子路径预览，使用历史签名和模拟网络，阻止唤起真实邮箱。测试包含三种引擎、手机尺寸、剪贴板失败、静态链接刷新、单文件与附件。Linux 首次安装浏览器时可能需要 `npx playwright install --with-deps chromium firefox webkit`。
- `npm run test:live` 使用真实主网，先验证未发布的短期轮次不能解密，再等待发布并验证原文。四个入口独立探测，至少一个入口成功才通过探测用例。
- `npm run test:browser-live` 使用构建后的页面，在 Chromium 填表加密，从生成的 mailto 正文提取链接并在本机同路径加载，验证提前检查、倒计时、CORS、真实签名及自动解密。一般需等待 1 至 2 分钟。两个联网命令与 CI 分离，失败须单独调查。
- 单文件版无需加载其他代码。它仍需获取公开信标，或由用户提供已发布的信标。部分手机文件预览器会禁用 JavaScript，建议优先使用 HTTPS 站点。

## GitHub Pages

目标仓库 [whyyy256/timepost](https://github.com/whyyy256/timepost)。预设分享地址为 `https://whyyy256.github.io/timepost/`。这只是构建配置，不能据此判断站点已上线。

1. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。确认允许 Actions 运行和 github-pages 环境部署。
2. 推送至 `main`，或在 Actions 的 **Test and deploy TimePost** 选择 main 手动运行。工作流先安装锁定依赖、运行单元测试、构建与三引擎测试，再仅上传 `dist`。拉取请求只做检查。部署作业单独获取 Pages 和 OIDC 权限。
3. 在 Actions 查看部署结果和实际公开 URL。在站点上用非敏感测试信检查资源路径、刷新带片段链接、到期跨域取信标、手动导入与附件下载。若个人站点有自定义域名或重定向，需核对最终 URL 以及是否保留片段。
4. 迁移或复用时在构建环境设置 `VITE_PUBLIC_BASE_URL` 为带末尾斜线的完整 HTTPS 项目地址，或修改 `src/email.ts` 的默认值。同步修改测试中的预期域名和页面源代码链接。静态资源使用相对路径。程序不从收件人当前地址推断分享站点。升级需保留旧版解码器和快照测试。

工作流见 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)，配置可参考 [GitHub Pages 官方说明](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。本站不注册 Service Worker。同一账号的项目路径可能共用源，部署前应在实际站点的浏览器开发者工具检查是否被根站点的 Service Worker 控制。若同源页面不可信，建议使用独立来源。

## 时间锁和协议

- [drand quicknet](https://docs.drand.love/developer/API-v1/drand-http-api/) 的链哈希、公钥、创世时间和签名方案固定于 [src/drand.ts](src/drand.ts)，与官方 info 及当前库默认值交叉检查。创世 Unix 秒为 1692803367，周期为 3 秒。对用户选择的 UTC 毫秒 T，目标轮次为 `ceil((T - 1692803367000) / 3000) + 1`。第 1 轮从创世时刻起算，向上对齐不足 3 秒。信标实际到达可能更晚。
- [tlock-js 0.9.0](https://github.com/drand/tlock-js) 使用固定链参数离线加密。明文为 UTF-8 JSON，含 `v:1`、`title`、`sender`、`body`、`unlockAt`，时间由 `Date.toISOString()` 生成。收件邮箱仅用于撰写邮件。标题和署名各限 100 个 Unicode 码点，正文限 4096 个 UTF-8 字节。
- 链接为 `公开地址#tp1.<无填充 Base64URL>`。编码内容依次是 4 字节大端无符号长度、对应长度的二进制 AGE v1 密文。无压缩，轮次与链哈希只取自唯一的 tlock stanza，长度前缀用于检测截断。验签和解密完成后再核对原定时间与轮次。到期前看到的时间仅为头部声明。固定测试向量见 [tests/vector.json](tests/vector.json) 与 [tests/beacon.json](tests/beacon.json)，轮次 12345678。
- `.timepost` 保存从 `tp1.` 开始的 ASCII 文本。`.age` 保存同一密文的标准 AGE armor。只接受本应用支持的 quicknet 单收件人格式。导入文件最多 65536 字节，二进制 AGE 最多 40000 字节。完整分享链接超过 16384 字符时仅提供附件方式。[mailto](https://www.rfc-editor.org/rfc/rfc6068.html) 经编码超过 1800 字符时优先复制。这些阈值无法保证所有邮箱兼容。
- 拆信并行请求 `api.drand.sh`、`api2.drand.sh`、`api3.drand.sh`、`drand.cloudflare.com` 的 `/<chainHash>/public/<round>`，超时 7 秒。只采纳第一个验证通过的响应并中止其余请求。404 或 425 提示信标尚未取得，到期后最多自动重试两次。连接失败、错误签名及损坏密文分别提示。
- [drand-client](https://github.com/drand/drand-client) 检查精确轮次、随机值和 BLS 签名。tlock-js 0.9.0 的高层解密入口会先看本地时间，因此 [src/crypto.ts](src/crypto.ts) 在验签后调用库内的 `decryptAge` 与 `decryptOnG2`。这两个内部路径与格式依赖已锁定的版本，升级前应重新运行历史向量、官方解密互通和真实网络测试。

## 隐私边界

普通邮件会暴露发件地址，署名未经身份认证。**到期后，任何持有完整链接或附件的人都可以阅读**。信件不上传给本项目，浏览器正常请求不包含 URL 的井号片段。邮箱服务、链接扫描器、浏览器历史、剪贴板、扩展和同源脚本仍可能访问完整链接。drand 中继可见请求 IP 和轮次。页面没有追踪、Cookie、持久化草稿或已读回执。

安全依赖可信的静态程序、设备、浏览器随机源和 drand 门限节点。多个入口属于同一网络。节点提前合谋可能影响保密性，停止出信标可能使信件永远无法打开。请勿用于高风险机密。保存加密文件与可信单文件版可以降低站点迁移或下线的影响。

## 验证记录与待人工验收

2026-12-16 本地执行，Node.js 24.22.1。17 项离线单元测试、12 项 Playwright 端到端测试、2 项 Node 主网用例和 1 项 Chromium 主网流程通过。WebKit 使用手机尺寸模拟。未实际发送邮件。

Chromium 在本机预览来源进行的一次实测中，提前检查未取得目标信标，计划北京时间 20:28:00 解锁，20:28:01.005 检测到原文。另行从网页请求最新信标及同一精确轮次 34873558，在测试进程中验证两份签名。下表耗时是两次请求合计，包含浏览器到测试进程的开销。

| 中继 | 本次请求耗时 | 验签 |
| --- | ---: | --- |
| api.drand.sh | 573 ms | 通过 |
| api2.drand.sh | 757 ms | 通过 |
| api3.drand.sh | 413 ms | 通过 |
| drand.cloudflare.com | 256 ms | 通过 |

本次网络出口、代理和运营商情况未经确认。此记录无法证明中国大陆无代理直连或长期可用。以下项目均待人工验证。

- [ ] 从 Pages 实际 HTTPS 来源，在关闭 VPN、系统及浏览器代理后，分别用中国移动、联通、电信网络测试。记录四入口 DNS、HTTPS、CORS、latest、精确轮次、验签和延迟。每种网络至少有一个可用入口，再确认实际拆信。
- [ ] Windows Edge / Chrome、macOS Safari / Edge、iPhone Safari、安卓 Chrome / 系统浏览器分别检查时区、键盘、小屏、剪贴板、默认邮箱唤起、附件保存和导入。
- [ ] 使用非敏感测试信，设定 2 至 3 分钟后解锁。通过 QQ、163、126、学校邮箱、Apple Mail 和 Outlook 检查收件人、主题、换行与链接是否完整。实际确认发送，检查另一设备的收件箱及垃圾箱。
- [ ] 在邮件内置浏览器和系统浏览器中分别打开，确认到期前不可读、到期后原文一致。覆盖短中文、长文、emoji、多行、链接重写、附件、弱网切换、后台恢复和手动信标路径。
- [ ] 检查 Pages Actions 部署、根站点 Service Worker 作用域及真实 Pages 子路径重载。每次记录日期、系统、浏览器版本、网络、邮箱、失败阶段和结果，不记录私人原文、地址或完整密文链接。

## 许可

项目采用 [MIT](LICENSE)。第三方许可随网站及单文件构建产物分发。
