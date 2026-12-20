# Suk Tab — Chrome Web Store 提交清单

- 上传包：`release/suk-tab-v1.0.zip`（`npm run pack` 生成）
- 商店素材：`store-assets/icon-128.png`、`store-assets/screenshot-1-1280x800.jpg`、`store-assets/screenshot-2-1280x800.jpg`、`store-assets/promo-440x280.jpg`
- 隐私政策：https://chainsdw.github.io/chrometab/privacy.html

## 基本信息

- 名称：Suk Tab
- 类别：生产工具 / Productivity
- 语言：中文（简体）
- 简短说明（≤132 字符）：

```
高颜值新标签页：多引擎搜索联想、书签快捷方式、多源热榜、自选股行情、天气、便签与本地视频背景。
```

- 详细说明：

```
Suk Tab 是一款高颜值、可自由定制的 Chrome 新标签页扩展。打开新标签页，搜索、书签、热榜、行情、天气、便签与本地视频背景都在一个页面里。

主要功能
• 搜索框：支持 Google / Bing / 百度 / DuckDuckGo / 搜狗 / 360 搜索，可在设置中启停或添加自定义搜索引擎；带搜索联想与本地搜索历史
• 书签快捷方式：读取浏览器书签栏，按文件夹分组展示；网站图标来自 Chrome 本地 favicon 缓存
• 多源热榜：知乎 / 今日头条 / 哔哩哔哩 / GitHub Trending / 微博 / 百度 / IT之家 / 少数派 / HN / Product Hunt / Lobsters / TechCrunch / The Verge，可在设置中勾选来源并调整顺序
• 自选股：搜索股票代码或名称添加，最多 5 只，行情每 10 秒刷新并附迷你分时线
• 天气：显示当前城市天气，可自定义城市
• 便签与每日名言：随手记录，本地保存
• 本地视频背景（可选）：在「背景视频」中选择一个存放视频的文件夹，插件直接读取本地文件播放，不复制、不上传
• 自由布局：24 列 × 18 行网格，设置中可开启布局编辑模式，拖动移动或缩放每个组件
• 深色玻璃拟态界面，全部组件可在设置中显示 / 隐藏

隐私说明
• 扩展没有自己的服务器，不收集、不出售、不共享你的个人信息
• 搜索历史、设置、便签、自选股等数据仅保存在本机浏览器中
• 书签仅在本机读取用于展示，不会上传给任何第三方
• 热榜、行情、天气等功能会直接向对应网站请求公开数据，详见隐私政策

隐私政策：https://chainsdw.github.io/chrometab/privacy.html
```

## 隐私权规范（Privacy practices）

- 单一用途说明：

```
替换 Chrome 新标签页，提供可自由布局的搜索、书签、热榜、自选股、天气、便签与本地视频背景组件。
```

- 权限理由：

| 权限 | 用途说明 |
| --- | --- |
| `bookmarks` | 在新标签页展示用户的书签快捷方式；仅在本机读取，不上传 |
| `favicon` | 从 Chrome 本地 favicon 缓存加载书签站点图标，避免把书签数据发送给第三方图标服务 |
| `declarativeNetRequestWithHostAccess` | 为哔哩哔哩、微博、少数派的公开热榜接口补充常规 Referer / Origin 请求头（规则见 `rules.json`，仅作用于这三个站点） |
| `https://www.baidu.com/sugrec*` | 百度搜索联想 |
| `https://www.zhihu.com/*`、`https://www.toutiao.com/*`、`https://api.bilibili.com/*`、`https://weibo.com/*`、`https://top.baidu.com/*`、`https://github.com/*`、`https://api.github.com/*`、`https://api.ithome.com/*`、`https://sspai.com/*`、`https://hn.algolia.com/*`、`https://lobste.rs/*`、`https://www.producthunt.com/*`、`https://techcrunch.com/*`、`https://www.theverge.com/*` | 获取对应来源的公开热榜 / 资讯列表（用户勾选启用的来源） |
| `https://push2.eastmoney.com/*`、`https://searchapi.eastmoney.com/*`、`https://push2his.eastmoney.com/*`、`https://qt.gtimg.cn/*`、`https://web.ifzq.gtimg.cn/*` | 用户添加的自选股行情与分时线（东方财富为主、腾讯为备） |
| `https://www.tianqi.com/*` | 天气组件城市搜索 |

- 远程代码：否
- 数据收集披露：不收集任何用户数据（百度搜索联想使用用户输入的关键词；热榜、行情、天气请求直连对应网站；书签仅本地使用，不上传）
- 三项数据使用认证：全部勾选「是」
- 隐私政策 URL：https://chainsdw.github.io/chrometab/privacy.html

## 提交前检查

- [ ] 用 `npm run pack` 重新生成 zip，确认版本号已递增
- [ ] 在 Chrome 加载 `release/suk-tab/` 验证新标签页各组件正常
- [ ] 上传 `release/suk-tab-v1.0.zip`
- [ ] 上传截图与宣传图
- [ ] 填写隐私政策 URL、权限理由与数据披露
- [ ] 提交审核
