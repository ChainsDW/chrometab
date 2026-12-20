# 谷歌浏览器的新窗口插件

## 下载&&安装
- 打包
```
yarn install && yarn run build
# 没有 yarn 时也可以用 npm
npm install && npm run build
```
- 安装
谷歌浏览器打开扩展->点击加载已解压的扩展程序->选择chrometab目录

## 背景视频（可选）
两种方式，任选其一：

- 运行时管理（推荐）：新标签页右侧齿轮 → 「选择文件夹」，指向存放视频的目录，插件只记录文件夹句柄，播放时直接读取本地文件，不复制、不占浏览器存储。之后新增/删除视频点「刷新」重新扫描即可，无需重新打包。首次选择后 Chrome 会询问访问权限，选择「每次访问都允许」可避免以后重复授权。
- 构建时内置：把 mp4 放进 `src/assets` 再重新打包（构建时自动加载）。这类视频会随扩展打包，体积较大，默认被 `.gitignore` 排除。

## 效果

![image](https://github.com/ChainsDW/chrometab/assets/37797813/5a3894fd-a21d-484f-afe5-6a95406870a1)

## 功能
- 支持 Google / Bing / 百度 / DuckDuckGo / 搜狗 / 360 搜索，可在设置中启停或添加自定义引擎（地址里的 `{q}` 或 `%s` 替换为关键词）
- 搜索历史记录保存在本地，支持去重、联想和点击历史填充
- 右侧热榜：知乎 / 今日头条 / 哔哩哔哩 / GitHub Trending / 微博 / 百度 / IT之家 / 少数派 / HN / Product Hunt / Lobsters / TechCrunch / The Verge，可在设置中勾选显示哪些来源、拖动调整来源顺序；热榜支持按热度排序
- 自选股：搜索股票代码或名称添加，最多 5 只，行情以东财为主、腾讯为备，每 10 秒刷新；每行带迷你分时线（加载时获取一次，不随行情轮询刷新）
- 自由布局：页面是 24 列 × 18 行的网格（每行更细，原 2 行高度对应新 3 行），每个组件有独立的列/行位置和宽/高 span；在「设置 → 布局」里开启「布局编辑模式」后，组件左下角显示移动手柄、右下角显示缩放手柄，关闭后手柄隐藏且不可拖动；拖到别的组件上会自动把冲突组件挪开；也可在设置里直接输入坐标/宽高或修正
- 右侧「设置」按钮：布局（网格坐标/宽高）、组件显示开关、新闻来源勾选与排序、搜索引擎启停与自定义

## 发布到 Chrome 扩展商店
```
# 构建并生成上传用的 zip（输出在 release/suk-tab-v<version>.zip）
npm run pack
```
- zip 只包含 `manifest.json`、`rules.json`、`dist/`（无 source map）和 `icons/`，不包含源码、node_modules、视频和 `_metadata`
- 商店素材在 `store-assets/`：`screenshot-1-1280x800.jpg`、`promo-440x280.jpg`、`icon-128.png`
- 隐私政策页面在 `docs/privacy.html`，发布到 GitHub Pages 后把链接填到开发者后台
- 每次更新需递增 `manifest.json` 里的 `version`
