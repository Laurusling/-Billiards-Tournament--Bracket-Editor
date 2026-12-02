# 独秀 · 同辉｜30人中式黑八单打直播

## 上线

1. 将压缩包解压，把整个 `live` 文件夹上传到现有 GitHub 仓库的 `main` 分支。检查仓库内能打开 `live/wrangler.jsonc` 和 `live/public/index.html`。
2. 在 Cloudflare 控制台进入 Workers & Pages，创建 Worker，选择连接 GitHub 仓库 `Laurusling/-Billiards-Tournament--Bracket-Editor`。项目名称填 `guilin-pool-live`，根目录填 `live`，构建命令留空，部署命令填 `npx wrangler deploy`。首次使用时按提示设置 workers.dev 子域名。
3. 在该 Worker 的 Settings → Variables and Secrets 中添加 **Secret**，名称为 `REFEREE_KEY`，值设置为只有裁判知道的随机长口令。保存并部署。该口令由运行中的 Worker 校验，只放在 Cloudflare 的 Secret 设置里。
4. 打开部署成功后显示的正式 workers.dev 地址。该地址为观众入口。在地址末尾增加 `/?referee=1`，点击“裁判登录”，输入刚设置的口令。点击“复制观赛链接”即可把只读地址发给球友。
5. 建议在正式录分前用比赛场地的手机网络试开观众链接。不同账号的服务可用性及配额以 Cloudflare 控制台为准。

## 现场

裁判在“编辑选手姓名”或“批量录入与抽签”中设置名单。保存终场比分时，服务器同时保存名字、成绩和版本。观众首次打开立即获取当前记录，保持页面打开时每8秒更新一次，切回页面会立即更新。暂时断网会显示连接状态。比分修正和下游比赛清理沿用原工作台的规则。PNG 是当前预览的静态快照。
裁判口令只留在当前页面内存中。刷新或重开页面时需再次登录。多人查看无需登录。同一场比赛使用一个 Worker 和固定的 Durable Object；保持原部署环境可以延续已有数据。

## 可选：接续旧离线版记录

在录过分的原浏览器打开原 HTML，按 F12，在控制台执行以下只读命令，把当前本地比赛记录复制到剪贴板（Edge / Chrome 开发者工具）：

```js
copy(localStorage.getItem('guilin-pool-2026-dec-singles-30-v1'))
```

首次登录全新的线上赛事后点击“导入旧工作台记录”，粘贴 JSON 并发布。若原浏览器没有保存过比赛数据，则从“编辑选手姓名”开始。线上已有发布记录后，导入入口自动隐藏。

## 可选：从本机部署

在解压后的 live 目录中，使用 Node.js 22.12 或更高兼容版本：

```sh
npm ci
npx wrangler login
npm run deploy
npx wrangler secret put REFEREE_KEY
```

按提示输入随机长口令，从部署输出中取得正式网址。日常录分通过网页完成，不需要提交 Git 或重新部署。

[连接 GitHub 仓库](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/) · [设置 Worker Secret](https://developers.cloudflare.com/workers/configuration/secrets/)
